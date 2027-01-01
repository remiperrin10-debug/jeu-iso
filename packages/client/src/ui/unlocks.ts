/**
 * Héros ouverts : ce que le joueur a déjà fait (boss de la vague 5, victoires) et ses réponses aux
 * questions de la victoire. Gardé dans ce navigateur et, avec un compte, sur le serveur.
 */
import type {
  CaptainId,
  GameState,
  HeroRecord,
  KitId,
  RoadProgress,
  UnlockId,
  VariantId,
} from '@jeu-iso/shared';
import {
  FIRST_UNLOCK_WAVE,
  NO_PROGRESS,
  ROAD_KITS,
  UNLOCKS,
  afterVictory,
  bestProgress,
  customOpen,
  openCaptains,
  openKits,
  openRiders,
} from '@jeu-iso/shared';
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
}

function read(): Saved {
  const none: Saved = { fifth: false, won: [], wins: 0, answers: [] };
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

/** Ceux du convoi : seulement sur la Route. */
export const roadOnly = (id: KitId): boolean => ROAD_KITS.some((k) => k.id === id);
export const kitOpen = (id: KitId): boolean => openKits(record()).includes(id);
export const customIsOpen = (): boolean => customOpen(record());
export const variantOpen = (kit: KitId, v: VariantId): boolean =>
  saved.answers.includes(`${kit}:${v}`) || road.answers.includes(`${kit}:${v}`);

// --- La Route (saison 2) -----------------------------------------------------------------------

const ROAD_KEY = 'jeuIso.route.saison2';
interface RoadSaved extends RoadProgress {
  /** Parties déjà comptées ici, par leur graine. */
  won: readonly string[];
  answers: readonly string[];
}
function readRoad(): RoadSaved {
  const none: RoadSaved = { ...NO_PROGRESS, won: [], answers: [] };
  try {
    const x = JSON.parse(localStorage.getItem(ROAD_KEY) ?? 'null') as Partial<RoadSaved> | null;
    if (!x) return none;
    const texts = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
    return {
      opened: Number(x.opened) || 0,
      degree: typeof x.degree === 'number' ? x.degree : -1,
      bosses: Array.isArray(x.bosses) ? x.bosses.filter((n) => typeof n === 'number') : [],
      won: texts(x.won),
      answers: texts(x.answers),
    };
  } catch {
    return none;
  }
}
let road = readRoad();
function writeRoad(next: RoadSaved): void {
  road = next;
  try {
    localStorage.setItem(ROAD_KEY, JSON.stringify(road));
  } catch {
    // Pas de stockage : le compte, s'il y en a un, s'en souvient.
  }
}
export const roadProgress = (): RoadProgress => road;
export const captainOpen = (id: CaptainId): boolean => openCaptains(road).includes(id);
export const ridersOpen = (): readonly string[] => openRiders(road);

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

/** Un boss tombé, ou une Route menée au bout ; les Capitaines que cela ouvre. */
function noteRoad(s: GameState, seed: string): KitId[] {
  const r = s.road;
  // Un trophée, ou la fin : le boss de cet acte est tombé.
  const act = r?.report?.ending ? 3 : Number(/^trophee-(\d)/.exec(r?.event?.id ?? '')?.[1] ?? 0);
  if (act && !road.bosses.includes(act)) writeRoad({ ...road, bosses: [...road.bosses, act] });
  if (!r?.report?.ending || road.won.includes(seed)) return [];
  const before = openCaptains(road);
  writeRoad({
    ...road,
    ...afterVictory(road, { degree: r.degree ?? 0, kit: s.survival?.hero?.kit ?? null }),
    won: [...road.won, seed].slice(-200),
  });
  return openCaptains(road).filter((id): id is KitId => id !== 'custom' && !before.includes(id));
}

/** Degrés ouverts. */
export const degreeOpen = (n: number): boolean => n <= road.degree + 1;
/** Ce qu'une victoire a ouvert : un wagon chez les marchands, la Guêpe dès le départ. */
export const unlockOpen = (id: UnlockId): boolean => {
  switch (id) {
    case 'cage':
      return road.bosses.includes(1);
    case 'chapelle':
      return road.bosses.includes(2);
    case 'guepe':
      return road.degree >= 0;
  }
};
export const lockedNow = (): UnlockId[] => UNLOCKS.map((u) => u.id).filter((id) => !unlockOpen(id));

export function noteAnswer(kit: KitId, v: VariantId, onRoad = false): void {
  const key = `${kit}:${v}`;
  if (!variantOpen(kit, v)) {
    if (onRoad) writeRoad({ ...road, answers: [...road.answers, key] });
    else write({ ...saved, answers: [...saved.answers, key] });
  }
  void api('/api/heros', { method: 'POST', body: { hero: kit, variant: v } }).catch(() => null);
}

/** Ce que ce compte a déjà fait sur la Route, sur un autre appareil. */
async function fetchRoad(answers: readonly string[]): Promise<void> {
  const r = await api<{ record: RoadProgress & { winners?: string[] } }>('/api/route').catch(
    () => null,
  );
  if (!r?.ok) return;
  const winners = r.record.winners ?? [];
  writeRoad({
    ...road,
    ...bestProgress(road, {
      opened: Number(r.record.opened) || 0,
      degree: Number(r.record.degree ?? -1),
      bosses: r.record.bosses ?? [],
    }),
    // Une réponse d'avant la remise à zéro ne compte que si l'on a regagné avec ce Capitaine.
    answers: [
      ...new Set([
        ...road.answers,
        ...answers.filter((a) => winners.includes(a.split(':')[0] ?? '')),
      ]),
    ],
  });
}

/** Demande au serveur ; sans compte ou hors ligne, on garde ce que dit le navigateur. */
export async function fetchRecord(): Promise<void> {
  const r = await api<{ fifth: boolean; wins: number; answers: string[] }>('/api/heros').catch(
    () => null,
  );
  if (!r?.ok) return;
  await fetchRoad(r.answers ?? []);
  write({
    ...saved,
    fifth: saved.fifth || !!r.fifth,
    wins: Math.max(saved.wins, Number(r.wins) || 0),
  });
}
