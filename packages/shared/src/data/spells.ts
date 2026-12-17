/**
 * Sorts du lot 2b — Pathfinder Player Core (Remaster, licence ORC).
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
  | 'healersBlessing';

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
  'enemy' | 'ally' | 'dying' | 'self' | 'cone' | 'burst2x2' | 'emanation';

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
  /** 0 = tour de magie. */
  rank: 0 | 1;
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
};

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
};
