/**
 * Sorts du lot 2b — Pathfinder Player Core (Remaster, licence ORC).
 * Lot 7 : intensification (Heightened) et convocations (summon animal p. 360, summon undead
 * p. 361, summon elemental p. 360 ; trait summon p. 360 ; traits summoned et minion p. 301).
 * Valeurs relevées dans le Player Core (heal, bless, sleep, grease, breathe fire, force barrage,
 * divine lance, electric arc, caustic blast, shield, telekinetic projectile, stabilize,
 * force bolt, healer's blessing) ; consultables sur https://2e.aonprd.com/Spells.aspx.
 *
 * La logique de lancement est dans combat/spells.ts. Ici, uniquement des données.
 */
import type { DamageType, EnergyType } from './items.ts';

export type SpellId =
  | 'heal'
  | 'bless'
  | 'sleep'
  | 'grease'
  | 'breatheFire'
  | 'forceBarrage'
  | 'divineLance'
  | 'electricArc'
  | 'causticBlast'
  | 'shield'
  | 'telekineticProjectile'
  | 'stabilize'
  | 'forceBolt'
  | 'healersBlessing'
  // Lot 7
  | 'summonAnimal'
  | 'summonUndead'
  | 'summonElemental';

/**
 * Comment le sort choisit ce qu'il touche.
 * - enemy / ally : une créature (ally = soi-même ou un allié) ;
 * - dying : un allié mourant ;
 * - self : aucun choix ;
 * - cone : cône partant du lanceur, dans une des 8 directions ;
 * - burst2x2 : explosion de 5 ft = les 4 cases autour d'un coin de case ;
 * - emanation : toutes les cases à portée du lanceur.
 */
export type SpellTargeting =
  | 'enemy'
  | 'ally'
  | 'dying'
  | 'self'
  | 'cone'
  | 'burst2x2'
  | 'emanation'
  /** Lot 7 : une case libre à portée, où apparaît la créature convoquée. */
  | 'summon';

export type SaveType = 'fortitude' | 'reflex' | 'will';

export interface SpellDamage {
  count: number;
  sides: number;
  flat?: number;
  type: EnergyType | DamageType;
}

export interface SpellDef {
  id: SpellId;
  name: string;
  /** 0 = tour de magie (rang 1 de base, intensifié automatiquement). */
  rank: 0 | 1 | 2 | 3;
  /** Nombres d'actions possibles (Guérison : 1 à 3). */
  actions: readonly number[];
  targeting: SpellTargeting;
  /** Portée en pieds (0 = contact pour une cible, taille de la zone pour un cône ou une émanation). */
  range: number;
  maxTargets?: number;
  concentrate: boolean;
  manipulate: boolean;
  /** Jet d'attaque de sort (compte pour les attaques multiples). */
  attack?: boolean;
  save?: SaveType;
  basicSave?: boolean;
  incapacitation?: boolean;
  damage?: SpellDamage;
  /** Durée en rounds (1 minute = 10 rounds). */
  durationRounds?: number;
  /** Résumé affiché dans la fiche et l'infobulle. */
  summary: string;
  /**
   * Lot 7 : intensification. Tous les `every` rangs au-dessus du rang de base : dés de dégâts
   * (`dice`), dégâts fixes (`flat`), dégâts persistants (`persistent`), projectiles par action
   * (`shards`), Solidité du Bouclier (`hardness`).
   */
  heighten?: {
    every: 1 | 2;
    dice?: number;
    flat?: number;
    persistent?: number;
    shards?: number;
    hardness?: number;
  };
  /** Lot 7 : convocation (trait de la créature convoquée). */
  summon?: 'animal' | 'undead' | 'elemental';
  /** Lot 7 : maintenu (Maintenir, 1 action par tour), jusqu'à `durationRounds`. */
  sustained?: boolean;
}

export const SPELLS: Readonly<Record<SpellId, SpellDef>> = {
  heal: {
    id: 'heal',
    name: 'Guérison',
    rank: 1,
    actions: [1, 2, 3],
    targeting: 'ally',
    range: 30,
    concentrate: false,
    manipulate: true,
    damage: { count: 1, sides: 8, type: 'vitality' },
    summary:
      '1 action : contact, 1d8 PV. 2 actions : 30 ft, 1d8 + 8 PV. 3 actions : émanation de 30 ft, 1d8 PV à toutes les créatures vivantes (ennemis compris).',
  },
  bless: {
    id: 'bless',
    name: 'Bénédiction',
    rank: 1,
    actions: [2],
    targeting: 'emanation',
    range: 15,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      'Émanation de 15 ft : +1 de statut aux jets d’attaque du lanceur et de ses alliés dans la zone. Maintenir (1 action, une fois par round) : +10 ft de rayon.',
  },
  sleep: {
    id: 'sleep',
    name: 'Sommeil',
    rank: 1,
    actions: [2],
    targeting: 'burst2x2',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'will',
    incapacitation: true,
    summary:
      'Explosion de 5 ft à 30 ft, Volonté : échec ou échec critique = endormi. Les dégâts, les soins ou un allié (Interagir) réveillent.',
  },
  grease: {
    id: 'grease',
    name: 'Graisse',
    rank: 1,
    actions: [2],
    targeting: 'burst2x2',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    durationRounds: 10,
    summary:
      '4 cases à 30 ft pendant 1 minute. Réflexes ou Acrobaties : échec = à terre. Entrer dans la graisse en marchant impose un nouveau jet.',
  },
  breatheFire: {
    id: 'breatheFire',
    name: 'Souffle de feu',
    rank: 1,
    actions: [2],
    targeting: 'cone',
    range: 15,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 2, sides: 6, type: 'fire' },
    summary: 'Cône de 15 ft : 2d6 feu, Réflexes basique. Touche aussi les alliés.',
    heighten: { every: 1, dice: 2 },
  },
  forceBarrage: {
    id: 'forceBarrage',
    name: 'Projectile magique',
    rank: 1,
    actions: [1, 2, 3],
    targeting: 'enemy',
    range: 120,
    concentrate: true,
    manipulate: true,
    damage: { count: 1, sides: 4, flat: 1, type: 'force' },
    summary: '120 ft : 1 projectile par action, 1d4 + 1 force chacun, touche automatiquement.',
    heighten: { every: 2, shards: 1 },
  },
  divineLance: {
    id: 'divineLance',
    name: 'Lance divine',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 60,
    concentrate: true,
    manipulate: true,
    attack: true,
    damage: { count: 2, sides: 4, type: 'spirit' },
    summary: '60 ft : attaque de sort, 2d4 esprit (double sur un critique).',
  },
  electricArc: {
    id: 'electricArc',
    name: 'Arc électrique',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    maxTargets: 2,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 2, sides: 4, type: 'electricity' },
    summary: '30 ft, 1 ou 2 cibles : 2d4 électricité, Réflexes basique.',
    heighten: { every: 1, dice: 1 },
  },
  causticBlast: {
    id: 'causticBlast',
    name: 'Explosion caustique',
    rank: 0,
    actions: [2],
    targeting: 'burst2x2',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 1, sides: 8, type: 'acid' },
    summary:
      'Explosion de 5 ft à 30 ft : 1d8 acide, Réflexes basique ; échec critique : 1 acide persistant.',
    heighten: { every: 2, dice: 1, persistent: 1 },
  },
  shield: {
    id: 'shield',
    name: 'Bouclier',
    rank: 0,
    actions: [1],
    targeting: 'self',
    range: 0,
    concentrate: true,
    manipulate: false,
    summary:
      '+1 de circonstance à la CA jusqu’au début du prochain tour ; permet un Blocage (Solidité 5), après quoi le sort ne peut plus être lancé de la rencontre.',
    heighten: { every: 2, hardness: 5 },
  },
  telekineticProjectile: {
    id: 'telekineticProjectile',
    name: 'Projectile télékinésique',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    attack: true,
    damage: { count: 2, sides: 6, type: 'bludgeoning' },
    summary: '30 ft : attaque de sort, 2d6 contondants (double sur un critique).',
    heighten: { every: 1, dice: 1 },
  },
  stabilize: {
    id: 'stabilize',
    name: 'Stabilisation',
    rank: 0,
    actions: [2],
    targeting: 'dying',
    range: 30,
    concentrate: true,
    manipulate: true,
    summary: '30 ft : un allié mourant perd l’état mourant (il reste inconscient à 0 PV).',
  },
  forceBolt: {
    id: 'forceBolt',
    name: 'Trait de force',
    rank: 1,
    actions: [1],
    targeting: 'enemy',
    range: 30,
    concentrate: false,
    manipulate: true,
    damage: { count: 1, sides: 4, flat: 1, type: 'force' },
    summary: 'Sort de focalisation, 30 ft : 1d4 + 1 force, touche automatiquement.',
    heighten: { every: 2, dice: 1, flat: 1 },
  },
  healersBlessing: {
    id: 'healersBlessing',
    name: 'Bénédiction du guérisseur',
    rank: 1,
    actions: [1],
    targeting: 'ally',
    range: 30,
    concentrate: true,
    manipulate: false,
    durationRounds: 10,
    summary:
      'Sort de focalisation, 30 ft, 1 minute : la cible regagne 2 PV de plus chaque fois qu’un sort de Guérison la soigne.',
  },
  // Lot 7 : convocations (Player Core p. 360-361).
  summonAnimal: {
    id: 'summonAnimal',
    name: 'Convocation d’animal',
    rank: 1,
    actions: [3],
    targeting: 'summon',
    range: 30,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summon: 'animal',
    sustained: true,
    summary:
      'Un animal apparaît à 30 ft (niveau −1 ; 1 au rang 2 ; 2 au rang 3) et agit aussitôt (2 actions). Maintenir (1 action) : il agit à nouveau. 1 minute au plus.',
  },
  summonUndead: {
    id: 'summonUndead',
    name: 'Convocation de mort-vivant',
    rank: 1,
    actions: [3],
    targeting: 'summon',
    range: 30,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summon: 'undead',
    sustained: true,
    summary:
      'Un mort-vivant apparaît à 30 ft (niveau −1 ; 1 au rang 2 ; 2 au rang 3) et agit aussitôt (2 actions). Maintenir (1 action) : il agit à nouveau. 1 minute au plus.',
  },
  summonElemental: {
    id: 'summonElemental',
    name: 'Convocation d’élémentaire',
    rank: 2,
    actions: [3],
    targeting: 'summon',
    range: 30,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summon: 'elemental',
    sustained: true,
    summary:
      'Un élémentaire apparaît à 30 ft (niveau 1 ; 2 au rang 3) et agit aussitôt (2 actions). Maintenir (1 action) : il agit à nouveau. 1 minute au plus.',
  },
};

/**
 * Rang maximal de créature convocable selon le rang du sort (trait summon, Player Core p. 360) :
 * rang 1 : −1 ; 2 : 1 ; 3 : 2 ; 4 : 3 ; 5 : 5 ; puis +2 par rang.
 */
export function summonMaxLevel(rank: number): number {
  if (rank <= 1) return -1;
  if (rank <= 4) return rank - 1;
  return 5 + (rank - 5) * 2;
}

/** Rang des tours de magie et des sorts de focalisation : moitié du niveau, arrondie au-dessus. */
export function autoHeightenRank(level: number): number {
  return Math.max(1, Math.ceil(level / 2));
}

/** Nombre de paliers d'intensification au rang donné (0 sans intensification). */
export function heightenSteps(spell: SpellDef, rank: number): number {
  if (!spell.heighten) return 0;
  return Math.max(0, Math.floor((rank - Math.max(1, spell.rank)) / spell.heighten.every));
}

/** Dégâts du sort lancé à ce rang (intensification comprise). */
export function spellDamageAt(spell: SpellDef, rank: number): SpellDamage | undefined {
  const d = spell.damage;
  if (!d) return undefined;
  const n = heightenSteps(spell, rank);
  const h = spell.heighten;
  if (!h || n === 0) return d;
  return {
    ...d,
    count: d.count + (h.dice ?? 0) * n,
    ...(d.flat !== undefined || h.flat ? { flat: (d.flat ?? 0) + (h.flat ?? 0) * n } : {}),
  };
}

export function spellById(id: string): SpellDef {
  const s = (SPELLS as Record<string, SpellDef | undefined>)[id];
  if (!s) throw new Error(`Sort inconnu : ${id}`);
  return s;
}

export const DAMAGE_TYPE_LABELS: Readonly<Record<string, string>> = {
  fire: 'feu',
  electricity: 'électricité',
  acid: 'acide',
  force: 'force',
  spirit: 'esprit',
  vitality: 'vital',
  slashing: 'tranchants',
  piercing: 'perforants',
  bludgeoning: 'contondants',
  poison: 'poison',
  cold: 'froid',
  void: 'vide',
  bleed: 'saignement',
};
