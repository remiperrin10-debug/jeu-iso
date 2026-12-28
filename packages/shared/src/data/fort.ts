/**
 * Lot 7, étape 2 : le fortin du mode survie — ses ouvrages (palissade, porte, barricades, cœur)
 * et ses gardes.
 *
 * Ouvrages : des « créatures » du camp du groupe qui n'agissent jamais (pas d'initiative), bloquent
 * le passage de tout le monde et ne sont pas visées par les sorts (qui visent des créatures).
 * Solidité et PV (GM Core p. 252, table des matériaux) :
 *  - palissade : structure en bois (« mur en bois ») : Solidité 10, 40 PV ;
 *  - porte : bois (« porte simple ») : Solidité 5, 20 PV ;
 *  - barricade : bois mince (planches, meubles) : Solidité 3, 12 PV ;
 *  - herse : structure en bois : Solidité 10, 40 PV ; chaudron : fer : Solidité 9, 36 PV ;
 *  - cœur du fortin : sans équivalent dans les règles (choix de jeu) : Solidité 5, 80 PV (lot 8).
 * Les règles ne donnent pas de CA aux objets (le MJ décide) : CA 10 pour tous (hypothèse).
 * Immunités des objets (Player Core p. 269) : saignement, effets de mort, maladie, soins, effets
 * mentaux, attaques non létales, poison, esprit, vital, vide.
 */
import type { CreatureTemplate, StructureKind } from './templates.ts';

const OBJECT_IMMUNITIES = [
  'bleed',
  'death',
  'disease',
  'healing',
  'mental',
  'nonlethal',
  'poison',
  'spirit',
  'vitality',
  'void',
  'sleep',
];

/** Lot 8 : hauteur des ouvrages (niveaux de 5 ft) : palissade et porte cachent la vue, pas la barricade. */
const STRUCTURE_HEIGHT: Readonly<Record<StructureKind, number>> = {
  palisade: 3,
  gate: 3,
  barricade: 1,
  heart: 1,
  // Lot 12 : la porte du donjon, dans un mur de 20 ft.
  door: 4,
  brazier: 1,
  // Pont coupé : un trou, il ne cache rien.
  gap: 0,
  ballista: 1,
  flamer: 1,
  cauldron: 1,
  barrel: 1,
  standard: 1,
  shelf: 1,
  mangonel: 1,
  stoneWall: 3,
  lever: 1,
  seal: 3,
};

export function structureTemplate(
  id: string,
  kind: StructureKind,
  name: string,
  hardness: number,
  hpMax: number,
  summary: string,
): CreatureTemplate {
  return {
    id,
    name,
    level: 0,
    side: 'party',
    summary,
    attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    hpMax,
    ac: 10,
    speedFeet: 0,
    perception: 0,
    fortitude: 0,
    reflex: 0,
    will: 0,
    intimidation: 0,
    attacks: [],
    abilities: {},
    traits: ['object'],
    immunities: OBJECT_IMMUNITIES,
    hardness,
    structure: kind,
    structureHeight: STRUCTURE_HEIGHT[kind],
    survivalOnly: true,
  };
}

/** Garde (NPC Core p. 110, créature 1), et ses trois métiers (survival/drill.ts). */
function specialist(
  id: string,
  name: string,
  summary: string,
  x: Partial<CreatureTemplate>,
): CreatureTemplate {
  return {
    id,
    name,
    level: 1,
    side: 'party',
    summary: `${name}, ${summary}`,
    attributes: { str: 3, dex: 2, con: 2, int: 0, wis: 2, cha: -1 },
    hpMax: 20,
    ac: 16,
    speedFeet: 25,
    perception: 7,
    fortitude: 7,
    reflex: 5,
    will: 5,
    intimidation: 5,
    athletics: 7,
    attacks: [],
    abilities: { reactiveStrike: true },
    traits: ['humanoid', 'human'],
    npcAlly: true,
    survivalOnly: true,
    ...x,
  };
}

function guard(
  level: number,
  name: string,
  n: { hp: number; ac: number; attack: number; damage: number; save: number },
): CreatureTemplate {
  return {
    id: `garde-fortin-${level}`,
    name,
    level,
    side: 'party',
    summary: `${name}, créature ${level}, mené par l’ordinateur`,
    attributes: { str: 4, dex: 3, con: 3, int: 0, wis: 2, cha: 0 },
    hpMax: n.hp,
    ac: n.ac,
    speedFeet: 25,
    perception: n.save,
    fortitude: n.save + 1,
    reflex: n.save,
    will: n.save - 1,
    intimidation: n.save - 2,
    athletics: n.save + 1,
    attacks: [
      { weaponId: 'sap', bonus: n.attack + 1, damageBonus: n.damage, striking: 1 },
      { weaponId: 'crossbow', bonus: n.attack, damageBonus: n.damage - 2, striking: 1 },
    ],
    abilities: { reactiveStrike: true },
    traits: ['humanoid', 'human'],
    npcAlly: true,
    survivalOnly: true,
  };
}

export const FORT_TEMPLATES: readonly CreatureTemplate[] = [
  structureTemplate(
    'palissade',
    'palisade',
    'Palissade',
    10,
    40,
    'Pieux de bois (structure en bois : Solidité 10, 40 PV)',
  ),
  structureTemplate(
    'mur-de-pierre',
    'stoneWall',
    'Mur de pierre',
    14,
    50,
    'Mur de pierre d’un sort (Solidité 14, 50 PV)',
  ),
  structureTemplate(
    'porte-fortin',
    'gate',
    'Porte',
    5,
    20,
    'Porte du fortin (bois : Solidité 5, 20 PV)',
  ),
  // Lot 12 : porte du donjon : les deux camps l'ouvrent et la ferment (Interagir, 1 action).
  // Fermée, elle arrête le passage, la vue et les tirs ; on peut la briser (porte simple en bois,
  // GM Core) ; elle est réparée après la vague, comme les autres ouvrages.
  structureTemplate(
    'porte-donjon',
    'door',
    'Porte du donjon',
    5,
    20,
    'Porte du donjon (bois : Solidité 5, 20 PV) : Interagir pour l’ouvrir ou la fermer',
  ),
  structureTemplate(
    'porte-maison',
    'door',
    'Porte de maison',
    5,
    20,
    'Porte de maison (bois : Solidité 5, 20 PV) : Interagir pour l’ouvrir ou la fermer',
  ),
  structureTemplate(
    'porte-chapelle',
    'door',
    'Porte de la chapelle',
    5,
    20,
    'Porte de la chapelle (bois : Solidité 5, 20 PV) : Interagir pour l’ouvrir ou la fermer',
  ),
  structureTemplate(
    'porte-crypte',
    'door',
    'Porte de la crypte',
    5,
    20,
    'Porte de la crypte (bois : Solidité 5, 20 PV) : Interagir pour l’ouvrir ou la fermer',
  ),
  // Construction du joueur : brasero (20 ft de lumière vive tant qu'il est debout).
  structureTemplate(
    'brasero',
    'brazier',
    'Brasero',
    5,
    20,
    'Brasero : éclaire à 20 ft (Solidité 5, 20 PV)',
  ),
  structureTemplate(
    'baliste',
    'ballista',
    'Baliste',
    5,
    40,
    'Baliste : tir à 120 ft, 3d8 + 4 perforants (1 action), un tir par round ; recharger : 3 actions. Solidité 5, 40 PV',
  ),
  structureTemplate(
    'lance-flammes',
    'flamer',
    'Lance-flammes',
    5,
    30,
    'Lance-flammes : cône de feu de 25 ft (1 action), un tir par round ; recharger : 3 actions. Solidité 5, 30 PV',
  ),
  structureTemplate(
    'catapulte-wagon',
    'mangonel',
    'Catapulte',
    5,
    40,
    'Catapulte : une munition par combat, qui explose à 10 ft autour du point choisi (2 actions). Solidité 5, 40 PV',
  ),
  structureTemplate(
    'etagere',
    'shelf',
    'Étagère à projectiles',
    5,
    20,
    'Étagère à projectiles : à côté d’elle, on tire ou on lance ce qu’elle porte sans rien prendre en main (Solidité 5, 20 PV)',
  ),
  structureTemplate(
    'chaudron',
    'cauldron',
    'Chaudron d’huile',
    9,
    36,
    'Huile bouillante : 4d6 feu, une fois par vague (fer : Solidité 9, 36 PV)',
  ),
  structureTemplate(
    'baril',
    'barrel',
    'Baril incendiaire',
    0,
    8,
    'Baril de poix : détruit, il explose à 10 ft (feu, autant de d6 que le niveau du magicien). 8 PV',
  ),
  structureTemplate(
    'etendard',
    'standard',
    'Étendard',
    5,
    20,
    'Étendard : à 15 ft, vos défenseurs ont +1 de statut à l’attaque (Solidité 5, 20 PV)',
  ),
  // Herse : elle prend la place d'une porte extérieure détruite (« gate » : tout ce qui vaut pour une
  // porte vaut pour elle), mais on voit et on tire à travers.
  {
    ...structureTemplate(
      'herse',
      'gate',
      'Herse',
      10,
      40,
      'Grille de bois tombée derrière la porte (structure en bois : Solidité 10, 40 PV)',
    ),
    structureHeight: 1,
  },
  structureTemplate(
    'porte-trone',
    'door',
    'Porte du trône',
    9,
    36,
    'Porte du trône (fer : Solidité 9, 36 PV) : Interagir pour l’ouvrir ou la fermer',
  ),
  structureTemplate(
    'boule-pierre',
    'lever',
    'Boule de pierre',
    7,
    1,
    'Un défenseur voisin la pousse dans l’escalier (2 actions), une fois par vague',
  ),
  structureTemplate(
    'treuil-lustre',
    'lever',
    'Treuil du lustre',
    7,
    1,
    'Un défenseur voisin lâche le lustre sur le premier palier (2 actions), une fois par vague',
  ),
  structureTemplate(
    'mur-perce',
    'seal',
    'Mur fissuré',
    7,
    1,
    'Passage muré : il s’effondre à la vague 6',
  ),
  structureTemplate('pont-coupe', 'gap', 'Pont coupé', 0, 1, 'Pont coupé : infranchissable à pied'),
  // Lot 8, étape 3 : petite porte dérobée côté ouest.
  structureTemplate(
    'poterne',
    'gate',
    'Poterne',
    5,
    20,
    'Poterne (porte de bois : Solidité 5, 20 PV)',
  ),
  structureTemplate(
    'barricade',
    'barricade',
    'Barricade',
    3,
    12,
    'Barricade de planches (bois mince : Solidité 3, 12 PV)',
  ),
  // Lot 8, étape 4 : 80 PV (au lieu de 60) : il est désormais au fond du donjon (réglé par
  // simulation).
  structureTemplate(
    'coeur-fortin',
    'heart',
    'Cœur du fortin',
    5,
    80,
    'Le cœur : s’il est détruit, la run est perdue (Solidité 5, 80 PV, choix de jeu)',
  ),
  {
    // Garde (NPC Core p. 110, créature 1). Matraque et poing non létaux ; arbalète à recharger.
    id: 'garde-fortin',
    name: 'Garde',
    level: 1,
    side: 'party',
    summary: 'Garde, créature 1 (NPC Core p. 110), mené par l’ordinateur',
    attributes: { str: 3, dex: 2, con: 2, int: 0, wis: 2, cha: -1 },
    hpMax: 20,
    ac: 16,
    speedFeet: 25,
    perception: 7,
    fortitude: 7,
    reflex: 5,
    will: 5,
    intimidation: 5,
    athletics: 7,
    attacks: [
      { weaponId: 'sap', bonus: 7, damageBonus: 3 },
      { weaponId: 'crossbow', bonus: 6, damageBonus: 0 },
    ],
    abilities: { reactiveStrike: true },
    traits: ['humanoid', 'human'],
    npcAlly: true,
    survivalOnly: true,
  },
  specialist('garde-bouclier', 'Porte-bouclier', 'pare pour son voisin (+2 CA)', {
    hpMax: 35,
    ac: 18,
    attacks: [{ weaponId: 'sap', bonus: 7, damageBonus: 3 }],
    abilities: { reactiveStrike: true, guardParry: true },
  }),
  specialist('garde-hallebarde', 'Hallebardier', 'frappe à 10 ft', {
    attacks: [
      { weaponId: 'guard-halberd', bonus: 8, damageBonus: 4 },
      { weaponId: 'fist', bonus: 6, damageBonus: 3 },
    ],
  }),
  specialist('garde-archer', 'Archer', 'arc long, faible au contact', {
    attributes: { str: 1, dex: 4, con: 2, int: 0, wis: 2, cha: -1 },
    attacks: [
      { weaponId: 'longbow', bonus: 8, damageBonus: 0 },
      { weaponId: 'fist', bonus: 5, damageBonus: 1 },
    ],
    abilities: { archer: true },
  }),
  // Gardes entraînés contre des pièces de construction (survie). Chiffres de créature 4 et 7 des
  // tables de « Building Creatures » (GM Core) ; l'équipement et les noms sont inventés.
  guard(4, 'Garde aguerri', { hp: 60, ac: 21, attack: 13, damage: 5, save: 11 }),
  guard(7, 'Garde vétéran', { hp: 115, ac: 25, attack: 17, damage: 10, save: 15 }),
];

/** Survie, étape D : engins de siège ennemis (combat/siege.ts). Chiffres : hypothèses du jeu. */
export const SIEGE_TEMPLATES: readonly CreatureTemplate[] = [
  {
    id: 'belier',
    name: 'Bélier',
    level: 1,
    side: 'enemy',
    summary: 'Engin de siège : frappe portes, palissades et barricades (Solidité 5)',
    attributes: { str: 5, dex: -5, con: 5, int: -5, wis: -5, cha: -5 },
    hpMax: 45,
    ac: 14,
    speedFeet: 20,
    perception: -5,
    fortitude: 12,
    reflex: 0,
    will: 0,
    intimidation: 0,
    attacks: [{ weaponId: 'belier', bonus: 12, damageBonus: 10, striking: 1 }],
    abilities: {},
    traits: ['object'],
    immunities: OBJECT_IMMUNITIES,
    hardness: 5,
    noHands: true,
    engine: 'ram',
    survivalOnly: true,
  },
  {
    id: 'catapulte',
    name: 'Catapulte',
    level: 2,
    side: 'enemy',
    summary: 'Engin de siège immobile : un rocher annoncé, un round sur deux (Solidité 5)',
    attributes: { str: 5, dex: -5, con: 5, int: -5, wis: -5, cha: -5 },
    hpMax: 40,
    ac: 12,
    speedFeet: 0,
    perception: -5,
    fortitude: 12,
    reflex: 0,
    will: 0,
    intimidation: 0,
    attacks: [],
    abilities: {},
    traits: ['object'],
    immunities: OBJECT_IMMUNITIES,
    hardness: 5,
    noHands: true,
    engine: 'catapult',
    survivalOnly: true,
  },
];
