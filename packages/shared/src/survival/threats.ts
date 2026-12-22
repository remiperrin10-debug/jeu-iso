/**
 * Survie, deuxième version, étape A : la prochaine menace (choix entre trois vagues) et les pactes.
 *
 *  - Après chaque vague (sauf avant la 10e, le chef), trois menaces au choix : prudente, normale ou
 *    dangereuse. Le joueur voit le type d'ennemis, le danger et la récompense, pas leur nombre.
 *  - Après les vagues 2, 4, 6 et 8, trois pactes : un malus jusqu'à la fin de la run contre un gain
 *    immédiat. On peut refuser. Les pactes se cumulent.
 *
 * Tout ceci est une invention du jeu (aucune règle de Pathfinder) ; les chiffres seront réglés à la
 * fin de la feuille de route (étape E). Ici, seulement les données et leurs effets chiffrés ; les
 * tirages et les gains sont dans shop.ts, l'arrivée des ennemis dans run.ts.
 */
import { bossById } from '../data/bosses.ts';
import { hasBoon } from './relics.ts';
import type { GameState, SurvivalState } from '../state/types.ts';
import type { Reward } from './hero.ts';
import { ENGINES, waveDef } from './waves.ts';
import type { EngineKind, WaveDef } from './waves.ts';

export type Danger = 1 | 2 | 3;

export const DANGER_NAMES: Readonly<Record<Danger, string>> = {
  1: 'Danger faible',
  2: 'Danger moyen',
  3: 'Danger élevé',
};

/** Part du budget d'XP de la vague. */
export const DANGER_BUDGET: Readonly<Record<Danger, number>> = { 1: 0.8, 2: 1, 3: 1.3 };

/** Une menace proposée (ou choisie) : tout ce qu'il faut pour la rejouer depuis la sauvegarde. */
export interface Threat {
  themeId: string;
  danger: Danger;
  /** Engins de siège qui accompagnent la vague (étape D). */
  engines?: EngineKind[];
  /** Gagné en plus en repoussant la vague ; null pour la menace prudente (et or divisé par 2). */
  bonus: Reward | null;
}

export interface ThreatTheme {
  id: string;
  /** Nom selon la vague : le dernier dont la vague est atteinte. */
  name: string;
  /** Ce que le joueur voit : le type d'ennemis. */
  foes: string;
  from: number;
  to: number;
  /** À XP égale, certains pèsent bien plus (volants contre le cœur, orques contre les murs). */
  weight: number;
  pool: readonly string[];
  fixed?: readonly string[];
  sides: number;
  /** Assez organisés pour amener des engins de siège. */
  siege?: boolean;
}

export const THREAT_THEMES: readonly ThreatTheme[] = [
  {
    id: 'gobelins',
    name: 'Bande gobeline',
    foes: 'Gobelins, pyromanes et chantres de guerre',
    from: 2,
    to: 5,
    weight: 1,
    pool: ['goblin-warrior', 'goblin-commando', 'goblin-pyro', 'goblin-war-chanter'],
    siege: true,
    sides: 2,
  },
  {
    id: 'meute',
    name: 'Meute de loups',
    foes: 'Loups : rapides, ils attaquent en groupe',
    from: 2,
    to: 5,
    weight: 1,
    pool: ['wolf'],
    sides: 2,
  },
  {
    id: 'nuee',
    name: 'Nuée nocturne',
    foes: 'Chauves-souris géantes et loups : elles passent les murs',
    from: 2,
    to: 6,
    weight: 0.85,
    pool: ['wolf', 'giant-bat', 'giant-bat'],
    sides: 2,
  },
  {
    id: 'kobolds',
    name: 'Raid kobold',
    foes: 'Kobolds et leurs éclaireurs archers',
    from: 2,
    to: 6,
    weight: 1,
    pool: ['kobold-warrior', 'kobold-scout'],
    siege: true,
    sides: 3,
  },
  {
    id: 'squelettes',
    name: 'Morts sans repos',
    foes: 'Squelettes et zombis',
    from: 3,
    to: 7,
    weight: 1,
    pool: ['skeleton-guard', 'zombie-shambler', 'plague-zombie', 'wolf-skeleton'],
    siege: true,
    sides: 2,
  },
  {
    id: 'toiles',
    name: 'Toiles et ailes',
    foes: 'Araignée ogre, araignées chasseuses et chauves-souris',
    from: 5,
    to: 7,
    weight: 0.5,
    fixed: ['ogre-spider-weak'],
    pool: ['hunting-spider', 'giant-bat'],
    sides: 3,
  },
  {
    id: 'orques',
    name: 'Orques et gargouilles',
    foes: 'Orques, gargouilles volantes',
    from: 5,
    to: 8,
    weight: 0.62,
    pool: ['orc-scrapper', 'orc-veteran', 'gargoyle', 'goblin-war-chanter'],
    siege: true,
    sides: 2,
  },
  {
    id: 'commando',
    name: 'Coup de main',
    foes: 'Commandos gobelins et éclaireurs kobolds d’élite, de tous les côtés',
    from: 6,
    to: 9,
    weight: 1,
    pool: ['goblin-commando', 'goblin-pyro', 'kobold-scout', 'kobold-scout-elite'],
    siege: true,
    sides: 4,
  },
  {
    id: 'mage',
    name: 'Le mage squelette',
    foes: 'Mage squelette, morts-vivants d’élite',
    from: 7,
    to: 9,
    weight: 1,
    fixed: ['skeletal-mage'],
    pool: ['wolf-skeleton', 'plague-zombie', 'plague-zombie-elite', 'skeleton-guard'],
    sides: 3,
  },
  {
    id: 'harpie',
    name: 'Horde orque et harpie',
    foes: 'Harpie, orques d’élite et loups',
    from: 8,
    to: 9,
    weight: 0.87,
    fixed: ['harpy'],
    pool: ['orc-scrapper', 'orc-veteran', 'orc-scrapper-elite', 'orc-veteran-elite', 'wolf-elite'],
    siege: true,
    sides: 3,
  },
  {
    id: 'pierre',
    name: 'Vol de gargouilles',
    foes: 'Gargouilles et chauves-souris : toutes volent',
    from: 7,
    to: 9,
    weight: 0.72,
    pool: ['gargoyle', 'giant-bat'],
    sides: 3,
  },
];

/** Budget d'XP d'une vague de poids 1 (vagues 1 à 10 ; hors thème, celui de waves.ts). */
const BASE_BUDGET: readonly number[] = [50, 70, 80, 100, 120, 125, 130, 140, 150, 140];

export function themeById(id: string): ThreatTheme | undefined {
  return THREAT_THEMES.find((t) => t.id === id);
}

/** Composition de la vague : le boss, la menace choisie, ou la vague d'origine sans choix. */
export function threatDef(
  wave: number,
  threat: Threat | null | undefined,
  bossId?: string | null,
): WaveDef {
  const boss = bossById(bossId);
  if (boss)
    return {
      ...(boss.engines ? { engines: boss.engines } : {}),
      name: boss.name,
      budget: boss.budget,
      fixed: [boss.templateId, ...boss.guards],
      pool: boss.pool,
      sides: boss.sides,
    };
  const theme = threat ? themeById(threat.themeId) : undefined;
  if (!threat || !theme) return waveDef(wave);
  const base = BASE_BUDGET[wave - 1] ?? 140;
  const full = Math.round((base * theme.weight * DANGER_BUDGET[threat.danger]) / 5) * 5;
  const engines = threat.engines ?? [];
  // Les engins prennent la place d'une partie des ennemis (jamais plus de la moitié).
  const cost = engines.reduce((n, e) => n + ENGINES[e].xp, 0);
  return {
    name: theme.name,
    budget: Math.max(Math.ceil(full / 2), full - cost),
    ...(engines.length ? { engines } : {}),
    pool: theme.pool,
    ...(theme.fixed ? { fixed: theme.fixed } : {}),
    sides: theme.sides,
  };
}

/** Vague en cours, ou à venir quand elle est connue. */
export function runWaveDef(run: SurvivalState): WaveDef {
  return run.phase === 'prep'
    ? threatDef(run.wave + 1, chosenThreat(run), run.nextBoss)
    : threatDef(Math.max(1, run.wave), run.threat, run.boss?.id);
}

/** Menace choisie pour la prochaine vague. */
export function chosenThreat(run: SurvivalState): Threat | null {
  return run.nextThreat === undefined || run.nextThreat === null
    ? null
    : (run.threats?.[run.nextThreat] ?? null);
}

// ---------------------------------------------------------------------------------------------
// Pactes
// ---------------------------------------------------------------------------------------------

/** Vagues repoussées après lesquelles on propose des pactes. */
export const PACT_WAVES: readonly number[] = [2, 4, 6, 8];

export interface PactDef {
  id: string;
  name: string;
  /** Le malus, jusqu'à la fin de la run. */
  curse: string;
  /** 1 à 3 : plus le malus pèse, plus le gain est gros. */
  weight: Danger;
}

export const PACTS: readonly PactDef[] = [
  {
    id: 'horde',
    name: 'Appel de la horde',
    curse: 'Les vagues comptent un cinquième d’ennemis en plus.',
    weight: 3,
  },
  {
    id: 'endurcis',
    name: 'Peaux de fer',
    curse: 'Chaque ennemi arrive avec des PV temporaires : 4, puis 8 dès la vague 7.',
    weight: 3,
  },
  {
    id: 'fievre',
    name: 'Fièvre de la chasse',
    curse: 'Les ennemis se déplacent de 10 ft de plus.',
    weight: 2,
  },
  {
    id: 'ailes',
    name: 'Ailes noires',
    curse: 'Une chauve-souris géante accompagne chaque vague (deux dès la vague 7).',
    weight: 3,
  },
  {
    id: 'encerclement',
    name: 'Encerclement',
    curse: 'Les ennemis arrivent toujours des quatre côtés.',
    weight: 1,
  },
  {
    id: 'nuit',
    name: 'Nuit sans feu',
    curse: 'Braseros et lampes de la carte s’éteignent. Les vôtres (construits) éclairent encore.',
    weight: 2,
  },
  {
    id: 'brume',
    name: 'Brume montante',
    curse: 'La brume tombe : tout est masqué à plus de 30 ft.',
    weight: 1,
  },
  {
    id: 'coeur',
    name: 'Cœur fêlé',
    curse: 'Le cœur commence chaque vague avec la moitié de ses PV.',
    weight: 3,
  },
  {
    id: 'vermoulu',
    name: 'Bois vermoulu',
    curse: 'Portes, palissades et barricades ne sont réparées qu’à moitié.',
    weight: 1,
  },
  {
    id: 'dette',
    name: 'Dette de sang',
    curse: 'L’or gagné à chaque vague est divisé par deux.',
    weight: 2,
  },
  {
    id: 'marche-noir',
    name: 'Marché noir',
    curse: 'L’intendant vend tout moitié plus cher.',
    weight: 1,
  },
];

export interface PactOffer {
  pactId: string;
  gain: Reward;
}

export function pactById(id: string): PactDef | undefined {
  return PACTS.find((p) => p.id === id);
}

export function hasPact(s: GameState, id: string): boolean {
  return !!s.survival?.pacts?.includes(id);
}

/** Vague modifiée par les pactes acceptés. */
export function cursedDef(s: GameState, wave: number, def: WaveDef): WaveDef {
  const bats = hasPact(s, 'ailes') ? (wave >= 7 ? 2 : 1) : 0;
  return {
    ...def,
    budget: Math.round(
      def.budget *
        (hasPact(s, 'horde') ? 1.2 : 1) *
        (hasBoon(s, 'renforces') ? 1.25 : 1) *
        (hasBoon(s, 'affaiblis') ? 0.8 : 1),
    ),
    sides: hasPact(s, 'encerclement') ? 4 : def.sides,
    ...(bats ? { extra: Array.from({ length: bats }, () => 'giant-bat') } : {}),
  };
}

/** PV d'un ouvrage réparé entre deux vagues. */
export function repairedHp(s: GameState, structure: string | undefined, max: number): number {
  const half =
    structure === 'heart'
      ? hasPact(s, 'coeur')
      : hasPact(s, 'vermoulu') &&
        ['gate', 'palisade', 'barricade', 'door'].includes(structure ?? '');
  return half ? Math.ceil(max / 2) : max;
}
