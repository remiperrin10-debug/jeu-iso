/**
 * Survie, 26/12/2026 : les héros. Chacun a un pouvoir hors règles et le prix qui va avec, une
 * relique de départ qui ne s'échange pas, dix cartes à lui, trois événements (heroEvents.ts) et une
 * question, posée à sa victoire : la réponse ouvre une variante de son pouvoir pour les runs
 * suivantes. Personnages et pouvoirs inventés pour le jeu ; leur classe suit Pathfinder.
 *
 * Ici : les fiches et les textes. Les effets vivent là où ils agissent (combat/heroPowers.ts,
 * core.ts, run.ts, shop.ts), qui lisent `hasKit`, `hasTrait`, `hasVariant` et `countOath`.
 */
import type { PregenSpec } from '../data/pregens.ts';
import type { GameState } from '../state/types.ts';
import type { HeroSpec } from './hero.ts';
import { COUTURIERE, DECOMPTE, ISMERIE } from './heroes2.ts';
import { CENDRE, LOCATAIRE } from './heroes3.ts';
import { TREIZE, TROPIQUEUR } from './heroes4.ts';
import { GARANCE } from './heroes5.ts';
import { coded, plainSpec } from './kitTools.ts';

export type KitId =
  | 'vesper'
  | 'grisk'
  | 'ost'
  | 'couturiere'
  | 'decompte'
  | 'ismerie'
  | 'cendre'
  | 'locataire'
  | 'tropiqueur'
  | 'treize'
  | 'garance';
export type VariantId = 'a' | 'b';

/** Carte propre à un héros. */
export interface TraitDef {
  id: string;
  name: string;
  effect: string;
  rarity: 1 | 2 | 3;
}

export interface VariantDef {
  id: VariantId;
  /** La réponse, telle qu'on la donne. */
  answer: string;
  name: string;
  /** Ce qu'elle change au pouvoir : un mieux, un pire. */
  effect: string;
}

export interface KitDef {
  id: KitId;
  name: string;
  /** « celle qui revient » */
  title: string;
  /** Classe et ascendance, en clair. */
  role: string;
  color: string;
  story: string;
  power: string;
  price: string;
  relic: { name: string; effect: string };
  question: string;
  variants: readonly [VariantDef, VariantDef];
  traits: readonly TraitDef[];
  /** Images provisoires, en attendant les siennes. */
  art: string;
  spec: HeroSpec;
  /** Sa propre fiche (toute classe autre que magicien) ; absente : magicien (hero.ts). */
  fighter?: PregenSpec;
  /** Le Locataire : la fiche de chacune de ses âmes ; `fighter` est celle d'entre deux vagues. */
  souls?: readonly PregenSpec[];
}

/** Serments d'Ost : ce qu'un garde mort lui laisse. `most` : combien de fois au plus. */
export interface OathDef {
  id: string;
  name: string;
  effect: string;
  most: number;
}

export const OATHS: readonly OathDef[] = [
  { id: 'mur', name: 'Serment du mur', effect: '+1 à la CA.', most: 3 },
  { id: 'lame', name: 'Serment de la lame', effect: '+2 aux dégâts de ses Frappes.', most: 4 },
  { id: 'fer', name: 'Serment du fer', effect: '+8 PV au maximum.', most: 99 },
  { id: 'pas', name: 'Serment du pas', effect: '+5 ft de Vitesse.', most: 3 },
  {
    id: 'veille',
    name: 'Serment de la veille',
    effect: '+2 en Perception et +1 à toutes ses sauvegardes.',
    most: 3,
  },
  {
    id: 'rang',
    name: 'Serment du rang',
    effect: 'Vos gardes ont +1 à l’attaque et aux dégâts.',
    most: 3,
  },
];

export const oathById = (id: string): OathDef | undefined => OATHS.find((x) => x.id === id);

/** PV qu'une pièce de construction rend à Ost. */
export const OST_HP_PER_PIECE = 6;
/** Avec la carte « Rivets neufs ». */
export const OST_HP_RIVETS = 10;

const VESPER: KitDef = {
  id: 'vesper',
  name: 'Vesper',
  title: 'celle qui revient',
  role: 'Humaine, magicienne de bataille',
  color: '#8f7bd8',
  story:
    'Elle s’est réveillée sur la table d’un embaumeur, au milieu de son travail. Elle a payé la moitié. D’après le carnet qu’elle avait sur elle, c’était la quatrième fois. L’écriture est la sienne. Les reproches aussi.',
  power: 'À 0 PV, elle se relève aussitôt avec un tiers de ses PV, autant de fois qu’il le faut.',
  price:
    'Chaque retour efface de sa mémoire, jusqu’à la fin de la run, un de ses sorts préparés du plus haut rang. Quand il ne lui reste à oublier que les sorts de son école, elle meurt comme tout le monde.',
  relic: {
    name: 'Carnet sans auteur',
    effect: 'Ses sorts font 1 dégât de plus par sort oublié (5 au plus).',
  },
  question:
    'La dernière page du carnet s’écrit toute seule : « Si je te rends tout, tu recommenceras. Le veux-tu quand même ? »',
  variants: [
    {
      id: 'a',
      answer: 'Oui. Rends-moi tout.',
      name: 'Vesper entière',
      effect: 'Elle retrouve tous ses sorts oubliés à chaque niveau, mais se relève avec 1 PV.',
    },
    {
      id: 'b',
      answer: 'Non. Brûle-le.',
      name: 'La page brûlée',
      effect:
        'Chaque sort oublié brûle les ennemis à 10 ft (1d6 de feu, plus 1d6 par rang), mais il s’en efface deux par retour.',
    },
  ],
  traits: [
    {
      id: 'cendre',
      name: 'Cendre tiède',
      effect: 'Elle se relève avec la moitié de ses PV.',
      rarity: 1,
    },
    {
      id: 'dernier-mot',
      name: 'Dernier mot',
      effect: 'Au tour qui suit un retour, elle a une action de plus.',
      rarity: 1,
    },
    {
      id: 'regard',
      name: 'Ce qu’elle a vu',
      effect: 'Quand elle se relève, les ennemis à 15 ft sont effrayés 2.',
      rarity: 1,
    },
    {
      id: 'place-nette',
      name: 'Place nette',
      effect: '3 PV de plus au maximum par sort oublié (30 au plus).',
      rarity: 1,
    },
    {
      id: 'marge',
      name: 'Écrit dans la marge',
      effect: 'C’est un sort du plus bas rang qui s’efface, et non du plus haut.',
      rarity: 2,
    },
    {
      id: 'autre',
      name: 'Le livre de l’autre',
      effect: 'Elle retrouve tout de suite trois sorts oubliés, les derniers perdus.',
      rarity: 2,
    },
    {
      id: 'sans-visage',
      name: 'Sans visage',
      effect:
        'Après un retour, elle reste masquée jusqu’à la fin de la vague (une attaque sur cinq la manque).',
      rarity: 2,
    },
    {
      id: 'glas',
      name: 'Glas',
      effect: 'Quand elle se relève, gardes et renforts gagnent 8 PV temporaires.',
      rarity: 2,
    },
    {
      id: 'heure',
      name: 'Morte à l’heure',
      effect: 'Le premier retour de chaque vague n’efface rien.',
      rarity: 3,
    },
    {
      id: 'encre-nuit',
      name: 'Encre de nuit',
      effect: 'Le Carnet sans auteur monte jusqu’à 10 dégâts, et compte double.',
      rarity: 3,
    },
  ],
  art: 'ysolde',
  spec: {
    name: 'Vesper',
    color: '#8f7bd8',
    kit: 'vesper',
    ancestry: 'human',
    school: 'battle',
    ancestryFeats: ['general-training'],
    classFeats: ['reach-spell'],
    generalFeats: ['toughness', 'fleet'],
    cantrips: ['electricArc', 'frostbite', 'causticBlast', 'voidWarp', 'daze'],
    curriculumCantrip: 'telekineticProjectile',
    weapon: 'staff',
  },
};

const GRISK: KitDef = {
  id: 'grisk',
  name: 'Grisk',
  title: 'Sans-Ombre',
  role: 'Gobelin, roublard, lanceur de dagues',
  color: '#3f8f63',
  story:
    'Il a joué son ombre aux dés contre un homme en noir, et il a gagné. Elle l’a très mal pris. Depuis, elle se tient où elle veut, elle ne l’imite plus, et quand on lui marche dessus, c’est lui qui crie.',
  power:
    'Son ombre est un second corps, qui voit pour lui : 1 action l’envoie sur une case libre à 30 ft. Il lance ses dagues de sa place ou de la sienne, au mieux, et l’ennemi au contact de l’ombre est pris au dépourvu contre lui.',
  price: 'L’ennemi peut frapper l’ombre : Grisk subit la moitié de chaque coup qu’elle prend.',
  relic: {
    name: 'Fil de couture noir',
    effect: 'Ses dagues lancées reviennent toujours dans sa main.',
  },
  question:
    'Le soir de la victoire, l’ombre parle la première : « Dis-moi. Lequel de nous deux suit l’autre ? »',
  variants: [
    {
      id: 'a',
      answer: 'Toi, tu me suis.',
      name: 'L’ombre tenue',
      effect:
        'Une fois par tour, il déplace son ombre sans dépenser d’action, mais il subit en entier les coups qu’elle prend.',
    },
    {
      id: 'b',
      answer: 'Moi, je te suis.',
      name: 'L’ombre aînée',
      effect:
        'Pour 1 action, il échange sa place avec celle de l’ombre, mais sa Vitesse baisse de 10 ft.',
    },
  ],
  traits: [
    {
      id: 'poche',
      name: 'Poche sans fond',
      effect: 'Ses dagues volent deux fois plus loin (facteur de portée 20 ft).',
      rarity: 1,
    },
    {
      id: 'longue-nuit',
      name: 'Longue nuit',
      effect: 'Il envoie son ombre jusqu’à 60 ft.',
      rarity: 1,
    },
    {
      id: 'rire',
      name: 'Rire dans le noir',
      effect: 'Un ennemi au contact qui touche l’ombre subit 1d6 dégâts mentaux.',
      rarity: 1,
    },
    {
      id: 'tire-laine',
      name: 'Tire-laine',
      effect: 'Chaque ennemi que Grisk abat rapporte 2 po.',
      rarity: 1,
    },
    {
      id: 'ombre-epaisse',
      name: 'Ombre épaisse',
      effect: 'Le premier coup que prend l’ombre à chaque vague ne lui fait rien, ni à lui.',
      rarity: 2,
    },
    {
      id: 'pointe-sale',
      name: 'Pointe sale',
      effect: 'Une dague qui touche un ennemi pris au dépourvu le fait saigner (1d4 persistant).',
      rarity: 2,
    },
    {
      id: 'croc',
      name: 'Coupe-jarret',
      effect: 'Un coup critique avec une dague lancée jette la cible à terre.',
      rarity: 2,
    },
    {
      id: 'devant',
      name: 'Un temps d’avance',
      effect: 'Il a une action de plus au premier round.',
      rarity: 2,
    },
    {
      id: 'deux-mains',
      name: 'Deux mains gauches',
      effect: 'Lancée depuis l’ombre, une dague fait 1d4 de plus.',
      rarity: 3,
    },
    {
      id: 'personne',
      name: 'Il n’y a personne',
      effect:
        'Tant que l’ombre est sortie, il est masqué (une attaque sur cinq le manque). Pas elle.',
      rarity: 3,
    },
  ],
  art: 'magicien-goblin',
  spec: plainSpec('Grisk', '#3f8f63', 'grisk'),
  fighter: {
    id: 'magicien-survie',
    name: 'Grisk',
    summary: 'Gobelin, roublard',
    ancestry: { hp: 6, speed: 25, senses: { darkvision: true } },
    classHp: 8,
    attributes: { str: 1, dex: 4, con: 2, int: 1, wis: 0, cha: 1 },
    ranks: {
      perception: 'expert',
      fortitude: 'trained',
      reflex: 'expert',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
    },
    armorId: 'leather',
    weapons: ['dagger'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'dagger', qty: 2 },
        { itemId: 'leather', qty: 1 },
        { itemId: 'potion-soins-mineure', qty: 1 },
      ],
      held: ['dagger'],
    },
    thiefRacket: true,
    classKey: 'dex',
    critSpecAt5: { offGuardAgile: true },
    abilities: {
      sneakAttackDice: 1,
      nimbleDodge: true,
      goblinScuttle: true,
      catFallFeet: 10,
      thrownReturns: true,
    },
    skillRanks: {
      acrobatics: { attr: 'dex', rank: 'trained' },
      stealth: { attr: 'dex', rank: 'expert' },
      deception: { attr: 'cha', rank: 'trained' },
      crafting: { attr: 'int', rank: 'trained' },
      society: { attr: 'int', rank: 'trained' },
      occultism: { attr: 'int', rank: 'trained' },
    },
    levels: {
      3: { toughness: true, abilities: { toughness: true } },
      5: {
        ranks: { weapons: 'expert' },
        attributes: { str: 2, con: 3, wis: 1 },
        skillRanks: { acrobatics: { attr: 'dex', rank: 'expert' } },
        abilities: { sneakAttackDice: 2 },
        feats: [
          coded('Attaque sournoise 2d6', 'roublard 5'),
          coded('Astuces martiales (Weapon Tricks) : armes expert', 'roublard 5'),
        ],
      },
      7: {
        ranks: { perception: 'master', reflex: 'master' },
        skillRanks: { stealth: { attr: 'dex', rank: 'master' } },
        abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2 },
        speedBonus: 5,
        feats: [
          coded('Évasion (Evasive Reflexes) : Réflexes maître, réussite critique', 'roublard 7'),
          coded('Spécialisation martiale (Weapon Specialization) : +2 dégâts', 'roublard 7'),
          coded('Pied léger (Fleet) : +5 ft de Vitesse', 'don général 7'),
        ],
      },
      9: {
        ranks: { fortitude: 'expert' },
        abilities: { saveUpgrades: ['reflex', 'fortitude'], debilitatingStrike: true },
        feats: [
          coded(
            'Frappe débilitante (Debilitating Strike) : cible au dépourvu touchée, affaiblie 1',
            'roublard 9',
          ),
        ],
      },
      10: { attributes: { str: 3, dex: 5, con: 4, wis: 2 } },
    },
    feats: [
      coded('Attaque sournoise 1d6, racket du voleur', 'roublard'),
      coded('Esquive agile (Nimble Dodge)', 'don de roublard 1'),
      coded('Détalement gobelin (Goblin Scuttle)', 'don de gobelin 1'),
      coded('Robustesse (Toughness)', 'don général 3'),
    ],
  },
};

const OST: KitDef = {
  id: 'ost',
  name: 'Ost',
  title: 'l’Armure vide',
  role: 'Armure animée, champion',
  color: '#8c98a4',
  story:
    'Le capitaine Ost est mort le premier soir du siège. Personne n’a osé le dire à son armure. Elle s’est levée à l’aube, elle a fait l’appel, et depuis, tout le monde répond présent, surtout les morts.',
  power:
    'Chaque garde qui meurt lui laisse un serment : un bonus au choix parmi trois, jusqu’à la fin de la run.',
  price: `Rien ne le soigne : ni potion, ni sort, ni repos, ni infirmerie. On le répare entre deux vagues avec des pièces de construction (${OST_HP_PER_PIECE} PV par pièce).`,
  relic: {
    name: 'Rôle d’appel',
    effect: 'Un garde de plus au départ, et deux de plus au maximum.',
  },
  question:
    'La cour est vide. L’armure fait l’appel quand même, puis s’arrête au dernier nom : « Qui obéit, quand il n’y a plus personne pour commander ? »',
  variants: [
    {
      id: 'a',
      answer: 'Moi.',
      name: 'Le commandant',
      effect:
        'Il commence avec deux serments, mais avec un garde de moins, au départ et au maximum.',
    },
    {
      id: 'b',
      answer: 'Eux.',
      name: 'La garnison debout',
      effect:
        'Le premier garde tué à chaque vague se relève avec tous ses PV, mais celui-là ne laisse pas de serment.',
    },
  ],
  traits: [
    {
      id: 'rivets',
      name: 'Rivets neufs',
      effect: 'Une pièce de construction lui rend 10 PV au lieu de 6.',
      rarity: 1,
    },
    { id: 'plaques', name: 'Plaques doubles', effect: '12 PV de plus au maximum.', rarity: 1 },
    { id: 'marche', name: 'Marche forcée', effect: '10 ft de Vitesse de plus.', rarity: 1 },
    {
      id: 'ferraille',
      name: 'Ferraille',
      effect: 'Chaque ennemi qu’il abat rapporte 1 pièce de construction.',
      rarity: 1,
    },
    {
      id: 'appel',
      name: 'L’appel des morts',
      effect: 'Quand un garde meurt, Ost gagne aussitôt 10 PV temporaires.',
      rarity: 1,
    },
    {
      id: 'ecu',
      name: 'Écu du capitaine',
      effect: 'Son bouclier arrête 3 dégâts de plus à chaque blocage.',
      rarity: 2,
    },
    {
      id: 'grave',
      name: 'Serment gravé',
      effect: 'Un serment de plus, tout de suite, au choix parmi trois.',
      rarity: 2,
    },
    {
      id: 'commandement',
      name: 'Voix sans bouche',
      effect: 'Les gardes à 15 ft de lui ont +1 à l’attaque et à la CA.',
      rarity: 2,
    },
    {
      id: 'heaume',
      name: 'Rien dans le heaume',
      effect: 'Un ennemi qui le blesse au contact est effrayé 1.',
      rarity: 2,
    },
    {
      id: 'vengeance',
      name: 'Ils sont tous là',
      effect: 'Ses Frappes font 1d4 de plus par garde mort pendant la vague (3d4 au plus).',
      rarity: 3,
    },
  ],
  art: 'kael',
  spec: plainSpec('Ost', '#8c98a4', 'ost'),
  fighter: {
    id: 'magicien-survie',
    name: 'Ost',
    summary: 'Armure animée, champion',
    ancestry: { hp: 8, speed: 25 },
    classHp: 10,
    attributes: { str: 4, dex: 0, con: 3, int: 0, wis: 0, cha: 2 },
    ranks: {
      perception: 'trained',
      fortitude: 'expert',
      reflex: 'trained',
      will: 'expert',
      weapons: 'trained',
      armor: 'trained',
      intimidation: 'trained',
      athletics: 'trained',
    },
    armorId: 'fullPlate',
    shieldId: 'steelShield',
    weapons: ['longsword'],
    weaponCategories: ['simple', 'martial'],
    kit: {
      items: [
        { itemId: 'longsword', qty: 1 },
        { itemId: 'steelShield', qty: 1 },
        { itemId: 'fullPlate', qty: 1 },
      ],
      held: ['longsword'],
    },
    classKey: 'str',
    abilities: { shieldBlock: true, retributiveStrike: true },
    skillRanks: {
      religion: { attr: 'wis', rank: 'trained' },
      crafting: { attr: 'int', rank: 'trained' },
      diplomacy: { attr: 'cha', rank: 'trained' },
      society: { attr: 'int', rank: 'trained' },
      acrobatics: { attr: 'dex', rank: 'untrained' },
    },
    levels: {
      3: {
        ranks: { athletics: 'expert' },
        toughness: true,
        abilities: { toughness: true },
      },
      5: {
        ranks: { weapons: 'expert' },
        attributes: { dex: 1, con: 4, wis: 1 },
        feats: [coded('Expertise martiale (Weapon Expertise) : armes expert', 'champion 5')],
      },
      7: {
        ranks: { armor: 'expert', intimidation: 'expert' },
        abilities: { weaponSpecialization: 2 },
        speedBonus: 5,
        feats: [
          coded('Expertise d’armure (Armor Expertise) : CA +2', 'champion 7'),
          coded('Spécialisation martiale (Weapon Specialization) : +2 dégâts', 'champion 7'),
          coded('Pied léger (Fleet) : +5 ft de Vitesse', 'don général 7'),
        ],
      },
      9: {
        ranks: { reflex: 'expert', fortitude: 'master', classDc: 'expert' },
        abilities: { saveUpgrades: ['fortitude'] },
        feats: [
          coded('Corps sacré (Sacred Body) : Vigueur maître, réussite critique', 'champion 9'),
          coded('Expertise en Réflexes (Reflex Expertise)', 'champion 9'),
        ],
      },
      10: { attributes: { str: 5, dex: 2, wis: 2, cha: 3 } },
    },
    feats: [
      coded('Blocage au bouclier (Shield Block)', 'champion 1'),
      coded(
        'Frappe de représailles (Retributive Strike), réaction : un allié blessé à 15 ft subit 2 + niveau de moins, et l’ennemi à portée prend une Frappe',
        'champion 1 (justice)',
      ),
      coded('Robustesse (Toughness)', 'don général 3'),
      coded('Armure vide : immunisé au poison et au saignement', 'héros'),
    ],
  },
};

/** Dans l'ordre où ils s'ouvrent. */
export const KITS: readonly KitDef[] = [
  VESPER,
  GRISK,
  OST,
  COUTURIERE,
  DECOMPTE,
  ISMERIE,
  CENDRE,
  LOCATAIRE,
];
/** Ceux du convoi : ils ne quittent pas Rogue Riders. */
export const ROAD_KITS: readonly KitDef[] = [TROPIQUEUR, GARANCE, TREIZE];
const EVERY_KIT = [...KITS, ...ROAD_KITS];
export const KIT_IDS: readonly KitId[] = KITS.map((k) => k.id);

export const kitById = (id: string | undefined): KitDef | undefined =>
  EVERY_KIT.find((k) => k.id === id);

export const variantDef = (kit: KitDef, id: VariantId | undefined): VariantDef | undefined =>
  kit.variants.find((v) => v.id === id);

/** Fiche de départ d'un héros. */
export function kitSpec(id: KitId, variant?: VariantId): HeroSpec {
  const k = kitById(id);
  if (!k) throw new Error(`Héros inconnu : ${id}`);
  return {
    ...k.spec,
    ancestryFeats: [...k.spec.ancestryFeats],
    classFeats: [...k.spec.classFeats],
    generalFeats: [...k.spec.generalFeats],
    cantrips: [...k.spec.cantrips],
    ...(variant ? { variant } : {}),
  };
}

// --- Lecture d'une run -------------------------------------------------------------------------

/** Le héros de la run, ou undefined pour un magicien personnalisé. */
export const kitOf = (s: GameState): KitDef | undefined => kitById(s.survival?.hero?.kit);

export const hasKit = (s: GameState, id: KitId): boolean => s.survival?.hero?.kit === id;

export const hasVariant = (s: GameState, id: KitId, v: VariantId): boolean =>
  hasKit(s, id) && s.survival?.hero?.variant === v;

/** Carte propre au héros, gagnée pendant la run. */
export const hasTrait = (s: GameState, id: string): boolean =>
  !!s.survival?.hero?.traits?.includes(id);

/** Ost : rien ne le soigne, on le répare (survival/heroRun.ts). */
export const unhealable = (s: GameState, id: string): boolean =>
  id === s.survival?.heroId && hasKit(s, 'ost');

export const countOath = (spec: HeroSpec | undefined, id: string): number =>
  (spec?.oaths ?? []).filter((x) => x === id).length;

/** Le héros lance-t-il des sorts (magicien personnalisé compris) ? */
export const heroCasts = (s: GameState): boolean => {
  const own = kitOf(s)?.fighter;
  return !own || !!own.spellcasting;
};

/** Magicien (personnalisé, ou Vesper) : dons et sorts s'apprennent par les cartes. */
export const heroIsMage = (s: GameState): boolean => !kitOf(s)?.fighter;

export const traitById = (id: string): TraitDef | undefined =>
  EVERY_KIT.flatMap((k) => k.traits).find((t) => t.id === id);

/** Cartes du héros qu'il n'a pas encore, et qui serviraient. */
export function traitsLeft(s: GameState): TraitDef[] {
  const k = kitOf(s);
  return (k?.traits ?? []).filter(
    (t) =>
      !hasTrait(s, t.id) &&
      !(t.id === 'autre' && (s.survival?.hero?.forgotten ?? []).length === 0) &&
      !(t.id === 'amnistie' && !(s.survival?.hero?.laws ?? []).some((l) => !l.good)),
  );
}

// --- Ouverture des héros -----------------------------------------------------------------------

/** Ce que le joueur a déjà fait, toutes runs confondues. */
export interface HeroRecord {
  /** Le boss de la vague 5 est tombé au moins une fois. */
  fifth: boolean;
  wins: number;
}

/** Vague dont le boss ouvre le deuxième héros. */
export const FIRST_UNLOCK_WAVE = 5;

/** Combien de héros sont ouverts : Vesper, puis Grisk (boss de la vague 5), puis un par victoire. */
export function openKits(r: HeroRecord): KitId[] {
  const n = 1 + (r.fifth || r.wins > 0 ? 1 : 0) + r.wins;
  return KIT_IDS.slice(0, n);
}

/** Le magicien personnalisé : la dernière récompense, une victoire après le dernier héros. */
export const customOpen = (r: HeroRecord): boolean => r.wins >= KITS.length - 1;

/** Ce qu'il faut faire pour ouvrir ce héros (ou le magicien personnalisé), en une phrase. */
export function unlockHint(id: KitId | 'custom', r: HeroRecord): string {
  const i = id === 'custom' ? KITS.length : KIT_IDS.indexOf(id);
  if (i <= 1) return `Battez le boss de la vague ${FIRST_UNLOCK_WAVE}.`;
  const left = Math.max(1, i - 1 - r.wins);
  return left === 1 ? 'Encore une victoire.' : `Encore ${left} victoires.`;
}
