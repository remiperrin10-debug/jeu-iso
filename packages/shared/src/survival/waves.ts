/**
 * Lot 7, étape 2 : les 10 vagues du mode survie.
 *
 * Difficulté : budget d'XP de la construction de rencontres (GM Core) ; chaque ennemi coûte l'XP
 * de son niveau par rapport au niveau du groupe (étape 4 : le niveau 3 du magicien au départ) :
 *   −4 : 10, −3 : 15, −2 : 20, −1 : 30, 0 : 40, +1 : 60, +2 : 80, +3 : 120, +4 : 160.
 * Étape 4 : budgets réglés par simulation (tools/sim-survival.ts, 96 runs jouées par l'ordinateur,
 * 12 magiciens) pour que la défaite devienne plus probable vague après vague (environ 7 % aux
 * vagues 5 et 6, 10 à 12 % aux vagues 7 et 8, 24 % à la 9e, 46 % au chef) et qu'environ une run
 * sur quatre gagne. Les budgets ne croissent pas toujours : à XP égale, les orques pèsent bien plus
 * que les gobelins ou les morts-vivants contre le fortin (Férocité, dégâts contre la Solidité).
 *
 * Lot 12 : difficulté relevée à toutes les vagues : budgets plus gros (sauf aux vagues 6 et 7,
 * où les volants et l'araignée ogre pèsent bien plus que leur XP contre le cœur du fortin) et
 * monstres du lot 12 (chauves-souris, gargouilles, harpie, gobelins spécialisés, araignée ogre,
 * mage squelette). Réglé par simulation pour qu'un joueur qui engage des renforts gagne environ
 * une run sur trois (le joueur simulé ferme la porte du donjon avant chaque vague).
 *
 * Composition : on tire au hasard (dés de la partie) des profils de la réserve de la vague tant
 * que le budget restant le permet ; la vague du chef ajoute d'abord sa garde fixe.
 */
import type { Roller } from '../rules/dice.ts';
import type { World } from '../state/types.ts';

export type EngineKind = 'ram' | 'ladders' | 'catapult';

export const ENGINES: Readonly<Record<EngineKind, { name: string; xp: number }>> = {
  ram: { name: 'bélier', xp: 20 },
  ladders: { name: 'échelles', xp: 15 },
  catapult: { name: 'catapulte', xp: 30 },
};

export interface WaveDef {
  name: string;
  budget: number;
  /** Profils tirés au hasard dans le budget. */
  pool: readonly string[];
  /** Profils toujours présents (le chef et sa garde), comptés dans le budget. */
  fixed?: readonly string[];
  /** En plus du budget (pacte « Ailes noires »). */
  extra?: readonly string[];
  /** Engins de siège (étape D), déjà déduits du budget. */
  engines?: readonly EngineKind[];
  /** Nombre de côtés d'où arrivent les ennemis. */
  sides: number;
}

export const WAVE_COUNT = 10;
/** Dernière vague de la deuxième moitié : une seconde victoire ; après elle, le mode sans fin. */
export const SECOND_HALF = 20;

/** « Vague 4/10 », « Vague 14/20 », puis « Vague 23 (sans fin) ». */
export function waveLabel(wave: number): string {
  return wave > SECOND_HALF
    ? `Vague ${wave} (sans fin)`
    : `Vague ${wave}/${wave > WAVE_COUNT ? SECOND_HALF : WAVE_COUNT}`;
}
/**
 * Lot 7, étape 4 : niveau de référence du budget d'XP des vagues : celui du magicien au départ.
 * Les vagues ne grossissent pas quand il monte de niveau : ses niveaux 4 et 5 le rendent plus fort,
 * la difficulté vient des budgets, réglés par simulation (tools/sim-survival.ts).
 */
export const WAVE_REFERENCE_LEVEL = 3;
/** Au plus tant d'ennemis par vague (lisibilité, durée des tours de l'ordinateur). */
export const WAVE_MAX_CREATURES = 14;

export const WAVES: readonly WaveDef[] = [
  {
    name: 'Éclaireurs gobelins',
    budget: 50,
    pool: ['goblin-warrior'],
    sides: 1,
  },
  {
    name: 'Bande gobeline',
    budget: 70,
    pool: ['goblin-warrior', 'goblin-commando', 'goblin-pyro', 'goblin-war-chanter'],
    sides: 2,
  },
  { name: 'Meute et nuée', budget: 80, pool: ['wolf', 'giant-bat'], sides: 2 },
  {
    name: 'Kobolds et chauves-souris',
    budget: 100,
    pool: ['kobold-warrior', 'kobold-scout', 'giant-bat'],
    sides: 2,
  },
  {
    name: 'Morts-vivants',
    budget: 120,
    pool: ['skeleton-guard', 'zombie-shambler', 'plague-zombie', 'wolf-skeleton'],
    sides: 2,
  },
  {
    name: 'Toiles et ailes',
    budget: 60,
    // L'araignée ogre faible (créature 4) seule : ses toiles et son venin suffisent.
    fixed: ['ogre-spider-weak'],
    pool: ['hunting-spider', 'giant-bat'],
    sides: 3,
  },
  {
    name: 'Orques et gargouilles',
    budget: 80,
    pool: ['orc-scrapper', 'orc-veteran', 'gargoyle', 'goblin-war-chanter'],
    sides: 2,
  },
  {
    name: 'Kobolds, morts-vivants et mage',
    budget: 140,
    fixed: ['skeletal-mage'],
    pool: [
      'kobold-scout',
      'kobold-scout-elite',
      'wolf-skeleton',
      'plague-zombie',
      'plague-zombie-elite',
      'goblin-pyro',
    ],
    sides: 3,
  },
  {
    name: 'Horde orque et harpie',
    budget: 130,
    fixed: ['harpy'],
    pool: [
      'orc-scrapper',
      'orc-veteran',
      'orc-scrapper-elite',
      'orc-veteran-elite',
      'wolf',
      'wolf-elite',
    ],
    sides: 3,
  },
  {
    name: 'Le chef de guerre',
    budget: 140,
    fixed: ['orc-warchief', 'orc-veteran', 'orc-veteran'],
    pool: ['orc-scrapper', 'orc-scrapper-elite', 'orc-veteran', 'wolf-elite', 'gargoyle'],
    sides: 2,
  },
];

/** XP d'une créature selon l'écart entre son niveau et celui du groupe (GM Core). */
export function creatureXp(creatureLevel: number, partyLevel: number): number {
  const d = creatureLevel - partyLevel;
  if (d < -4) return 0;
  const table: Record<number, number> = {
    [-4]: 10,
    [-3]: 15,
    [-2]: 20,
    [-1]: 30,
    0: 40,
    1: 60,
    2: 80,
    3: 120,
    4: 160,
  };
  // Au-delà (mode sans fin, au niveau de référence) : le double tous les deux niveaux.
  return table[d] ?? (d % 2 === 1 ? 120 : 160) * 2 ** Math.floor((d - 3) / 2);
}

export function waveDef(wave: number): WaveDef {
  const def = WAVES[wave - 1];
  if (!def) throw new Error(`Vague inconnue : ${wave}.`);
  return def;
}

/** Profils des ennemis de la vague (ordre de tirage). */
export function waveRoster(
  world: World,
  wave: number,
  partyLevel: number,
  dice: Roller,
  def: WaveDef = waveDef(wave),
): string[] {
  const xpOf = (id: string): number => {
    const t = world.templates[id];
    if (!t) throw new Error(`Profil inconnu : ${id}`);
    return creatureXp(t.level, partyLevel);
  };
  const out: string[] = [...(def.fixed ?? [])];
  let left = def.budget - out.reduce((n, id) => n + xpOf(id), 0);
  const pool = def.pool.filter((id) => xpOf(id) > 0);
  const most = WAVE_MAX_CREATURES + Math.min(4, Math.max(0, wave - WAVE_COUNT));
  while (out.length < most) {
    const fits = pool.filter((id) => xpOf(id) <= left);
    if (fits.length === 0) break;
    const pick = fits[dice.die(fits.length) - 1] ?? fits[0] ?? '';
    out.push(pick);
    left -= xpOf(pick);
  }
  return [...out, ...(def.extra ?? [])];
}
