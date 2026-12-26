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
  | 'light'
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
  | 'summonElemental'
  // Lot 7, étape 3 : sorts des écoles du mode survie (Player Core).
  | 'gougingClaw'
  | 'tangleVine'
  | 'voidWarp'
  | 'mysticArmor'
  | 'grimTendrils'
  | 'spiderSting'
  | 'fear'
  | 'fireball'
  | 'slow'
  | 'vampiricFeast'
  | 'fortifySummoning'
  | 'scrambleBody'
  // Lot 10, étape 1 : nouveaux sorts du Player Core (rangs 0 à 3, quatre traditions).
  | 'daze'
  | 'vitalityLash'
  | 'ignition'
  | 'frostbite'
  | 'guidance'
  | 'command'
  | 'enfeeble'
  | 'dizzyingColors'
  | 'thunderstrike'
  | 'sanctuary'
  | 'soothe'
  | 'sureStrike'
  | 'runicWeapon'
  | 'blur'
  | 'noiseBlast'
  | 'resistEnergy'
  | 'haste'
  | 'blindness'
  | 'lightningBolt'
  | 'heroism'
  // Lot 10, étape 2 : vision et contre-magie.
  | 'invisibility'
  | 'seeTheUnseen'
  | 'darkvision'
  | 'darkness'
  | 'dispelMagic'
  // Lot 11 : barde (composition) et ensorceleur draconique (sort de lignage).
  // 24/12/2026 : rangs 2 à 5.
  | 'mist'
  | 'floatingFlame'
  | 'acidGrip'
  | 'web'
  | 'wallOfThorns'
  | 'earthbind'
  | 'paralyze'
  | 'wallOfFire'
  | 'weaponStorm'
  | 'confusion'
  | 'fly'
  | 'translocate'
  | 'mountainResilience'
  | 'wallOfStone'
  | 'howlingBlizzard'
  | 'toxicCloud'
  | 'impalingSpike'
  | 'invokeSpirits'
  | 'courageousAnthem'
  // Dons du 24/12/2026
  | 'dirgeOfDoom'
  | 'energyAbsorption'
  | 'spiralOfHorrors'
  | 'shiftingForm'
  | 'flurryOfClaws'
  // 26/12/2026 : sorts de focalisation du champion et du druide de l'orage.
  | 'layOnHands'
  | 'tempestSurge'
  | 'spiritShields';

/** Lot 10 : les quatre traditions de la magie (Player Core p. 298). */
export type Tradition = 'arcane' | 'divine' | 'occult' | 'primal';

export const TRADITION_LABELS: Readonly<Record<Tradition, string>> = {
  arcane: 'arcanique',
  divine: 'divine',
  occult: 'occulte',
  primal: 'primordiale',
};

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
  | 'summon'
  /** Lot 7, étape 3 : ligne partant du lanceur (longueur `areaFeet`), vers une case choisie. */
  | 'line'
  /** Lot 7, étape 3 : explosion de rayon `areaFeet` centrée sur un coin de case, à portée. */
  | 'burst'
  /** Lot 7, étape 3 : une créature convoquée par le lanceur (Fortification de convocation). */
  | 'mySummon'
  /** Lot 8 : une case à portée et en vue (l'orbe de Lumière ; un allié qui s'y tient la porte). */
  | 'point'
  /** Un mur de `areaFeet` de long, en travers de la visée, passant par la case choisie. */
  | 'wall';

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
  /** Lot 10 : listes de sorts où il figure (vide pour un sort de focalisation). */
  traditions: readonly Tradition[];
  /** 0 = tour de magie (rang 1 de base, intensifié automatiquement). */
  rank: 0 | 1 | 2 | 3 | 4 | 5;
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
    /** Lot 7, étape 3 : saignement persistant ajouté par palier. */
    bleed?: number;
  };
  /** Lot 7 : convocation (trait de la créature convoquée). */
  summon?: 'animal' | 'undead' | 'elemental';
  /** Lot 7 : maintenu (Maintenir, 1 action par tour), jusqu'à `durationRounds`. */
  sustained?: boolean;
  /** Lot 7, étape 3 : taille de la zone en pieds (rayon d'une explosion, longueur d'une ligne). */
  areaFeet?: number;
  /** Lot 7, étape 3 : sort de contact (cible au contact ; 30 ft avec Allonge de sort). */
  touch?: boolean;
  /** Lot 7, étape 3 : ne touche que les créatures vivantes (vide). */
  livingOnly?: boolean;
  /** Lot 7, étape 3 : dégâts persistants de saignement (par palier d'intensification : +bleed). */
  bleed?: number;
  /** Lot 7, étape 3 : sort de focalisation propre à une école (pas d'emplacement). */
  focus?: boolean;
  /** Lot 10 : dégâts secondaires d'un autre type (Coup de tonnerre : 1d4 son). */
  extraDamage?: SpellDamage;
  /** Lot 10 : ne vise que les morts-vivants (Fouet de vitalité). */
  undeadOnly?: boolean;
  /** Lot 10 : sort mental (sans effet sur les créatures sans esprit). */
  mental?: boolean;
  /** Lot 10 : sort visuel (sans effet sur une créature aveuglée). */
  visual?: boolean;
  /** Lot 10 : une seule fois par combat sur une même cible (immunité temporaire). */
  oncePerCombat?: boolean;
  /** Lot 10 : il faut choisir un type d'énergie (Résistance aux énergies). */
  energyChoice?: boolean;
  /** Il faut choisir une forme (Forme changeante) : `energy` de l'intention la porte. */
  formChoice?: boolean;
  /** Ne se lance pas à son tour : proposé quand il se déclenche. */
  reaction?: boolean;
  /** Lot 10, étape 2 : sur soi seulement en dessous de ce rang (Vision dans le noir : 3). */
  othersFromRank?: number;
  /** Lot 11 : effet auditif (Contre-représentation du barde). */
  auditory?: boolean;
  /** Lot 11 : trait terreur (Hymne de courage : +1 aux sauvegardes contre la terreur). */
  fearTrait?: boolean;
  /** Lot 11 : composition du barde (une par tour). */
  composition?: boolean;
  /** Ne vise qu'une créature qui vole (Lien terrestre). */
  flyingOnly?: boolean;
  /** Autre forme du sort avec ce nombre d'actions (Blizzard hurlant : 3 actions, explosion). */
  alt?: { actions: number; targeting: SpellTargeting; range: number; areaFeet: number };
}

export const SPELLS: Readonly<Record<SpellId, SpellDef>> = {
  heal: {
    id: 'heal',
    traditions: ['divine', 'primal'],
    name: 'Guérison',
    rank: 1,
    actions: [1, 2, 3],
    targeting: 'ally',
    range: 30,
    concentrate: false,
    manipulate: true,
    damage: { count: 1, sides: 8, type: 'vitality' },
    summary:
      '1 action : contact, 1d8 PV. 2 actions : 30 ft, 1d8 + 8 PV. 3 actions : émanation de 30 ft, 1d8 PV à toutes les créatures vivantes (ennemis compris). Par rang de plus : +1d8 (et +8 à 2 actions).',
  },
  bless: {
    id: 'bless',
    traditions: ['divine', 'occult'],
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
    traditions: ['arcane', 'occult'],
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
    traditions: ['arcane', 'primal'],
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
    traditions: ['arcane', 'primal'],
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
    traditions: ['arcane', 'occult'],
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
    traditions: ['divine'],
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
    traditions: ['arcane', 'primal'],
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
    traditions: ['arcane', 'primal'],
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
  // Lot 8 : Lumière (Player Core p. 340).
  light: {
    id: 'light',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Lumière',
    rank: 0,
    actions: [2],
    targeting: 'point',
    range: 120,
    concentrate: true,
    manipulate: true,
    summary:
      'Un orbe de lumière vive (20 ft, faible 20 ft au-delà) sur une case à 120 ft ; sur la case d’un allié, il le suit. 4 orbes au plus ; jusqu’aux prochains préparatifs (ici : la fin de la vague).',
  },
  shield: {
    id: 'shield',
    traditions: ['arcane', 'divine', 'occult'],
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
    traditions: ['arcane', 'occult'],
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
    traditions: ['divine', 'primal'],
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
    traditions: [],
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
    traditions: [],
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
    traditions: ['arcane', 'primal'],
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
    traditions: ['arcane', 'divine', 'occult'],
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
    traditions: ['arcane', 'primal'],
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
  // Lot 7, étape 3 (Player Core) : sorts des écoles de bataille, de la frontière et de la forme
  // protéenne, et quelques sorts arcaniques de rang 1 à 3.
  gougingClaw: {
    id: 'gougingClaw',
    traditions: ['arcane', 'primal'],
    name: 'Griffe lacérante',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    attack: true,
    damage: { count: 2, sides: 6, type: 'slashing' },
    bleed: 2,
    summary:
      'Contact : attaque de sort au corps à corps, 2d6 tranchants et 2 saignement persistant (double sur un critique). Player Core p. 333.',
    heighten: { every: 1, dice: 1, bleed: 1 },
  },
  tangleVine: {
    id: 'tangleVine',
    traditions: ['arcane', 'primal'],
    name: 'Liane entravante',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    attack: true,
    summary:
      '30 ft : attaque de sort. Réussite : −10 ft de Vitesse ; critique : immobilisé en plus. 1 round (2 rounds au rang 2). Player Core p. 362.',
  },
  voidWarp: {
    id: 'voidWarp',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Distorsion du vide',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    livingOnly: true,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    basicSave: true,
    damage: { count: 2, sides: 4, type: 'void' },
    summary:
      '30 ft, une créature vivante : 2d4 vide, Vigueur basique ; échec critique : affaibli 1 jusqu’à votre prochain tour. Player Core p. 366.',
    heighten: { every: 1, dice: 1 },
  },
  mysticArmor: {
    id: 'mysticArmor',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Armure mystique',
    rank: 1,
    actions: [2],
    targeting: 'self',
    range: 0,
    concentrate: true,
    manipulate: true,
    summary:
      '+1 d’objet à la CA jusqu’aux prochains préparatifs (ici : jusqu’à la fin de la vague). Ne se cumule pas avec une armure magique. Player Core p. 346.',
  },
  grimTendrils: {
    id: 'grimTendrils',
    traditions: ['arcane', 'occult'],
    name: 'Vrilles sinistres',
    rank: 1,
    actions: [2],
    targeting: 'line',
    range: 30,
    areaFeet: 30,
    livingOnly: true,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    damage: { count: 2, sides: 4, type: 'void' },
    bleed: 1,
    summary:
      'Ligne de 30 ft, créatures vivantes : 2d4 vide et 1 saignement persistant ; Vigueur : réussite = moitié sans saignement, échec critique = double. Player Core p. 334.',
    heighten: { every: 1, dice: 2, bleed: 1 },
  },
  spiderSting: {
    id: 'spiderSting',
    traditions: ['arcane', 'primal'],
    name: 'Piqûre d’araignée',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    damage: { count: 1, sides: 4, type: 'piercing' },
    summary:
      'Contact : 1d4 perforants et venin d’araignée (Vigueur : réussite = 1d4 poison ; échec = stade 1 ; échec critique = stade 2 ; stades : 1d4 poison et affaibli 1 ou 2). Player Core p. 358.',
  },
  fear: {
    id: 'fear',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Terreur',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'will',
    fearTrait: true,
    summary:
      '30 ft : Volonté ; réussite = effrayé 1, échec = effrayé 2, échec critique = effrayé 3. Player Core p. 331.',
  },
  fireball: {
    id: 'fireball',
    traditions: ['arcane', 'primal'],
    name: 'Boule de feu',
    rank: 3,
    actions: [2],
    targeting: 'burst',
    range: 500,
    areaFeet: 20,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 6, sides: 6, type: 'fire' },
    summary: 'Explosion de 20 ft à 500 ft : 6d6 feu, Réflexes basique. Touche aussi les alliés.',
    heighten: { every: 1, dice: 2 },
  },
  slow: {
    id: 'slow',
    traditions: ['arcane', 'occult', 'primal'],
    name: 'Lenteur',
    rank: 3,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    summary:
      '30 ft : Vigueur ; réussite = lent 1 pendant 1 round ; échec = lent 1 pendant 1 minute ; échec critique = lent 2 pendant 1 minute. Player Core p. 357.',
  },
  vampiricFeast: {
    id: 'vampiricFeast',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Festin vampirique',
    rank: 3,
    actions: [2],
    targeting: 'enemy',
    range: 0,
    touch: true,
    livingOnly: true,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    basicSave: true,
    damage: { count: 6, sides: 6, type: 'void' },
    summary:
      'Contact, une créature vivante : 6d6 vide, Vigueur basique ; vous gagnez des PV temporaires égaux à la moitié des dégâts subis (1 minute). Player Core p. 365.',
    heighten: { every: 1, dice: 2 },
  },
  fortifySummoning: {
    id: 'fortifySummoning',
    traditions: [],
    name: 'Fortification de convocation',
    rank: 1,
    actions: [1],
    targeting: 'mySummon',
    range: 30,
    focus: true,
    concentrate: true,
    manipulate: false,
    summary:
      'Sort d’école (frontière), 30 ft : une de vos créatures convoquées gagne +1 de statut à tous ses tests et DD (CA comprise) tant qu’elle reste. Player Core p. 387.',
  },
  scrambleBody: {
    id: 'scrambleBody',
    traditions: [],
    name: 'Corps chamboulé',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    livingOnly: true,
    focus: true,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    summary:
      'Sort d’école (forme protéenne), 30 ft, une créature vivante : Vigueur ; échec = nauséeux 1 ; échec critique = nauséeux 2 et lent 1 tant qu’elle est nauséeuse. Player Core p. 388.',
  },

  // --- Lot 10, étape 1 : nouveaux sorts (Player Core, Remaster) ---
  daze: {
    id: 'daze',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Hébétement',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 60,
    concentrate: true,
    manipulate: true,
    save: 'will',
    basicSave: true,
    mental: true,
    damage: { count: 1, sides: 6, type: 'mental' },
    summary:
      '60 ft : 1d6 mental, Volonté basique ; échec critique : étourdi 1. Sans effet sur une créature sans esprit. Player Core p. 322.',
    heighten: { every: 2, dice: 1 },
  },
  vitalityLash: {
    id: 'vitalityLash',
    traditions: ['divine', 'primal'],
    name: 'Fouet de vitalité',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    basicSave: true,
    undeadOnly: true,
    damage: { count: 2, sides: 6, type: 'vitality' },
    summary:
      '30 ft, un mort-vivant : 2d6 vital, Vigueur basique ; échec critique : affaibli 1 jusqu’au début de votre prochain tour. Player Core p. 366.',
    heighten: { every: 1, dice: 1 },
  },
  ignition: {
    id: 'ignition',
    traditions: ['arcane', 'primal'],
    name: 'Ignition',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    attack: true,
    damage: { count: 2, sides: 4, type: 'fire' },
    summary:
      '30 ft : attaque de sort, 2d4 feu (d6 au corps à corps, cible au contact) ; critique : double et 1d4 feu persistant. Player Core p. 336.',
    heighten: { every: 1, dice: 1, persistent: 1 },
  },
  frostbite: {
    id: 'frostbite',
    traditions: ['arcane', 'primal'],
    name: 'Morsure du froid',
    rank: 0,
    actions: [2],
    targeting: 'enemy',
    range: 60,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    basicSave: true,
    damage: { count: 2, sides: 4, type: 'cold' },
    summary:
      '60 ft : 2d4 froid, Vigueur basique ; échec critique : faiblesse 1 aux dégâts contondants jusqu’au début de votre prochain tour. Player Core p. 332.',
    heighten: { every: 1, dice: 1 },
  },
  guidance: {
    id: 'guidance',
    traditions: ['divine', 'occult', 'primal'],
    name: 'Assistance divine',
    rank: 0,
    actions: [1],
    targeting: 'ally',
    range: 30,
    concentrate: true,
    manipulate: false,
    oncePerCombat: true,
    summary:
      '30 ft : +1 de statut à un jet d’attaque, de Perception, de sauvegarde ou de compétence de la cible avant le début de votre prochain tour. Une fois par combat sur une même cible. Player Core p. 334.',
  },
  command: {
    id: 'command',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Injonction',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'will',
    mental: true,
    auditory: true,
    summary:
      '30 ft : « À terre ! » Volonté ; échec : sa première action du prochain tour est de se jeter à terre ; échec critique : il y passe tout son tour. Pas de réaction d’ici là. Player Core p. 321.',
  },
  enfeeble: {
    id: 'enfeeble',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Affaiblissement',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    summary:
      '30 ft : Vigueur ; réussite : affaibli 1 jusqu’au début de votre prochain tour ; échec : affaibli 2 pendant 1 minute ; échec critique : affaibli 3 pendant 1 minute. Player Core p. 329.',
  },
  dizzyingColors: {
    id: 'dizzyingColors',
    traditions: ['arcane', 'occult'],
    name: 'Couleurs étourdissantes',
    rank: 1,
    actions: [2],
    targeting: 'cone',
    range: 15,
    concentrate: true,
    manipulate: true,
    save: 'will',
    incapacitation: true,
    visual: true,
    summary:
      'Cône de 15 ft, Volonté (incapacité) ; réussite : ébloui 1 round ; échec : étourdi 1, aveuglé 1 round, ébloui 1 minute ; échec critique : étourdi 1 round et aveuglé 1 minute. Player Core p. 326.',
  },
  thunderstrike: {
    id: 'thunderstrike',
    traditions: ['arcane', 'primal'],
    name: 'Coup de tonnerre',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 120,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 1, sides: 12, type: 'electricity' },
    extraDamage: { count: 1, sides: 4, type: 'sonic' },
    summary: '120 ft : 1d12 électricité et 1d4 son, Réflexes basique. Player Core p. 363.',
    heighten: { every: 1, dice: 1 },
  },
  sanctuary: {
    id: 'sanctuary',
    traditions: ['divine', 'occult'],
    name: 'Sanctuaire',
    rank: 1,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      'Contact, 1 minute : qui veut attaquer la cible fait un jet de Volonté ; échec : action perdue, plus d’attaque contre elle ce tour-ci ; échec critique : plus du tout ; réussite critique : le sort prend fin. Il cesse si la cible agit avec hostilité. Player Core p. 355.',
  },
  soothe: {
    id: 'soothe',
    traditions: ['occult'],
    name: 'Apaisement',
    rank: 1,
    actions: [2],
    targeting: 'ally',
    range: 30,
    concentrate: true,
    manipulate: true,
    damage: { count: 1, sides: 10, flat: 4, type: 'vitality' },
    summary:
      '30 ft, une créature consentante : elle récupère 1d10 + 4 PV (+1d10 + 4 par rang au-dessus du 1er). Player Core p. 357.',
    heighten: { every: 1, dice: 1, flat: 4 },
  },
  sureStrike: {
    id: 'sureStrike',
    traditions: ['arcane', 'occult'],
    name: 'Frappe assurée',
    rank: 1,
    actions: [1],
    targeting: 'self',
    range: 0,
    concentrate: true,
    manipulate: false,
    oncePerCombat: true,
    summary:
      'Votre prochain jet d’attaque de ce tour se lance deux fois (le meilleur compte) et ignore les tests nus d’une cible masquée ou cachée. Une fois par combat. Player Core p. 361.',
  },
  runicWeapon: {
    id: 'runicWeapon',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Arme runique',
    rank: 1,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      'Contact, l’arme en main d’une créature consentante, 1 minute : elle devient +1 de frappe (+1 d’objet à l’attaque, un dé de dégâts de plus). Player Core p. 354.',
  },
  blur: {
    id: 'blur',
    traditions: ['arcane', 'occult'],
    name: 'Flou',
    rank: 2,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      'Contact, 1 minute : la cible est masquée (test nu DD 5 pour la viser) ; on sait où elle est : pas de quoi se Cacher. Player Core p. 318.',
  },
  noiseBlast: {
    id: 'noiseBlast',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Explosion sonore',
    rank: 2,
    actions: [2],
    targeting: 'burst',
    range: 30,
    areaFeet: 10,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    damage: { count: 2, sides: 10, type: 'sonic' },
    summary:
      'Explosion de 10 ft à 30 ft : 2d10 son, Vigueur ; échec : assourdi 1 round ; échec critique : double, assourdi 1 minute et étourdi 1. Player Core p. 347.',
    heighten: { every: 1, dice: 1 },
  },
  resistEnergy: {
    id: 'resistEnergy',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Résistance aux énergies',
    rank: 2,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    durationRounds: 100,
    energyChoice: true,
    summary:
      'Contact, 10 minutes : résistance 5 à l’acide, au froid, à l’électricité, au feu ou au son (au choix). Player Core p. 353.',
  },
  haste: {
    id: 'haste',
    traditions: ['arcane', 'occult', 'primal'],
    name: 'Rapidité',
    rank: 3,
    actions: [2],
    targeting: 'ally',
    range: 30,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      '30 ft, 1 minute : accéléré ; l’action en plus ne sert qu’à Frapper ou Marcher. Player Core p. 335.',
  },
  blindness: {
    id: 'blindness',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Cécité',
    rank: 3,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    incapacitation: true,
    oncePerCombat: true,
    summary:
      '30 ft, Vigueur (incapacité) ; réussite : aveuglé jusqu’au début de son prochain tour ; échec : 1 minute ; échec critique : jusqu’à la fin du combat. Player Core p. 318.',
  },
  // --- Ajoutés le 24/12/2026 (effets : combat/spells24.ts, combat/zones.ts) ---
  mist: {
    id: 'mist',
    traditions: ['arcane', 'primal'],
    name: 'Brume',
    rank: 2,
    actions: [3],
    targeting: 'burst',
    range: 120,
    concentrate: true,
    manipulate: true,
    areaFeet: 20,
    durationRounds: 10,
    summary:
      'Explosion de 20 ft à 120 ft, 1 minute : qui est dedans est masqué, et tout l’est pour lui (test nu DD 5). Player Core p. 345.',
  },
  floatingFlame: {
    id: 'floatingFlame',
    traditions: ['arcane', 'primal'],
    name: 'Flamme flottante',
    rank: 2,
    actions: [2],
    targeting: 'point',
    range: 30,
    concentrate: true,
    manipulate: true,
    basicSave: true,
    save: 'reflex',
    damage: { count: 3, sides: 6, type: 'fire' },
    sustained: true,
    durationRounds: 10,
    heighten: { every: 1, dice: 1 },
    summary:
      'Une case à 30 ft : 3d6 feu, Réflexes basique. Maintenir (1 action) : elle avance de 10 ft vers l’ennemi le plus proche et le brûle ; 1 minute. Player Core p. 330.',
  },
  acidGrip: {
    id: 'acidGrip',
    traditions: ['arcane', 'primal'],
    name: 'Poigne acide',
    rank: 2,
    actions: [2],
    targeting: 'enemy',
    range: 120,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    damage: { count: 2, sides: 8, type: 'acid' },
    heighten: { every: 2, dice: 2 },
    summary:
      '120 ft, Réflexes : 2d8 acide, 1d6 acide persistant (−10 ft de Vitesse tant qu’il ronge) et la cible est repoussée de 10 ft ; réussite : moitié et 5 ft ; échec critique : double et 20 ft. Player Core p. 314.',
  },
  web: {
    id: 'web',
    traditions: ['arcane', 'primal'],
    name: 'Toile',
    rank: 2,
    actions: [3],
    targeting: 'burst',
    range: 30,
    concentrate: true,
    manipulate: true,
    areaFeet: 10,
    durationRounds: 10,
    save: 'reflex',
    summary:
      'Explosion de 10 ft à 30 ft, 1 minute, terrain difficile : en y entrant ou en y marchant, Réflexes ou Athlétisme ; échec : −10 ft ; échec critique : collé sur place. Player Core 2 p. 255.',
  },
  wallOfThorns: {
    id: 'wallOfThorns',
    traditions: ['arcane', 'primal'],
    name: 'Mur d’épines',
    rank: 3,
    actions: [3],
    targeting: 'wall',
    range: 60,
    concentrate: true,
    manipulate: true,
    areaFeet: 60,
    durationRounds: 10,
    damage: { count: 3, sides: 4, type: 'piercing' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Mur de 60 ft à 60 ft, 1 minute, en travers de la visée (R pour le tourner) : terrain difficile, 3d4 perforants à qui le traverse. Player Core p. 367.',
  },
  earthbind: {
    id: 'earthbind',
    traditions: ['arcane', 'primal'],
    name: 'Lien terrestre',
    rank: 3,
    actions: [2],
    targeting: 'enemy',
    range: 120,
    concentrate: true,
    manipulate: true,
    save: 'fortitude',
    flyingOnly: true,
    summary:
      'Une créature volante à 120 ft, Vigueur : ramenée au sol (sauf réussite critique) ; échec : sans voler pendant 1 round ; échec critique : 1 minute. Player Core p. 325.',
  },
  paralyze: {
    id: 'paralyze',
    traditions: ['arcane', 'occult'],
    name: 'Paralysie',
    rank: 3,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'will',
    incapacitation: true,
    mental: true,
    summary:
      '30 ft, Volonté (incapacité) ; réussite : étourdi 1 ; échec : paralysé 1 round ; échec critique : 4 rounds, avec un nouveau jet à chaque tour. Player Core p. 348.',
  },
  wallOfFire: {
    id: 'wallOfFire',
    traditions: ['arcane', 'primal'],
    name: 'Mur de feu',
    rank: 4,
    actions: [3],
    targeting: 'wall',
    range: 120,
    concentrate: true,
    manipulate: true,
    areaFeet: 60,
    durationRounds: 10,
    damage: { count: 4, sides: 6, type: 'fire' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Mur de 60 ft à 120 ft, 1 minute, en travers de la visée (R pour le tourner) : 4d6 feu à qui le traverse ou y commence son tour. Les volants passent au-dessus. Player Core p. 366.',
  },
  weaponStorm: {
    id: 'weaponStorm',
    traditions: ['arcane', 'primal'],
    name: 'Tempête d’armes',
    rank: 4,
    actions: [2],
    targeting: 'cone',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 4, sides: 8, type: 'bludgeoning' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Cône de 30 ft : quatre dés de l’arme que vous tenez (dé et type de l’arme), Réflexes basique. Touche aussi les alliés. Player Core p. 369.',
  },
  confusion: {
    id: 'confusion',
    traditions: ['arcane', 'occult'],
    name: 'Confusion',
    rank: 4,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'will',
    mental: true,
    summary:
      '30 ft, Volonté ; réussite : étourdi 1 ; échec : confus 1 minute (nouveau jet à chaque fin de tour) ; échec critique : 1 minute sans nouveau jet. Player Core p. 320.',
  },
  fly: {
    id: 'fly',
    traditions: ['arcane', 'occult', 'primal'],
    name: 'Vol',
    rank: 4,
    actions: [2],
    targeting: 'ally',
    range: 0,
    concentrate: true,
    manipulate: true,
    touch: true,
    durationRounds: 50,
    summary:
      'Contact, 5 minutes : la cible vole à sa Vitesse (20 ft au moins), au-dessus des murs, des ennemis et du relief. Player Core p. 330.',
  },
  translocate: {
    id: 'translocate',
    traditions: ['arcane', 'occult'],
    name: 'Translocation',
    rank: 4,
    actions: [2],
    targeting: 'point',
    range: 120,
    concentrate: true,
    manipulate: true,
    summary:
      'Vous vous téléportez sur une case libre en vue, à 120 ft. Libère d’une prise ou d’une toile. Player Core p. 364.',
  },
  mountainResilience: {
    id: 'mountainResilience',
    traditions: ['arcane', 'primal'],
    name: 'Résilience de la montagne',
    rank: 4,
    actions: [2],
    targeting: 'ally',
    range: 0,
    concentrate: true,
    manipulate: true,
    touch: true,
    durationRounds: 200,
    summary:
      'Contact : résistance 5 aux dégâts physiques (contondants, perforants, tranchants) pour la vague. Player Core p. 346.',
  },
  wallOfStone: {
    id: 'wallOfStone',
    traditions: ['arcane', 'primal'],
    name: 'Mur de pierre',
    rank: 5,
    actions: [3],
    targeting: 'wall',
    range: 120,
    concentrate: true,
    manipulate: true,
    areaFeet: 60,
    summary:
      'Mur de 60 ft à 120 ft, en travers de la visée (R pour le tourner), sur des cases libres : chaque case a 50 PV et une Solidité de 14. Il s’effondre à la fin de la vague. Player Core p. 367.',
  },
  howlingBlizzard: {
    id: 'howlingBlizzard',
    traditions: ['arcane', 'primal'],
    name: 'Blizzard hurlant',
    rank: 5,
    actions: [2, 3],
    targeting: 'cone',
    range: 60,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 10, sides: 6, type: 'cold' },
    heighten: { every: 1, dice: 2 },
    alt: { actions: 3, targeting: 'burst', range: 500, areaFeet: 30 },
    summary:
      '10d6 froid, Réflexes basique : cône de 60 ft (2 actions) ou explosion de 30 ft à 500 ft (3 actions) ; terrain difficile jusqu’à votre prochain tour. Player Core p. 337.',
  },
  toxicCloud: {
    id: 'toxicCloud',
    traditions: ['arcane', 'primal'],
    name: 'Nuage toxique',
    rank: 5,
    actions: [3],
    targeting: 'burst',
    range: 120,
    concentrate: true,
    manipulate: true,
    areaFeet: 20,
    durationRounds: 10,
    save: 'fortitude',
    damage: { count: 6, sides: 8, type: 'poison' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Explosion de 20 ft à 120 ft, 1 minute : tout y est masqué ; qui y commence son tour subit 6d8 poison, Vigueur basique. Le nuage s’éloigne de vous de 10 ft à chaque round. Player Core p. 363.',
  },
  impalingSpike: {
    id: 'impalingSpike',
    traditions: ['arcane', 'primal'],
    name: 'Pointe d’empalement',
    rank: 5,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    damage: { count: 8, sides: 6, type: 'piercing' },
    heighten: { every: 1, dice: 2 },
    summary:
      '30 ft, Réflexes : 8d6 perforants ; échec : empalé, immobilisé (S’échapper) ; échec critique : double, et pris au dépourvu ; réussite : moitié. Player Core p. 338.',
  },
  invokeSpirits: {
    id: 'invokeSpirits',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Invocation d’esprits',
    rank: 5,
    actions: [2],
    targeting: 'burst',
    range: 120,
    concentrate: true,
    manipulate: true,
    areaFeet: 10,
    save: 'will',
    damage: { count: 2, sides: 4, type: 'mental' },
    sustained: true,
    durationRounds: 10,
    heighten: { every: 2, dice: 1 },
    mental: true,
    summary:
      'Explosion de 10 ft à 120 ft : 2d4 mental et 2d4 vide aux vivants, Volonté basique ; échec critique : effrayé 2. Maintenir (1 action) : les esprits avancent de 30 ft vers l’ennemi le plus proche ; 1 minute. Player Core p. 340.',
  },
  lightningBolt: {
    id: 'lightningBolt',
    traditions: ['arcane', 'primal'],
    name: 'Éclair',
    rank: 3,
    actions: [2],
    targeting: 'line',
    range: 0,
    areaFeet: 120,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 4, sides: 12, type: 'electricity' },
    summary:
      'Ligne de 120 ft : 4d12 électricité, Réflexes basique. Touche aussi les alliés. Player Core p. 341.',
    heighten: { every: 1, dice: 1 },
  },
  heroism: {
    id: 'heroism',
    traditions: ['divine', 'occult'],
    name: 'Héroïsme',
    rank: 3,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: true,
    manipulate: true,
    durationRounds: 100,
    summary:
      'Contact, 10 minutes : +1 de statut aux jets d’attaque, de Perception, de sauvegarde et de compétence. Player Core p. 335.',
  },
  // --- Lot 10, étape 2 : vision et contre-magie (Player Core) ---
  invisibility: {
    id: 'invisibility',
    traditions: ['arcane', 'occult'],
    name: 'Invisibilité',
    rank: 2,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    concentrate: false,
    manipulate: true,
    durationRounds: 100,
    summary:
      'Contact, 10 minutes : la cible est invisible : non détectée de tous (Chercher la rend cachée). Le sort cesse après sa première action hostile. Player Core p. 339.',
  },
  seeTheUnseen: {
    id: 'seeTheUnseen',
    traditions: ['arcane', 'divine', 'occult'],
    name: 'Voir l’invisible',
    rank: 2,
    actions: [2],
    targeting: 'self',
    range: 0,
    concentrate: true,
    manipulate: true,
    durationRounds: 100,
    summary:
      '10 minutes : vous voyez les créatures invisibles, qui vous sont masquées (test nu DD 5). Player Core p. 355.',
  },
  darkvision: {
    id: 'darkvision',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Vision dans le noir',
    rank: 2,
    actions: [2],
    targeting: 'ally',
    range: 0,
    touch: true,
    othersFromRank: 3,
    concentrate: true,
    manipulate: true,
    durationRounds: 600,
    summary:
      '1 heure : vous voyez dans les ténèbres (en noir et blanc). Au rang 3 : contact, sur un allié. Player Core p. 322.',
  },
  darkness: {
    id: 'darkness',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Ténèbres',
    rank: 2,
    actions: [3],
    targeting: 'burst',
    range: 120,
    areaFeet: 20,
    concentrate: true,
    manipulate: true,
    durationRounds: 10,
    summary:
      'Explosion de 20 ft à 120 ft, 1 minute : ténèbres que la lumière ne traverse pas ; sans vision dans le noir, on n’y voit rien et on ne voit pas au travers. Player Core p. 322.',
  },
  dispelMagic: {
    id: 'dispelMagic',
    traditions: ['arcane', 'divine', 'occult', 'primal'],
    name: 'Dissipation de la magie',
    rank: 2,
    actions: [2],
    targeting: 'point',
    range: 120,
    concentrate: true,
    manipulate: true,
    summary:
      '120 ft : test de contre-action contre un effet de sort : sur un ennemi, son effet bénéfique ; sur un allié, l’effet hostile ; sur une case, des Ténèbres ou une Graisse ; une créature convoquée disparaît. Player Core p. 325.',
  },
  // --- Lot 11 ---
  courageousAnthem: {
    id: 'courageousAnthem',
    traditions: [],
    name: 'Hymne de courage',
    rank: 0,
    actions: [1],
    targeting: 'emanation',
    range: 60,
    concentrate: true,
    manipulate: false,
    composition: true,
    durationRounds: 1,
    summary:
      'Composition (tour de magie du barde), émanation de 60 ft, 1 round : le barde et ses alliés dans la zone gagnent +1 de statut aux jets d’attaque, aux dégâts et aux sauvegardes contre la terreur. Une composition par tour. Player Core p. 370.',
  },
  dirgeOfDoom: {
    id: 'dirgeOfDoom',
    traditions: [],
    name: 'Chant funeste',
    rank: 0,
    actions: [1],
    targeting: 'emanation',
    range: 30,
    concentrate: true,
    manipulate: false,
    composition: true,
    mental: true,
    fearTrait: true,
    durationRounds: 1,
    summary:
      'Composition (tour de magie du barde, don 6), émanation de 30 ft, 1 round : les ennemis dans la zone sont effrayés 1 et ne peuvent pas descendre en dessous. Une composition par tour : elle remplace l’Hymne de courage. Player Core p. 370.',
  },
  energyAbsorption: {
    id: 'energyAbsorption',
    traditions: [],
    name: 'Absorption d’énergie',
    rank: 4,
    actions: [1],
    targeting: 'self',
    range: 0,
    concentrate: false,
    manipulate: false,
    focus: true,
    reaction: true,
    summary:
      'Réaction, 1 point de focalisation : quand un effet vous inflige de l’acide, du froid, de l’électricité ou du feu, résistance 15 contre lui (+5 par rang après le 4e). Proposée au moment du coup.',
  },
  spiralOfHorrors: {
    id: 'spiralOfHorrors',
    traditions: [],
    name: 'Spirale d’horreurs',
    rank: 4,
    actions: [2],
    targeting: 'emanation',
    range: 30,
    concentrate: true,
    manipulate: true,
    focus: true,
    mental: true,
    fearTrait: true,
    durationRounds: 10,
    summary:
      'Sort de focalisation, émanation de 30 ft, à maintenir (1 action par tour) : les ennemis dans la zone sont effrayés 1 et ne peuvent pas descendre en dessous.',
  },
  shiftingForm: {
    id: 'shiftingForm',
    traditions: [],
    name: 'Forme changeante',
    rank: 4,
    actions: [1],
    targeting: 'self',
    range: 0,
    concentrate: true,
    manipulate: false,
    focus: true,
    formChoice: true,
    durationRounds: 10,
    summary:
      'Sort de focalisation, 1 minute, au choix : +20 ft de Vitesse, deux griffes (1d8 tranchant, agiles, finesse) ou vision dans le noir. Player Core p. 388.',
  },
  flurryOfClaws: {
    id: 'flurryOfClaws',
    traditions: [],
    name: 'Volée de griffes',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    maxTargets: 2,
    concentrate: true,
    manipulate: true,
    attack: true,
    focus: true,
    damage: { count: 1, sides: 8, type: 'slashing' },
    extraDamage: { count: 1, sides: 4, type: 'force' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Sort de lignage draconique (focalisation), 30 ft, deux créatures à 10 ft l’une de l’autre : une attaque de sort contre chacune (comptent pour deux attaques) ; touché : 1d8 tranchant + 1d4 force, double au critique. +1d8 et +1d4 par rang. Player Core 2 p. 263.',
  },
  layOnHands: {
    id: 'layOnHands',
    traditions: [],
    name: 'Imposition des mains',
    rank: 1,
    actions: [1],
    targeting: 'ally',
    range: 0,
    touch: true,
    livingOnly: true,
    focus: true,
    concentrate: false,
    manipulate: true,
    durationRounds: 1,
    heighten: { every: 1, flat: 6 },
    damage: { count: 0, sides: 6, flat: 6, type: 'vitality' },
    summary:
      'Sort de dévotion (focalisation), contact, 1 action : 6 PV, +6 par rang ; un autre que vous gagne aussi +2 de statut à la CA pendant 1 round. Player Core 2 p. 255.',
  },
  spiritShields: {
    id: 'spiritShields',
    traditions: [],
    name: 'Boucliers spirituels',
    rank: 1,
    actions: [1],
    targeting: 'self',
    range: 0,
    focus: true,
    concentrate: true,
    manipulate: false,
    durationRounds: 1,
    summary:
      'Sort de dévotion (focalisation), 1 action : lève aussi son bouclier. Jusqu’à son prochain tour, ses alliés à 15 ft gagnent +1 de statut à la CA, et chaque ennemi qui en frappe un subit 1d4 dégâts d’esprit, même s’il rate (+1d4 tous les 2 rangs). Player Core 2 p. 255.',
  },
  tempestSurge: {
    id: 'tempestSurge',
    traditions: [],
    name: 'Déferlante de tempête',
    rank: 1,
    actions: [2],
    targeting: 'enemy',
    range: 30,
    focus: true,
    concentrate: true,
    manipulate: true,
    save: 'reflex',
    basicSave: true,
    damage: { count: 1, sides: 12, type: 'electricity' },
    heighten: { every: 1, dice: 1 },
    summary:
      'Sort de l’ordre de l’orage (focalisation), 30 ft : 1d12 électricité par rang, Réflexes basique ; échec : maladroit 2 pendant 1 round. Player Core p. 382.',
  },
};

/** Lot 7, étape 3 : saignement persistant du sort au rang donné. */
export function spellBleedAt(spell: SpellDef, rank: number): number {
  if (!spell.bleed) return 0;
  return spell.bleed + (spell.heighten?.bleed ?? 0) * heightenSteps(spell, rank);
}

/**
 * Rang maximal de créature convocable selon le rang du sort (trait summon, Player Core p. 360) :
 * rang 1 : −1 ; 2 : 1 ; 3 : 2 ; 4 : 3 ; 5 : 5 ; puis +2 par rang.
 */
export function summonMaxLevel(rank: number): number {
  if (rank <= 1) return -1;
  if (rank <= 4) return rank - 1;
  return 5 + (rank - 5) * 2;
}

/** Le sort tel qu'on le lance avec ce nombre d'actions. */
export function spellForm(spell: SpellDef, actions: number): SpellDef {
  return spell.alt?.actions === actions
    ? { ...spell, ...spell.alt, actions: spell.actions }
    : spell;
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

/** Résumé d'un sort au rang où il est lancé : ses dés de dégâts sont ceux de ce rang. */
export function spellSummaryAt(spell: SpellDef, rank: number): string {
  const d = spell.damage;
  const up = spellDamageAt(spell, rank);
  if (!d || !up || up.count === d.count) return spell.summary;
  return spell.summary.replace(`${d.count}d${d.sides}`, `${up.count}d${up.sides}`);
}

/** Lot 10 : sorts d'une tradition (sans les sorts de focalisation). */
export function spellsOfTradition(t: Tradition): SpellDef[] {
  return Object.values(SPELLS).filter((x) => x.traditions.includes(t) && !x.focus);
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
  mental: 'mental',
  sonic: 'son',
};
