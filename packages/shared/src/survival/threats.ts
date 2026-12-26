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
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { bossById } from '../data/bosses.ts';
import { ELITE_IDS } from '../data/bestiary.ts';
import { hasBoon, hasPact } from './relics.ts';
import { hasScar } from './scars.ts';
import { hasLegend } from './region.ts';
import type { GameState, SurvivalState } from '../state/types.ts';
import type { Reward } from './hero.ts';
import { TIER, hasTier } from './tiers.ts';
import { curseCount } from './second.ts';
import { ENGINES, SECOND_HALF, waveDef } from './waves.ts';
import type { EngineKind, WaveDef } from './waves.ts';

export { hasPact } from './relics.ts';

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
    weight: 0.7,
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
  // Mode sans fin : trolls, ogres, wyvernes et géants (créatures 3 à 10).
  {
    id: 'ogres',
    name: 'Famille d’ogres',
    foes: 'Ogres : lents d’esprit, lourds de poing',
    from: 11,
    to: 16,
    weight: 1,
    pool: ['ogre', 'ogre-elite'],
    siege: true,
    sides: 2,
  },
  {
    id: 'trolls',
    name: 'Trolls affamés',
    foes: 'Trolls : seuls le feu et l’électricité les empêchent de se régénérer',
    from: 11,
    to: 17,
    weight: 1,
    pool: ['troll-weak', 'troll'],
    sides: 2,
  },
  {
    id: 'ailes',
    name: 'Jeunes wyvernes',
    foes: 'Wyvernes et grandes chauves-souris : elles passent les murs',
    from: 12,
    to: 18,
    weight: 0.65,
    pool: ['wyvern-weak', 'giant-bat-elite'],
    sides: 3,
  },
  {
    id: 'chef-ogre',
    name: 'Le clan du crochet',
    foes: 'Un chef ogre et sa famille',
    from: 14,
    to: 20,
    weight: 1,
    fixed: ['ogre-boss'],
    pool: ['ogre', 'ogre-elite'],
    siege: true,
    sides: 2,
  },
  {
    id: 'collines',
    name: 'Géants des collines',
    foes: 'Géants : leurs rochers portent à 120 ft',
    from: 15,
    to: 21,
    weight: 1,
    pool: ['hill-giant-weak', 'hill-giant'],
    sides: 2,
  },
  {
    id: 'guerre-trolls',
    name: 'Trolls de guerre',
    foes: 'Trolls d’élite : du feu, vite',
    from: 18,
    to: 999,
    weight: 1,
    pool: ['troll', 'troll-elite'],
    siege: true,
    sides: 3,
  },
  {
    id: 'wyvernes',
    name: 'Vol de wyvernes',
    foes: 'Wyvernes adultes : dards venimeux, elles passent les murs',
    from: 18,
    to: 999,
    weight: 0.65,
    pool: ['wyvern', 'wyvern-elite'],
    sides: 3,
  },
  {
    id: 'geants-pierre',
    name: 'Géants de pierre',
    foes: 'Géants de pierre et des collines, rochers à 120 ft',
    from: 18,
    to: 999,
    weight: 1,
    pool: ['hill-giant', 'stone-giant'],
    sides: 2,
  },
  {
    id: 'givre',
    name: 'Marche du givre',
    foes: 'Géants du givre : le feu les blesse, le froid ne leur fait rien',
    from: 20,
    to: 999,
    weight: 1,
    pool: ['frost-giant-weak', 'frost-giant', 'wolf-elite'],
    sides: 2,
  },
  {
    id: 'forge',
    name: 'Forge ardente',
    foes: 'Géants de feu : le froid les blesse, le feu ne leur fait rien',
    from: 22,
    to: 999,
    weight: 1,
    pool: ['fire-giant-weak', 'fire-giant', 'troll-elite'],
    siege: true,
    sides: 2,
  },
];

/** Budget d'XP d'une vague de poids 1 (vagues 1 à 10 ; hors thème, celui de waves.ts). */
const BASE_BUDGET: readonly number[] = [50, 70, 80, 100, 120, 125, 130, 140, 150, 140];

/**
 * Croissance du budget par vague au-delà de la 10e, cumulée : 7 % jusqu'à la 20e (les malédictions
 * font le reste), 10 % ensuite.
 */
const SECOND_GROWTH = 1.07;
const ENDLESS_GROWTH = 1.1;
/** Budget de base ; au-delà de la 10e vague, il grossit à chaque vague. */
function baseBudget(wave: number): number {
  const last = BASE_BUDGET[BASE_BUDGET.length - 1] ?? 140;
  return wave <= BASE_BUDGET.length ? (BASE_BUDGET[wave - 1] ?? last) : last * endlessGrowth(wave);
}

function endlessGrowth(wave: number): number {
  const over = Math.max(0, wave - SECOND_HALF);
  return SECOND_GROWTH ** Math.max(0, wave - over - BASE_BUDGET.length) * ENDLESS_GROWTH ** over;
}

/** Ce thème peut-il venir à cette vague ? Ceux des dernières vagues restent jusqu'à la 14e. */
export function themeFits(t: ThreatTheme, wave: number): boolean {
  const last = BASE_BUDGET.length;
  if (wave > last && wave <= 14 && t.from <= last && t.to >= 7) return true;
  return t.from <= wave && wave <= t.to;
}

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
      budget: Math.round(boss.budget * ENDLESS_GROWTH ** Math.max(0, wave - boss.wave)),
      fixed: [boss.templateId, ...boss.guards],
      pool: boss.pool,
      sides: boss.sides,
    };
  const theme = threat ? themeById(threat.themeId) : undefined;
  // Mode sans fin, menace pas encore choisie : la dernière vague connue sert de repère.
  if (!threat || !theme) return waveDef(Math.min(wave, BASE_BUDGET.length));
  const base = baseBudget(wave);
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

export interface PactDef {
  id: string;
  name: string;
  /** Le malus, jusqu'à la fin de la run. */
  curse: string;
  /** 1 à 3 : plus le malus pèse, plus le gain est gros. */
  weight: Danger;
  /** Pacte de pouvoir : ce qu'il donne jusqu'à la fin de la run, à la place d'un gain. */
  power?: string;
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
  {
    id: 'oeil',
    name: 'Mauvais œil',
    curse: 'Les ennemis ont +1 à leurs jets d’attaque.',
    weight: 3,
  },
  {
    id: 'ecailles',
    name: 'Écailles noires',
    curse: 'La CA des ennemis augmente de 1.',
    weight: 3,
  },
  {
    id: 'voiles',
    name: 'Esprits voilés',
    curse: 'Les ennemis ont +1 à leurs jets de sauvegarde.',
    weight: 2,
  },
  {
    id: 'lames',
    name: 'Lames dentelées',
    curse: 'Un coup critique d’un ennemi fait saigner sa victime (1d4 par round).',
    weight: 2,
  },
  {
    id: 'fanatisme',
    name: 'Fanatisme',
    curse: 'Plus rien n’effraie les ennemis (sorts, Démoraliser, reliques).',
    weight: 1,
  },
  {
    id: 'souffle',
    name: 'Dernier souffle',
    curse: 'Un ennemi sur quatre reste debout à 1 PV la première fois qu’il devrait mourir.',
    weight: 2,
  },
  {
    id: 'meneur',
    name: 'Le meneur',
    curse: 'Un ennemi d’élite accompagne chaque vague (il ne laisse pas de coffre).',
    weight: 3,
  },
  {
    id: 'corrosif',
    name: 'Sang corrosif',
    curse: 'Tuer un ennemi au contact inflige 2 dégâts d’acide à qui l’a tué.',
    weight: 1,
  },
  {
    id: 'troll',
    name: 'Sang de troll',
    curse: 'Chaque ennemi regagne 2 PV au début de chaque round (sauf les engins).',
    weight: 2,
  },
  {
    id: 'avant-garde',
    name: 'Avant-garde',
    curse: 'Les ennemis ont +4 à l’initiative.',
    weight: 1,
  },
  {
    id: 'sapeurs',
    name: 'Sapeurs',
    curse: 'Chaque coup d’un ennemi contre le cœur ou un ouvrage inflige 3 dégâts de plus.',
    weight: 3,
  },
  {
    id: 'train',
    name: 'Train de siège',
    curse: 'Dès la vague 3, chaque vague amène un engin de siège de plus.',
    weight: 3,
  },
  {
    id: 'chair',
    name: 'Chair offerte',
    curse: 'Votre héros perd 10 PV maximum.',
    weight: 2,
  },
  {
    id: 'jambes',
    name: 'Jambes de plomb',
    curse: 'Pendant les vagues, vos défenseurs perdent 5 ft de Vitesse.',
    weight: 1,
  },
  {
    id: 'source',
    name: 'Source tarie',
    curse: 'Votre héros commence chaque vague avec 1 point de focalisation de moins.',
    weight: 1,
  },
  {
    id: 'page',
    name: 'Page arrachée',
    curse: 'À chaque vague, votre premier sort préparé de rang 1 est déjà dépensé.',
    weight: 2,
  },
  {
    id: 'desertion',
    name: 'Désertion',
    curse: 'Trois gardes au plus, au lieu de six ; les autres s’en vont tout de suite.',
    weight: 2,
  },
  {
    id: 'solde',
    name: 'Solde doublée',
    curse: 'Les renforts et leur entraînement coûtent le double.',
    weight: 1,
  },
  {
    id: 'etoile',
    name: 'Mauvaise étoile',
    curse: 'Repousser une vague ne donne plus de point d’héroïsme.',
    weight: 1,
  },
  {
    id: 'outils',
    name: 'Outils rouillés',
    curse: 'Une vague repoussée rapporte 2 pièces de construction de moins.',
    weight: 2,
  },
  {
    id: 'route',
    name: 'Route coupée',
    curse: 'Plus aucun événement en chemin (les lieux, eux, restent).',
    weight: 1,
  },
];

/** 26/12/2026 : cinq pactes qui donnent un vrai pouvoir, contre un vrai prix. */
export const POWER_PACTS: readonly PactDef[] = [
  {
    id: 'encre',
    name: 'Encre de sang',
    curse: 'Chaque sort lancé avec un emplacement coûte 3 PV à votre héros.',
    power: 'Les sorts offensifs de votre héros font un dé de dégâts de plus.',
    weight: 3,
  },
  {
    id: 'legion',
    name: 'Légion des perdus',
    curse: 'Vos gardes ont 6 PV de moins.',
    power: 'Dix gardes au lieu de six, et deux recrues après chaque vague.',
    weight: 2,
  },
  {
    id: 'ermite',
    name: 'Vœu de l’ermite',
    curse: 'Vos renforts s’en vont, et plus aucun ne viendra.',
    power: 'Votre héros a une action de plus à chaque tour.',
    weight: 3,
  },
  {
    id: 'talion',
    name: 'Loi du talion',
    curse: 'Les coups des ennemis font 3 dégâts de plus.',
    power: 'Les coups de vos défenseurs font 4 dégâts de plus.',
    weight: 2,
  },
  {
    id: 'paille',
    name: 'Bâtisseur pressé',
    curse: 'Les ouvrages que vous construisez n’ont que la moitié de leurs PV.',
    power: 'Tout ce que vous construisez coûte moitié moins de pièces.',
    weight: 2,
  },
];

export interface PactOffer {
  pactId: string;
  gain: Reward;
}

export function pactById(id: string): PactDef | undefined {
  return PACTS.find((p) => p.id === id) ?? POWER_PACTS.find((p) => p.id === id);
}

/** Pression de la carte : nulle à la 1re vague, entière à partir de la 7e. */
export function pressureAt(s: GameState, wave: number): number {
  const p = survivalMapOf(s).pressure;
  return 1 + (p - 1) * Math.min(1, (wave - 1) / 6);
}

/** Challenger : les vagues entre les boss sont un quart plus grosses (décision du 26/12/2026). */
const FILLER_WAVES: readonly number[] = [2, 3, 4, 7, 8, 9];
const FILLER_CROWD = 1.25;

/** Vague à partir de laquelle l'ennemi peut amener des engins de siège. */
export const SIEGE_FROM = 3;

/** Engins qui servent à quelque chose sur cette carte. */
export function usefulEngines(s: GameState): EngineKind[] {
  return [
    'ram',
    ...(survivalMapOf(s).outdoor ? (['catapult'] as const) : []),
    // Les échelles ne servent que contre une palissade ou une grande porte.
    ...(s.creatures.some((c) => c.structure === 'palisade') ? (['ladders'] as const) : []),
  ];
}

/** Pacte « Train de siège » : le premier engin utile que la vague n'a pas encore. */
function moreEngine(s: GameState, def: WaveDef): EngineKind | null {
  return usefulEngines(s).find((e) => !def.engines?.includes(e)) ?? null;
}

/** Pacte « Le meneur » : un ennemi d'élite du même genre que la vague (hors budget). */
export function leaderOf(def: WaveDef): string {
  const kin = def.pool.map((id) => id.replace(/-elite$/, '')).find((id) => ELITE_IDS.includes(id));
  return `${kin ?? 'wolf'}-elite`;
}

/** Mode Challenger : un cinquième d'ennemis de plus à chaque vague (réglé par simulation). */
export const CHALLENGER_CROWD = 1.2;

/** Vague modifiée par la carte, les pactes acceptés et les traces des événements. */
export function cursedDef(s: GameState, wave: number, def: WaveDef): WaveDef {
  const leader = hasPact(s, 'meneur') ? leaderOf(def) : null;
  const extra = [
    ...Array.from({ length: hasPact(s, 'ailes') ? (wave >= 7 ? 2 : 1) : 0 }, () => 'giant-bat'),
    ...(hasScar(s, 'nid') ? ['giant-bat'] : []),
    ...(leader ? [leader] : []),
  ];
  const engine = hasPact(s, 'train') && wave >= SIEGE_FROM ? moreEngine(s, def) : null;
  return {
    ...def,
    budget: Math.round(
      def.budget *
        pressureAt(s, wave) *
        (hasPact(s, 'horde') ? 1.2 : 1) *
        1.1 ** curseCount(s, 'nuee') *
        (hasTier(s, 1) ? CHALLENGER_CROWD : 1) *
        (hasTier(s, 1) && FILLER_WAVES.includes(wave) ? FILLER_CROWD : 1) *
        (hasTier(s, TIER.crowd) ? 1.15 : 1) *
        (hasBoon(s, 'renforces') ? 1.25 : 1) *
        (s.survival?.contract?.id === 'horde' ? 1.25 : 1) *
        (hasBoon(s, 'affaiblis') ? 0.8 : 1) *
        (hasScar(s, 'traque') ? 1.1 : 1) *
        (hasScar(s, 'guetteurs') ? 0.9 : 1) *
        (hasLegend(s, 'cor') ? 0.8 : 1),
    ),
    sides: hasPact(s, 'encerclement') ? 4 : def.sides,
    ...(extra.length ? { extra } : {}),
    ...(engine ? { engines: [...(def.engines ?? []), engine] } : {}),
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
