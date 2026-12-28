/**
 * Héros ouverts : ce que le joueur a déjà fait (boss de la vague 5, victoires) et ses réponses aux
 * questions de la victoire. Gardé dans ce navigateur et, avec un compte, sur le serveur.
 */
import type { GameState, HeroRecord, KitId, UnlockId, VariantId } from '@jeu-iso/shared';
import { FIRST_UNLOCK_WAVE, ROAD_KITS, UNLOCKS, customOpen, openKits } from '@jeu-iso/shared';
import { api } from '../net/api.ts';

const KEY = 'jeuIso.heros';

interface Saved {
  fifth: boolean;
  /** Runs gagnées ici, par leur graine : une même run ne compte qu'une fois. */
  won: string[];
  /** Victoires connues du serveur. */
  wins: number;
  /** « vesper:a ». */
  answers: string[];
  /** Rogue Riders : actes dont le boss a été battu, et degré le plus haut mené à son terme (−1 : aucun). */
  bosses: number[];
  degree: number;
}

function read(): Saved {
  const none: Saved = { fifth: false, won: [], wins: 0, answers: [], bosses: [], degree: -1 };
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    const list = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
    return x
      ? {
          fifth: !!x.fifth,
          won: list(x.won),
          wins: Number(x.wins) || 0,
          answers: list(x.answers),
          bosses: Array.isArray(x.bosses) ? x.bosses.filter((n) => typeof n === 'number') : [],
          degree: typeof x.degree === 'number' ? x.degree : -1,
        }
      : none;
  } catch {
    return none;
  }
}

let saved = read();

function write(next: Saved): void {
  saved = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Pas de stockage : le compte, s'il y en a un, s'en souvient.
  }
}

export const record = (): HeroRecord => ({
  fifth: saved.fifth,
  wins: Math.max(saved.wins, saved.won.length),
});

/** Sourdine et Treize : ouverts d'emblée, mais seulement sur la Route. */
export const roadOnly = (id: KitId): boolean => ROAD_KITS.some((k) => k.id === id);
export const kitOpen = (id: KitId): boolean => roadOnly(id) || openKits(record()).includes(id);
export const customIsOpen = (): boolean => customOpen(record());
export const variantOpen = (kit: KitId, v: VariantId): boolean =>
  saved.answers.includes(`${kit}:${v}`);

/** Ce que cette run vient d'ouvrir (à appeler à chaque changement d'état) ; les héros nouveaux. */
export function noteRun(s: GameState): KitId[] {
  const run = s.survival;
  if (!run || run.phase === 'setup') return [];
  if (s.road) return noteRoad(s, String(s.seed));
  const before = openKits(record());
  const held = run.phase === 'fight' ? run.wave - 1 : run.wave;
  const fifth = saved.fifth || (run.phase !== 'lost' && held >= FIRST_UNLOCK_WAVE);
  const seed = String(s.seed);
  const won =
    run.victory && !saved.won.includes(seed) ? [...saved.won, seed].slice(-200) : saved.won;
  if (fifth === saved.fifth && won === saved.won) return [];
  write({ ...saved, fifth, won });
  return openKits(record()).filter((id) => !before.includes(id));
}

/** Une Route menée au bout compte comme une victoire. */
function noteRoad(s: GameState, seed: string): KitId[] {
  const road = s.road;
  // Un trophée, ou la fin : le boss de cet acte est tombé.
  const act = road?.report?.ending
    ? 3
    : Number(/^trophee-(\d)/.exec(road?.event?.id ?? '')?.[1] ?? 0);
  // Le premier boss ouvre aussi le deuxième héros, comme la vague 5 en survie.
  if (act && !saved.bosses.includes(act))
    write({ ...saved, fifth: true, bosses: [...saved.bosses, act] });
  if (road?.report?.ending && (road.degree ?? 0) > saved.degree)
    write({ ...saved, degree: road.degree ?? 0 });
  if (!s.road?.report?.ending || saved.won.includes(seed)) return [];
  const before = openKits(record());
  write({ ...saved, won: [...saved.won, seed].slice(-200) });
  return openKits(record()).filter((id) => !before.includes(id));
}

/** Degrés ouverts. */
export const degreeOpen = (n: number): boolean => n <= saved.degree + 1;
/** Ce qu'une victoire a ouvert : un wagon chez les marchands, la Guêpe dès le départ. */
export const unlockOpen = (id: UnlockId): boolean => {
  switch (id) {
    case 'cage':
      return saved.bosses.includes(1);
    case 'chapelle':
      return saved.bosses.includes(2);
    case 'guepe':
      return saved.degree >= 0;
  }
};
export const lockedNow = (): UnlockId[] => UNLOCKS.map((u) => u.id).filter((id) => !unlockOpen(id));

export function noteAnswer(kit: KitId, v: VariantId): void {
  if (!variantOpen(kit, v)) write({ ...saved, answers: [...saved.answers, `${kit}:${v}`] });
  void api('/api/heros', { method: 'POST', body: { hero: kit, variant: v } }).catch(() => null);
}

/** Degrés et boss de la Route déjà battus avec ce compte, sur un autre appareil. */
async function fetchRoad(): Promise<void> {
  const r = await api<{ record: { degree: number; bosses: number[] } }>('/api/route').catch(
    () => null,
  );
  if (!r?.ok) return;
  write({
    ...saved,
    degree: Math.max(saved.degree, Number(r.record.degree)),
    bosses: [...new Set([...saved.bosses, ...r.record.bosses])],
  });
}

/** Demande au serveur ; sans compte ou hors ligne, on garde ce que dit le navigateur. */
export async function fetchRecord(): Promise<void> {
  const r = await api<{ fifth: boolean; wins: number; answers: string[] }>('/api/heros').catch(
    () => null,
  );
  if (!r?.ok) return;
  await fetchRoad();
  write({
    ...saved,
    fifth: saved.fifth || !!r.fifth,
    wins: Math.max(saved.wins, Number(r.wins) || 0),
    answers: [...new Set([...saved.answers, ...(r.answers ?? [])])],
  });
}
