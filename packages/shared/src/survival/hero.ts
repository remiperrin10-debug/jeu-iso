/**
 * Lot 7, étape 3 : le magicien du mode survie, créé par le joueur avant la run.
 *
 * Règles : Player Core (Remaster), chapitre 3 (magicien, p. 190-205) et chapitre 2 (ascendances).
 *  - Valeurs de caractéristiques : répartition type d'un magicien (Intelligence +4 au niveau 1),
 *    une par ascendance ; au niveau 5, quatre primes : Dextérité, Constitution, Sagesse et
 *    Intelligence (prime partielle à +4 : sans effet) ; au niveau 10, les mêmes (Intelligence +5).
 *  - PV : ascendance + (6 + Constitution) par niveau ; Robustesse : +1 par niveau.
 *  - Emplacements : niveau 3 : 3 au rang 1, 2 au rang 2 ; niveau 4 : 3 et 3 ; niveau 5 : 3, 3 et
 *    2 au rang 3 ; ensuite un rang de plus à chaque niveau impair ; plus un emplacement du programme
 *    d'école par rang. Niveau 7 : incantation experte ; niveau 9 : Vigueur experte.
 *  - Tours de magie préparés : 5 (7 avec Extension de tours de magie), plus celui du programme.
 *  - Réflexes expert au niveau 5 (Expertise en Réflexes).
 *  - Dons : ascendance aux niveaux 1, 5 et 9 ; magicien aux niveaux pairs ; général aux 3 et 7.
 *
 * Hypothèse : le livre de sorts contient tous les sorts arcaniques codés que le magicien peut
 * lancer (les règles lui en donnent davantage — 5 au niveau 1, puis 2 par niveau — que le jeu n'en
 * code) ; le vrai choix est celui des sorts préparés, repris entre chaque vague.
 */
import type { Attributes, CreatureTemplate, FeatInfo } from '../data/templates.ts';
import { buildPregen } from '../data/pregens.ts';
import { spellById } from '../data/spells.ts';
import type { CardFamily, Rarity } from './cards.ts';
import { countOath, kitById } from './heroes.ts';
import type { KitDef, KitId, VariantId } from './heroes.ts';
import { lawValue } from './laws.ts';
import { pathsHp, withPaths } from './paths.ts';
import type { Law } from './laws.ts';

export type AncestryId = 'elf' | 'human' | 'goblin' | 'orc';
export type SchoolId = 'battle' | 'boundary' | 'protean';

/** Identifiant du profil du magicien créé (dans `GameState.customTemplates`). */
export const HERO_TEMPLATE_ID = 'magicien-survie';
export const HERO_MIN_LEVEL = 3;
export const HERO_MAX_LEVEL = 10;

export interface AncestryDef {
  id: AncestryId;
  name: string;
  hp: number;
  speed: number;
  /** Lot 8 : vision nocturne (elfe), vision dans le noir (gobelin, orque). */
  senses?: { lowLightVision?: boolean; darkvision?: boolean };
  /** Caractéristiques au niveau 1 (ascendance, historique, classe, 4 primes libres). */
  attributes: Attributes;
  /** Dons d'ascendance proposés (niveau 1 ; au niveau 5 : ceux-ci et ceux du niveau 5). */
  feats: string[];
  summary: string;
}

export const ANCESTRIES: Readonly<Record<AncestryId, AncestryDef>> = {
  elf: {
    id: 'elf',
    name: 'Elfe',
    hp: 6,
    speed: 30,
    senses: { lowLightVision: true },
    attributes: { str: 0, dex: 2, con: 1, int: 4, wis: 2, cha: 0 },
    feats: ['nimble-elf', 'otherworldly-magic', 'elf-step'],
    summary: '6 PV d’ascendance, 30 ft. Dextérité et Sagesse, Constitution faible.',
  },
  human: {
    id: 'human',
    name: 'Humain',
    hp: 8,
    speed: 25,
    attributes: { str: 0, dex: 2, con: 2, int: 4, wis: 1, cha: 0 },
    feats: ['natural-ambition', 'general-training'],
    summary: '8 PV d’ascendance, 25 ft. Polyvalent : un don de plus.',
  },
  goblin: {
    id: 'goblin',
    name: 'Gobelin',
    hp: 6,
    speed: 25,
    senses: { darkvision: true },
    attributes: { str: 0, dex: 2, con: 2, int: 4, wis: 0, cha: 1 },
    feats: ['burn-it', 'goblin-weapon-familiarity', 'goblin-scuttle'],
    summary:
      '6 PV d’ascendance, 25 ft, vision dans le noir. Dextérité et Charisme, Sagesse faible.',
  },
  orc: {
    id: 'orc',
    name: 'Orc',
    hp: 10,
    speed: 25,
    senses: { darkvision: true },
    attributes: { str: 1, dex: 1, con: 2, int: 4, wis: 1, cha: 0 },
    feats: ['orc-ferocity', 'orc-weapon-familiarity', 'undying-ferocity'],
    summary: '10 PV d’ascendance, 25 ft, vision dans le noir : la nuit ne le gêne pas.',
  },
};

export interface SchoolDef {
  id: SchoolId;
  name: string;
  /** Tours de magie du programme codés. */
  cantrips: string[];
  /** Sorts du programme codés, par rang. */
  spells: Readonly<Record<number, string[]>>;
  /** Sort d'école (focalisation). */
  focusSpell: string;
  /** Sort d'école avancé (don de magicien 8). */
  advancedSpell: string;
  /** Sorts du programme que le jeu ne code pas (affichés pour mémoire). */
  notCoded: string;
  summary: string;
}

export const SCHOOLS: Readonly<Record<SchoolId, SchoolDef>> = {
  battle: {
    id: 'battle',
    name: 'Magie de bataille',
    cantrips: ['shield', 'telekineticProjectile'],
    spells: {
      1: ['breatheFire', 'forceBarrage', 'mysticArmor'],
      2: ['mist', 'resistEnergy'],
      3: ['earthbind', 'fireball'],
      4: ['wallOfFire', 'weaponStorm'],
      5: ['howlingBlizzard', 'impalingSpike'],
    },
    focusSpell: 'forceBolt',
    advancedSpell: 'energyAbsorption',
    notCoded: 'aucun jusqu’au rang 5',
    summary: 'Dégâts directs et protection : Trait de force, Boule de feu au rang 3.',
  },
  boundary: {
    id: 'boundary',
    name: 'Frontière',
    cantrips: ['voidWarp'],
    spells: {
      1: ['grimTendrils', 'summonUndead'],
      2: ['darkness', 'seeTheUnseen'],
      4: ['translocate'],
      5: ['invokeSpirits'],
    },
    focusSpell: 'fortifySummoning',
    advancedSpell: 'spiralOfHorrors',
    notCoded:
      'Main télékinétique, Sbire fantasmagorique, Lier un mort-vivant, Arme spectrale (rang 3), Clignotement (rang 4), Bannissement (rang 5 : aucun ennemi du jeu ne vient d’un autre plan)',
    summary: 'Vide et morts-vivants : Fortification de convocation renforce vos créatures.',
  },
  protean: {
    id: 'protean',
    name: 'Forme protéenne',
    cantrips: ['gougingClaw', 'tangleVine'],
    spells: {
      1: ['spiderSting'],
      3: ['vampiricFeast'],
      4: ['mountainResilience'],
      5: ['toxicCloud'],
    },
    focusSpell: 'scrambleBody',
    advancedSpell: 'shiftingForm',
    notCoded:
      'Saut, Forme de nuisible (rang 1), Agrandissement, Forme humanoïde (rang 2), Pieds palmés (rang 3), Forme vaporeuse (rang 4), Forme élémentaire (rang 5)',
    summary: 'Corps changeants : griffes, lianes, venin ; Corps chamboulé rend nauséeux.',
  },
};

export type FeatKind = 'ancestry' | 'class' | 'general';

export interface FeatDef {
  id: string;
  name: string;
  kind: FeatKind;
  level: number;
  ancestry?: AncestryId;
  /** Don requis. */
  requires?: string;
  /** Peut être pris plusieurs fois. */
  repeatable?: boolean;
  summary: string;
  source: string;
}

const feat = (f: FeatDef): [string, FeatDef] => [f.id, f];

export const FEATS: Readonly<Record<string, FeatDef>> = Object.fromEntries([
  // Ascendances (Player Core, chapitre 2)
  feat({
    id: 'nimble-elf',
    name: 'Elfe agile (Nimble Elf)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'elf',
    summary: '+5 ft de Vitesse.',
    source: 'Player Core p. 49',
  }),
  feat({
    id: 'otherworldly-magic',
    name: 'Magie d’un autre monde (Otherworldly Magic)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'elf',
    summary: 'Un tour de magie arcanique inné de plus.',
    source: 'Player Core p. 49',
  }),
  feat({
    id: 'natural-ambition',
    name: 'Ambition naturelle (Natural Ambition)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'human',
    summary: 'Un don de magicien de niveau 1 de plus.',
    source: 'Player Core p. 57',
  }),
  feat({
    id: 'general-training',
    name: 'Formation générale (General Training)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'human',
    repeatable: true,
    summary: 'Un don général de niveau 1 de plus.',
    source: 'Player Core p. 57',
  }),
  feat({
    id: 'burn-it',
    name: 'Brûle-le ! (Burn It!)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'goblin',
    summary: 'Sorts de feu : bonus de statut aux dégâts égal à la moitié du rang (minimum 1).',
    source: 'Player Core p. 53',
  }),
  feat({
    id: 'goblin-weapon-familiarity',
    name: 'Familiarité avec les armes gobelines',
    kind: 'ancestry',
    level: 1,
    ancestry: 'goblin',
    summary: 'Maîtrise du coupe-chien (agile, finesse, poignardeur).',
    source: 'Player Core p. 53',
  }),
  feat({
    id: 'orc-ferocity',
    name: 'Férocité orque (Orc Ferocity)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'orc',
    summary:
      'Réaction, une fois par jour (ici : par vague) : réduit à 0 PV, vous restez à 1 PV et blessé augmente de 1.',
    source: 'Player Core p. 61',
  }),
  feat({
    id: 'orc-weapon-familiarity',
    name: 'Familiarité avec les armes orques',
    kind: 'ancestry',
    level: 1,
    ancestry: 'orc',
    summary: 'Maîtrise de la grande hache (1d12, à deux mains, balayage).',
    source: 'Player Core p. 61',
  }),
  feat({
    id: 'undying-ferocity',
    name: 'Férocité éternelle (Undying Ferocity)',
    kind: 'ancestry',
    level: 5,
    ancestry: 'orc',
    requires: 'orc-ferocity',
    summary: 'Avec la Férocité orque, vous gagnez des PV temporaires égaux à votre niveau.',
    source: 'Player Core p. 62',
  }),
  feat({
    id: 'elf-step',
    name: 'Pas elfique (Elf Step)',
    kind: 'ancestry',
    level: 9,
    ancestry: 'elf',
    summary: 'Faire un pas : deux pas de 5 ft pour une seule action.',
    source: 'Player Core p. 48',
  }),
  feat({
    id: 'goblin-scuttle',
    name: 'Pas de côté gobelin (Goblin Scuttle)',
    kind: 'ancestry',
    level: 1,
    ancestry: 'goblin',
    summary:
      'Réaction : un allié termine un déplacement à côté de vous, vous faites un pas (ici : seulement pour prendre un ennemi en tenaille).',
    source: 'Player Core p. 56',
  }),
  // Magicien (Player Core p. 198-200)
  feat({
    id: 'reach-spell',
    name: 'Allonge de sort (Reach Spell)',
    kind: 'class',
    level: 1,
    summary: 'Métamagie, 1 action : +30 ft de portée au prochain sort (contact → 30 ft).',
    source: 'Player Core p. 198',
  }),
  feat({
    id: 'widen-spell',
    name: 'Élargissement de sort (Widen Spell)',
    kind: 'class',
    level: 1,
    summary:
      'Métamagie, 1 action : explosion de 10 ft ou plus +5 ft ; cône ou ligne de 15 ft ou moins +5 ft, plus long +10 ft.',
    source: 'Player Core p. 199',
  }),
  feat({
    id: 'counterspell',
    name: 'Contresort (Counterspell)',
    kind: 'class',
    level: 1,
    summary:
      'Réaction : un ennemi lance un sort que vous avez préparé ; vous dépensez ce sort et tentez de contrer le sien (test de contre-action).',
    source: 'Player Core p. 186',
  }),
  feat({
    id: 'cantrip-expansion',
    name: 'Extension de tours de magie (Cantrip Expansion)',
    kind: 'class',
    level: 2,
    summary: 'Deux tours de magie préparés de plus.',
    source: 'Player Core p. 199',
  }),
  feat({
    id: 'linked-focus',
    name: 'Focalisation liée (Linked Focus)',
    kind: 'class',
    level: 4,
    summary:
      'Quand vous drainez votre objet lié pour un sort du programme, vous regagnez 1 point de focalisation.',
    source: 'Player Core p. 200',
  }),
  feat({
    id: 'energy-ablation',
    name: 'Ablation d’énergie (Energy Ablation)',
    kind: 'class',
    level: 2,
    summary:
      'Métamagie, 1 action : après un sort d’énergie, résistance à cette énergie égale au rang du sort, jusqu’à la fin de votre prochain tour.',
    source: 'Player Core p. 201',
  }),
  feat({
    id: 'bespell-strikes',
    name: 'Frappes ensorcelées (Bespell Strikes)',
    kind: 'class',
    level: 4,
    summary:
      'Après un sort (pas un tour de magie), vos Frappes font +1d6 jusqu’à la fin du tour : force, ou le type du sort.',
    source: 'Player Core',
  }),
  feat({
    id: 'explosive-arrival',
    name: 'Arrivée explosive (Explosive Arrival)',
    kind: 'class',
    level: 6,
    summary:
      'Métamagie, action libre : la créature convoquée arrive dans une explosion : 1d4 de feu par rang à 10 ft, Réflexes basique (alliés compris).',
    source: 'Player Core',
  }),
  feat({
    id: 'advanced-school-spell',
    name: 'Sort d’école avancé (Advanced School Spell)',
    kind: 'class',
    level: 8,
    summary:
      'Un second sort de focalisation et un second point. Magie de bataille : Absorption d’énergie ; frontières : Spirale d’horreurs ; formes changeantes : Forme changeante.',
    source: 'Player Core',
  }),
  feat({
    id: 'bond-conservation',
    name: 'Conservation du lien (Bond Conservation)',
    kind: 'class',
    level: 8,
    summary:
      'Métamagie, 1 action : si le sort vient de l’objet lié, vous pouvez le drainer une fois de plus avant la fin du prochain tour, pour un sort deux rangs plus bas.',
    source: 'Player Core',
  }),
  feat({
    id: 'quickened-casting',
    name: 'Incantation accélérée (Quickened Casting)',
    kind: 'class',
    level: 10,
    summary:
      'Métamagie, action libre, une fois par vague : un tour de magie, ou un sort lancé deux rangs sous votre plus haut emplacement, coûte 1 action de moins.',
    source: 'Player Core p. 105',
  }),
  feat({
    id: 'overwhelming-energy',
    name: 'Énergie écrasante (Overwhelming Energy)',
    kind: 'class',
    level: 10,
    summary:
      'Métamagie, 1 action : le prochain sort ignore les résistances à l’acide, au froid, à l’électricité, au feu et au son, à hauteur de votre niveau.',
    source: 'Player Core p. 133',
  }),
  // Dons généraux (Player Core, chapitre 5)
  feat({
    id: 'toughness',
    name: 'Robustesse (Toughness)',
    kind: 'general',
    level: 1,
    summary: '+1 PV par niveau.',
    source: 'Player Core p. 264',
  }),
  feat({
    id: 'diehard',
    name: 'Increvable (Diehard)',
    kind: 'general',
    level: 1,
    summary: 'Vous mourez à mourant 5 au lieu de 4.',
    source: 'Player Core',
  }),
  feat({
    id: 'fleet',
    name: 'Pied léger (Fleet)',
    kind: 'general',
    level: 1,
    summary: '+5 ft de Vitesse.',
    source: 'Player Core p. 258',
  }),
  feat({
    id: 'incredible-initiative',
    name: 'Initiative incroyable (Incredible Initiative)',
    kind: 'general',
    level: 1,
    summary: '+2 aux jets d’initiative.',
    source: 'Player Core p. 259',
  }),
  feat({
    id: 'canny-acumen-fortitude',
    name: 'Perspicacité (Canny Acumen) : Vigueur',
    kind: 'general',
    level: 1,
    summary: 'Expert en Vigueur.',
    source: 'Player Core p. 255',
  }),
  feat({
    id: 'canny-acumen-reflex',
    name: 'Perspicacité (Canny Acumen) : Réflexes',
    kind: 'general',
    level: 1,
    summary: 'Expert en Réflexes (vous le devenez de toute façon au niveau 5).',
    source: 'Player Core p. 255',
  }),
  feat({
    id: 'canny-acumen-perception',
    name: 'Perspicacité (Canny Acumen) : Perception',
    kind: 'general',
    level: 1,
    summary: 'Expert en Perception (initiative comprise).',
    source: 'Player Core p. 255',
  }),
]);

/** Tours de magie arcaniques codés (le livre les contient tous). */
export const ARCANE_CANTRIPS = [
  'light',
  'electricArc',
  'causticBlast',
  'telekineticProjectile',
  'shield',
  'gougingClaw',
  'tangleVine',
  'voidWarp',
  // Lot 10
  'daze',
  'ignition',
  'frostbite',
] as const;

/** Sorts arcaniques codés de rang 1 et plus (hors sorts d'école). */
export const ARCANE_SPELLS = [
  'forceBarrage',
  'breatheFire',
  'sleep',
  'grease',
  'mysticArmor',
  'grimTendrils',
  'spiderSting',
  'fear',
  'summonAnimal',
  'summonUndead',
  'summonElemental',
  'fireball',
  'slow',
  'vampiricFeast',
  // Lot 10 : nouveaux sorts arcaniques.
  'command',
  'enfeeble',
  'dizzyingColors',
  'thunderstrike',
  'sureStrike',
  'runicWeapon',
  'blur',
  'noiseBlast',
  'resistEnergy',
  'haste',
  'blindness',
  'lightningBolt',
  // Lot 10, étape 2 : vision et contre-magie.
  'invisibility',
  'seeTheUnseen',
  'darkvision',
  'darkness',
  'dispelMagic',
  // 24/12/2026 : rangs 2 à 5.
  'mist',
  'floatingFlame',
  'acidGrip',
  'web',
  'wallOfThorns',
  'earthbind',
  'paralyze',
  'wallOfFire',
  'weaponStorm',
  'confusion',
  'fly',
  'translocate',
  'mountainResilience',
  'wallOfStone',
  'howlingBlizzard',
  'toxicCloud',
  'impalingSpike',
  'invokeSpirits',
] as const;

/** Armes proposées : armes simples, plus celles des familiarités d'ascendance. */
export const HERO_WEAPONS: Readonly<Record<string, { name: string; feat?: string }>> = {
  staff: { name: 'Bâton' },
  dagger: { name: 'Dague' },
  mace: { name: 'Masse d’armes' },
  dogslicer: { name: 'Coupe-chien', feat: 'goblin-weapon-familiarity' },
  greataxe: { name: 'Grande hache', feat: 'orc-weapon-familiarity' },
};

export interface HeroSpec {
  name: string;
  /** Couleur du pion (#rrggbb). */
  color: string;
  ancestry: AncestryId;
  school: SchoolId;
  /** Dons d'ascendance : celui du niveau 1, puis celui du niveau 5. */
  ancestryFeats: string[];
  /** Dons de magicien : niveau 2, niveau 4, et celui d'Ambition naturelle (niveau 1). */
  classFeats: string[];
  /** Dons généraux : niveau 3, et un par Formation générale. */
  generalFeats: string[];
  /** Tours de magie préparés (hors programme). */
  cantrips: string[];
  /** Tour de magie du programme préparé. */
  curriculumCantrip: string;
  /** Magie d'un autre monde (elfe) : tour de magie inné. */
  innateCantrip?: string;
  weapon: string;
  /** Objets permanents gagnés ou achetés pendant la run (runes +1). */
  permanent?: string[];
  // --- Héros prétirés (survival/heroes.ts) ; absents d'un magicien personnalisé ---
  kit?: KitId;
  variant?: VariantId;
  /** Cartes propres au héros, serments d'Ost, sorts oubliés par Vesper. */
  traits?: string[];
  oaths?: string[];
  /** Dons de compétence et d'archétype (survival/paths.ts), dans l'ordre où il les a pris. */
  paths?: string[];
  forgotten?: string[];
  /** Ismérie : lois écrites, et mensonges payés (variante « La muette »). */
  laws?: Law[];
  lies?: number;
  /** Le Locataire : l'âme qui tient le corps. */
  soul?: 0 | 1 | 2;
  /** Cartes de vague : dons et sorts reçus en plus de ceux du niveau. */
  extraFeats?: string[];
  extraSpells?: string[];
}

/** Choix d'une montée de niveau (niveau 4 : don de magicien ; niveau 5 : don d'ascendance). */
export interface LevelUpChoices {
  classFeat?: string;
  ancestryFeat?: string;
  /** Tours de magie (s'il en faut davantage : Extension de tours de magie). */
  cantrips?: string[];
  /** Tour de magie inné (Magie d'un autre monde prise au niveau 5). */
  innateCantrip?: string;
  /** Don général de plus (Formation générale prise au niveau 5). */
  generalFeat?: string;
  /** Héros à sa propre fiche (tous sauf Vesper) : la carte de héros choisie parmi celles tirées. */
  trait?: string;
  /** Capitaines à dons : un de compétence, un d'archétype (survival/paths.ts). */
  skillFeat?: string;
  pathFeat?: string;
  /** Sorts préparés dans les nouveaux emplacements (ordre de slotLayout). */
  prepared: string[];
}

/** Récompense proposée après une vague (on en garde une sur trois). */
export interface Reward {
  kind: 'consumable' | 'reinforcement' | 'permanent' | 'relic';
  /** Objet du catalogue, « garde » ou « chausse-trappes ». */
  id: string;
  qty: number;
  label: string;
  description: string;
  /** Le reste du lot, l'or qui le complète (cuivre), et sa valeur en boutique (cuivre). */
  more?: { id: string; qty: number }[];
  gold?: number;
  worth?: number;
  /** Carte de vague : sa famille et sa rareté (survival/cards.ts). */
  family?: CardFamily;
  rarity?: Rarity;
  /** Contrat : ce qu'il paie s'il est tenu. */
  prize?: Reward;
}

export function slotsAtLevel(level: number): number[] {
  // Deux emplacements au rang nouveau (niveau impair), trois ensuite.
  const top = maxSpellRank(level);
  return Array.from({ length: top }, (_, i) => (i + 1 === top && level % 2 === 1 ? 2 : 3));
}

export function maxSpellRank(level: number): number {
  return Math.ceil(level / 2);
}

/** Nombre de dons attendus par catégorie, à ce niveau, avec ces dons d'ascendance. */
export function featCounts(
  level: number,
  ancestryFeats: readonly string[],
): Record<FeatKind, number> {
  const na = ancestryFeats.filter((f) => f === 'natural-ambition').length;
  const gt = ancestryFeats.filter((f) => f === 'general-training').length;
  return {
    // Ascendance : 1, 5, 9 ; magicien : chaque niveau pair ; général : 3, 7.
    ancestry: 1 + Math.floor((level - 1) / 4),
    class: Math.floor(level / 2) + na,
    general: Math.floor((level + 1) / 4) + gt,
  };
}

/** Sorts du programme (rang 1 et plus) codés, jusqu'au rang donné. */
export function curriculumSpells(school: SchoolId, maxRank: number): string[] {
  const out: string[] = [];
  for (const [rank, ids] of Object.entries(SCHOOLS[school].spells)) {
    if (Number(rank) <= maxRank) out.push(...ids);
  }
  return out;
}

/** Livre de sorts : sorts arcaniques codés lançables à ce niveau, programme compris. */
export function spellbook(school: SchoolId, level: number): string[] {
  const max = maxSpellRank(level);
  const ids = ARCANE_SPELLS.filter((id) => spellById(id).rank <= max) as string[];
  for (const id of curriculumSpells(school, max)) if (!ids.includes(id)) ids.push(id);
  return ids;
}

/** Nombre de tours de magie préparés hors programme (et hors tour inné). */
export function cantripCount(spec: Pick<HeroSpec, 'classFeats' | 'ancestryFeats'>): number {
  const wanted = 5 + (spec.classFeats.includes('cantrip-expansion') ? 2 : 0);
  // Pas plus de tours de magie qu'il n'en reste à choisir (programme et tour inné compris).
  const innate = spec.ancestryFeats.includes('otherworldly-magic') ? 1 : 0;
  const available = ARCANE_CANTRIPS.length - 1 - innate;
  return Math.min(wanted, available);
}

function attributesAt(a: AncestryDef, level: number): Attributes {
  const at = { ...a.attributes };
  if (level >= 5) {
    // Quatre primes : Dextérité, Constitution, Sagesse, Intelligence (partielle à +4).
    for (const k of ['dex', 'con', 'wis', 'int'] as const) if (at[k] < 4) at[k] += 1;
  }
  if (level >= 10) {
    // Quatre primes encore : l'Intelligence passe à +5 (seconde prime partielle).
    for (const k of ['dex', 'con', 'wis'] as const) if (at[k] < 4) at[k] += 1;
    at.int = 5;
  }
  return at;
}

const featNames = (ids: readonly string[]): FeatInfo[] =>
  ids.map((id) => {
    const f = FEATS[id];
    return {
      name: f ? `${f.name} : ${f.summary}` : id,
      source: f
        ? `don ${f.kind === 'ancestry' ? 'd’ascendance' : f.kind === 'class' ? 'de magicien' : 'général'} ${f.level} (${f.source})`
        : 'don',
      coded: true,
    };
  });

/** Ce que les cartes, les serments et la variante d'un héros changent à son profil. */
function marked(spec: HeroSpec, kit: KitDef, t: CreatureTemplate): CreatureTemplate {
  const has = (id: string): boolean => !!spec.traits?.includes(id);
  const oath = (id: string): number => countOath(spec, id);
  const lost = (spec.forgotten ?? []).length;
  const save = oath('veille') + lawValue(spec, 'volonte');
  const verb = lawValue(spec, 'verbe');
  return {
    ...t,
    summary: `${kit.title.charAt(0).toUpperCase()}${kit.title.slice(1)} (${kit.role})`,
    hpMax:
      t.hpMax +
      8 * oath('fer') +
      lawValue(spec, 'chair') -
      6 * (spec.lies ?? 0) +
      pathsHp(spec.paths) +
      (has('plaques') ? 12 : 0) +
      (has('cotes') ? 10 : 0) +
      (has('modestie') || has('collier') || has('sangle') ? 10 : 0) +
      (has('place-nette') ? Math.min(30, 3 * lost) : 0),
    ac:
      t.ac +
      (has('mitoyen') || has('cuir-partage') || has('plastron') ? 1 : 0) +
      oath('mur') +
      lawValue(spec, 'peau'),
    speedFeet:
      t.speedFeet +
      5 * oath('pas') +
      lawValue(spec, 'jambes') +
      (has('marche') ? 10 : 0) +
      (has('fievre-coeur') || has('meme-pied') ? 10 : 0) +
      (has('lucarne') && spec.soul === 2 ? 15 : 0) -
      (kit.id === 'grisk' && spec.variant === 'b' ? 10 : 0),
    perception: t.perception + 2 * oath('veille'),
    fortitude: t.fortitude + save,
    // Rempart (Bulwark, harnois) : +3 au lieu de la Dextérité contre des dégâts. Hypothèse : toujours.
    reflex: t.reflex + save + (kit.id === 'ost' ? Math.max(0, 3 - (t.attributes?.dex ?? 0)) : 0),
    will: t.will + save,
    abilities: {
      ...t.abilities,
      ...(has('poche') ? { thrownReach: 20 } : {}),
      ...(kit.id === 'cendre' ? { lure: 2 } : {}),
    },
    ...(verb && t.spellcasting
      ? {
          spellcasting: {
            ...t.spellcasting,
            attack: t.spellcasting.attack + verb,
            dc: t.spellcasting.dc + verb,
          },
        }
      : {}),
    ...(kit.id === 'ost' ? { immunities: ['poison', 'bleed'] } : {}),
  };
}

/** Profil du héros (niveau 3 à 10) d'après les choix du joueur. */
export function buildHeroTemplate(spec: HeroSpec, level: number): CreatureTemplate {
  const kit = kitById(spec.kit);
  const own = kit?.souls?.[spec.soul ?? 1] ?? kit?.fighter;
  if (kit && own)
    return {
      ...marked(
        spec,
        kit,
        buildPregen({ ...withPaths(own, spec.paths), id: HERO_TEMPLATE_ID }, level),
      ),
      survivalOnly: true,
    };
  const t = buildMage(spec, level);
  return kit ? marked(spec, kit, t) : t;
}

function buildMage(spec: HeroSpec, level: number): CreatureTemplate {
  const anc = ANCESTRIES[spec.ancestry];
  const school = SCHOOLS[spec.school];
  const feats = [
    ...spec.ancestryFeats,
    ...spec.classFeats,
    ...spec.generalFeats,
    ...(spec.extraFeats ?? []),
  ];
  const has = (id: string): boolean => feats.includes(id);
  const attributes = attributesAt(anc, level);
  const weaponFamiliar = !!HERO_WEAPONS[spec.weapon]?.feat;
  const maxRank = maxSpellRank(level);
  const curriculum = curriculumSpells(spec.school, maxRank);
  const forgotten = spec.forgotten ?? [];
  // Cartes « sort hors liste » : tours de magie, sorts à préparer, sorts de focalisation.
  const foreign = (spec.extraSpells ?? []).filter((id) => spellById(id).rank <= maxRank);
  const FOCUS = Object.values(SCHOOLS).map((x) => x.focusSpell);
  const extraFocus = foreign.filter((id) => FOCUS.includes(id));
  const repertoire = [
    ...spellbook(spec.school, level).filter((id) => !forgotten.includes(id)),
    ...foreign.filter(
      (id) => spellById(id).rank > 0 && !extraFocus.includes(id) && !forgotten.includes(id),
    ),
  ];
  const cantrips = [
    spec.curriculumCantrip,
    ...spec.cantrips,
    ...foreign.filter((id) => spellById(id).rank === 0),
  ];
  if (spec.innateCantrip) cantrips.push(spec.innateCantrip);
  const prepared = defaultPrepared(repertoire, curriculum, slotsAtLevel(level));
  const t = buildPregen(
    {
      id: HERO_TEMPLATE_ID,
      name: spec.name,
      summary: `${anc.name}, magicien niveau ${level} (${school.name})`,
      ancestry: { hp: anc.hp, speed: anc.speed, ...(anc.senses ? { senses: anc.senses } : {}) },
      speedBonus: (has('nimble-elf') ? 5 : 0) + (has('fleet') ? 5 : 0),
      classHp: 6,
      toughness: has('toughness'),
      attributes,
      ranks: {
        perception: has('canny-acumen-perception') ? 'expert' : 'trained',
        // Niveau 9 : Robustesse magique (Magical Fortitude) ; niveau 7 : incantation experte.
        fortitude: level >= 9 || has('canny-acumen-fortitude') ? 'expert' : 'trained',
        spells: level >= 7 ? 'expert' : 'trained',
        reflex: level >= 5 || has('canny-acumen-reflex') ? 'expert' : 'trained',
        will: 'expert',
        weapons: 'trained',
        armor: 'trained',
        intimidation: 'untrained',
      },
      armorId: 'clothing',
      weapons: [spec.weapon],
      // Familiarité : les armes de guerre de l'ascendance comptent comme simples.
      weaponCategories: weaponFamiliar ? ['simple', 'martial'] : ['simple'],
      kit: {
        items: [
          { itemId: spec.weapon, qty: 1 },
          { itemId: 'clothing', qty: 1 },
          { itemId: 'potion-soins-mineure', qty: 1 },
          // Lot 8 : la nuit au fortin : une lanterne (tenue, sauf avec une arme à deux mains).
          { itemId: 'lanterne', qty: 1 },
        ],
        held: spec.weapon === 'greataxe' ? [spec.weapon] : [spec.weapon, 'lanterne'],
      },
      abilities: {
        ...(has('toughness') ? { toughness: true } : {}),
        ...(has('reach-spell') ? { reachSpell: true } : {}),
        ...(has('widen-spell') ? { widenSpell: true } : {}),
        ...(has('counterspell') ? { counterspell: true } : {}),
        ...(has('linked-focus') ? { linkedFocus: true } : {}),
        ...(has('burn-it') ? { burnIt: true } : {}),
        ...(has('orc-ferocity') ? { orcFerocity: true } : {}),
        ...(has('undying-ferocity') ? { undyingFerocity: true } : {}),
        ...(has('incredible-initiative') ? { incredibleInitiative: true } : {}),
        ...(has('elf-step') ? { elfStep: true } : {}),
        ...(has('goblin-scuttle') ? { goblinScuttle: true } : {}),
        ...(has('energy-ablation') ? { energyAblation: true } : {}),
        ...(has('quickened-casting') ? { quickenedCasting: true } : {}),
        ...(has('bespell-strikes') ? { bespellStrikes: true } : {}),
        ...(has('explosive-arrival') ? { explosiveArrival: true } : {}),
        ...(has('bond-conservation') ? { bondConservation: true } : {}),
        ...(has('diehard') ? { diehard: true } : {}),
        ...(has('overwhelming-energy') ? { overwhelmingEnergy: true } : {}),
      },
      // Savoirs : Arcanes (sa classe), expert dès le niveau 3 (hausse de compétence) ; les cinq
      // autres pris parmi ses 2 + Intelligence compétences au choix (hypothèse).
      skills: {
        acrobatics: attributes.dex + 2 + level,
        arcana: attributes.int + (level >= 7 ? 6 : 4) + level,
        crafting: attributes.int + 2 + level,
        nature: attributes.wis + 2 + level,
        occultism: attributes.int + 2 + level,
        religion: attributes.wis + 2 + level,
        society: attributes.int + 2 + level,
      },
      spellcasting: {
        key: 'int',
        tradition: 'arcane',
        cantrips,
        repertoire,
        slotsByRank: slotsAtLevel(level),
        curriculum: { spells: curriculum },
        focus: has('advanced-school-spell')
          ? { points: 2, spells: [school.focusSpell, school.advancedSpell, ...extraFocus] }
          : { points: extraFocus.length ? 2 : 1, spells: [school.focusSpell, ...extraFocus] },
        bondedItem: true,
        defaultPrepared: prepared,
      },
      feats: [
        {
          name: `École : ${school.name}, sort d’école ${spellById(school.focusSpell).name}`,
          source: 'magicien',
          coded: true,
        },
        { name: 'Lien arcanique (Drainer l’objet lié)', source: 'magicien', coded: true },
        ...featNames(feats),
      ],
    },
    level,
  );
  // Runes +1 (objets permanents de la run).
  const runes = spec.permanent ?? [];
  const armorRune = runes.includes('habits-explorateur-1') ? 1 : 0;
  const weaponRune = runes.includes('rune-arme-1') ? 1 : 0;
  return {
    ...t,
    ac: t.ac + armorRune,
    ...(armorRune ? { acItemBonus: armorRune } : {}),
    attacks: weaponRune
      ? t.attacks.map((a) =>
          a.weaponId === spec.weapon ? { ...a, bonus: a.bonus + 1, potency: 1 } : a,
        )
      : t.attacks,
    survivalOnly: true,
  };
}

/** Préparation par défaut : des sorts différents rang par rang, puis le programme. */
export function defaultPrepared(
  repertoire: readonly string[],
  curriculum: readonly string[],
  slotsByRank: readonly number[],
): string[] {
  const out: string[] = [];
  slotsByRank.forEach((n, i) => {
    const rank = i + 1;
    const fit = (ids: readonly string[]): string[] => {
      const exact = ids.filter((id) => spellById(id).rank === rank);
      const lower = ids.filter((id) => spellById(id).rank < rank && spellById(id).rank >= 1);
      return [...exact, ...lower];
    };
    const pool = fit(repertoire);
    for (let k = 0; k < n; k++) out.push(pool[k % Math.max(1, pool.length)] ?? '');
    const cur = fit(curriculum);
    // Programme : un sort de dégâts de ce rang, sinon un sort de dégâts intensifié.
    const hits = (id: string): boolean => !!spellById(id).damage;
    if (n > 0) out.push(cur.find(hits) ?? cur[0] ?? pool[0] ?? '');
  });
  return out;
}

/** Magicien proposé par défaut à l'écran de création. */
export function defaultHeroSpec(): HeroSpec {
  return {
    name: 'Fenn',
    color: '#7b5cd6',
    ancestry: 'elf',
    school: 'battle',
    ancestryFeats: ['nimble-elf'],
    classFeats: ['reach-spell'],
    generalFeats: ['toughness'],
    cantrips: ['electricArc', 'causticBlast', 'shield', 'tangleVine', 'voidWarp'],
    curriculumCantrip: 'telekineticProjectile',
    weapon: 'staff',
  };
}

/** Dons proposés à ce niveau (choix d'ascendance ou de classe), pour l'interface. */
export function featChoices(kind: FeatKind, level: number, ancestry: AncestryId): FeatDef[] {
  return Object.values(FEATS).filter(
    (f) =>
      f.kind === kind &&
      f.level <= level &&
      (kind !== 'ancestry' || f.ancestry === ancestry) &&
      !(f.id === 'canny-acumen-reflex' && level >= 5),
  );
}

/** Problème de la création (ou de la montée de niveau), ou null si tout est valide. */
export function heroSpecProblem(spec: HeroSpec, level: number): string | null {
  if (spec.kit !== undefined) {
    const kit = kitById(spec.kit);
    if (!kit) return 'Héros inconnu.';
    if (kit.fighter) return null;
  }
  if (typeof spec.name !== 'string' || spec.name.trim().length === 0)
    return 'Donnez un nom au magicien.';
  if (spec.name.length > 24) return 'Nom trop long (24 caractères au plus).';
  if (!/^#[0-9a-fA-F]{6}$/.test(spec.color)) return 'Couleur invalide.';
  const anc = ANCESTRIES[spec.ancestry];
  if (!anc) return 'Ascendance inconnue.';
  const school = SCHOOLS[spec.school];
  if (!school) return 'École inconnue.';
  const counts = featCounts(level, spec.ancestryFeats);
  const check = (ids: readonly string[], kind: FeatKind, label: string): string | null => {
    if (!Array.isArray(ids)) return `Dons ${label} invalides.`;
    if (ids.length !== counts[kind])
      return `Il faut ${counts[kind]} don(s) ${label} au niveau ${level}.`;
    const seen = new Set<string>();
    for (const id of ids) {
      const f = FEATS[id];
      if (!f || f.kind !== kind) return `Don inconnu : ${id}.`;
      if (f.level > level) return `${f.name} demande le niveau ${f.level}.`;
      if (kind === 'ancestry' && f.ancestry !== spec.ancestry)
        return `${f.name} n’est pas un don de cette ascendance.`;
      if (f.requires && !ids.includes(f.requires))
        return `${f.name} demande ${FEATS[f.requires]?.name ?? f.requires}.`;
      if (seen.has(id) && !f.repeatable) return `${f.name} ne se prend qu’une fois.`;
      seen.add(id);
    }
    return null;
  };
  const p =
    check(spec.ancestryFeats, 'ancestry', 'd’ascendance') ??
    check(spec.classFeats, 'class', 'de magicien') ??
    check(spec.generalFeats, 'general', 'généraux');
  if (p) return p;
  // Ambition naturelle : autant de dons de magicien de niveau 1 que de dons qu'elle donne.
  const na = spec.ancestryFeats.filter((f) => f === 'natural-ambition').length;
  if (spec.classFeats.filter((id) => FEATS[id]?.level === 1).length < na)
    return 'Ambition naturelle : choisissez un don de magicien de niveau 1.';
  if (!school.cantrips.includes(spec.curriculumCantrip))
    return 'Choisissez le tour de magie du programme de votre école.';
  if (!Array.isArray(spec.cantrips) || spec.cantrips.length !== cantripCount(spec))
    return `Préparez ${cantripCount(spec)} tours de magie.`;
  const all = [spec.curriculumCantrip, ...spec.cantrips];
  if (spec.innateCantrip) all.push(spec.innateCantrip);
  if (new Set(all).size !== all.length) return 'Un tour de magie est en double.';
  if (!all.every((id) => (ARCANE_CANTRIPS as readonly string[]).includes(id)))
    return 'Tour de magie inconnu.';
  const otherworldly = spec.ancestryFeats.includes('otherworldly-magic');
  if (otherworldly && !spec.innateCantrip)
    return 'Magie d’un autre monde : choisissez un tour de magie inné.';
  if (!otherworldly && spec.innateCantrip) return 'Tour de magie inné sans le don.';
  const w = HERO_WEAPONS[spec.weapon];
  if (!w) return 'Arme inconnue.';
  if (w.feat && !spec.ancestryFeats.includes(w.feat))
    return `${w.name} demande ${FEATS[w.feat]?.name ?? w.feat}.`;
  return null;
}
