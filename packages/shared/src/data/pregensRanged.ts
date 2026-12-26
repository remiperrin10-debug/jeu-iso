/**
 * Renforts à distance (demande de Rémi, 26/12/2026) : Maëlys, guerrière archère, et Torvald, barbare
 * lanceur. Mêmes règles de fiche que les autres prétirés (pregens.ts), progressions du guerrier
 * (Player Core p. 136-141) et du barbare (Player Core 2 p. 70-75).
 */
import type { PregenSpec } from './pregens.ts';

const potion = { itemId: 'potion-soins-mineure', qty: 1 };

const MAELYS: PregenSpec = {
  id: 'maelys',
  name: 'Maëlys',
  summary: 'Humaine, guerrière archère',
  ancestry: { hp: 8, speed: 25 },
  classHp: 10,
  attributes: { str: 2, dex: 4, con: 2, int: 0, wis: 1, cha: 0 },
  ranks: {
    perception: 'expert',
    fortitude: 'expert',
    reflex: 'expert',
    will: 'trained',
    weapons: 'expert',
    armor: 'trained',
    intimidation: 'trained',
    athletics: 'trained',
  },
  armorId: 'leather',
  weapons: ['compositeShortbow', 'shortsword'],
  weaponCategories: ['simple', 'martial'],
  kit: {
    items: [
      { itemId: 'compositeShortbow', qty: 1 },
      { itemId: 'shortsword', qty: 1 },
      { itemId: 'leather', qty: 1 },
      potion,
    ],
    held: ['compositeShortbow'],
  },
  classKey: 'dex',
  critSpecAt5: { groups: ['bow'] },
  abilities: { reactiveStrike: true, pointBlank: true, incredibleInitiative: true },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    stealth: { attr: 'dex', rank: 'trained' },
  },
  levels: {
    3: {
      ranks: { will: 'expert' },
      toughness: true,
      abilities: { toughness: true },
      skillRanks: { acrobatics: { attr: 'dex', rank: 'expert' } },
      feats: [
        {
          name: 'Bravoure (Bravery) : Volonté experte',
          source: 'guerrier 3',
          coded: true,
          note: 'la baisse d’effrayé en plus n’est pas codée',
        },
        { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
      ],
    },
    4: {
      abilities: { doubleShot: true },
      feats: [
        {
          name: 'Double tir (Double Shot) : 2 actions, une flèche sur deux cibles, −2 chacune',
          source: 'don de guerrier 4',
          coded: true,
        },
      ],
    },
    5: {
      ranks: { weapons: 'master' },
      attributes: { str: 3, con: 3, wis: 2 },
      feats: [
        {
          name: 'Maîtrise martiale (Fighter Weapon Mastery) : maître',
          source: 'guerrier 5',
          coded: true,
          note: 'compté pour toutes ses armes (hypothèse ; arcs dans les règles)',
        },
      ],
    },
    6: {
      abilities: { tripleShot: true },
      feats: [
        {
          name: 'Triple tir (Triple Shot) : le Double tir peut viser une seule cible ; trois flèches pour 3 actions, −4 chacune',
          source: 'don de guerrier 6',
          coded: true,
        },
      ],
    },
    7: {
      ranks: { perception: 'master' },
      abilities: { weaponSpecialization: 3 },
      speedBonus: 5,
      feats: [
        {
          name: 'Vétéran du champ de bataille (Battlefield Surveyor) : Perception maître, +2 à l’initiative',
          source: 'guerrier 7',
          coded: true,
          note: 'ne se cumule pas avec Initiative incroyable',
        },
        {
          name: 'Spécialisation martiale (Weapon Specialization) : +3 dégâts',
          source: 'guerrier 7',
          coded: true,
        },
        { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
      ],
    },
    9: {
      ranks: { fortitude: 'master', classDc: 'expert' },
      abilities: { saveUpgrades: ['fortitude'] },
      feats: [
        {
          name: 'Endurci au combat (Battle Hardened) : Vigueur maître, réussite critique',
          source: 'guerrier 9',
          coded: true,
        },
      ],
    },
    10: { attributes: { dex: 5, str: 4, con: 4, wis: 3 } },
  },
  feats: [
    {
      name: 'Posture à bout portant (Point Blank Stance) : +2 dégâts dans le premier facteur de portée',
      source: 'don de guerrier 1',
      coded: true,
    },
    {
      name: 'Frappe réactive (Reactive Strike)',
      source: 'guerrier',
      coded: true,
      note: 'seulement l’épée en main',
    },
    {
      name: 'Formation générale (General Training) → Initiative incroyable : +2 à l’initiative',
      source: 'don d’humain 1',
      coded: true,
    },
  ],
};

const TORVALD: PregenSpec = {
  id: 'torvald',
  name: 'Torvald',
  summary: 'Humain, barbare lanceur',
  ancestry: { hp: 8, speed: 25 },
  classHp: 12,
  // Au lancer, l'attaque se fait avec la Dextérité et les dégâts avec la Force.
  attributes: { str: 4, dex: 3, con: 1, int: 0, wis: 1, cha: 0 },
  ranks: {
    perception: 'expert',
    fortitude: 'expert',
    reflex: 'trained',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'trained',
    athletics: 'trained',
  },
  armorId: 'leather',
  weapons: ['spear', 'javelin'],
  weaponCategories: ['simple', 'martial'],
  kit: {
    items: [
      { itemId: 'spear', qty: 2 },
      { itemId: 'javelin', qty: 4 },
      { itemId: 'leather', qty: 1 },
      potion,
    ],
    held: ['spear', 'javelin'],
  },
  classKey: 'str',
  critSpecAt5: { raging: true },
  abilities: {
    rage: true,
    quickTempered: true,
    rageDamage: 3,
    ragingThrower: true,
    suddenCharge: true,
  },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    nature: { attr: 'wis', rank: 'trained' },
  },
  levels: {
    3: {
      speedBonus: 5,
      ranks: { athletics: 'expert' },
      toughness: true,
      abilities: { furiousFootfalls: true, toughness: true },
      feats: [
        {
          name: 'Pas furieux (Furious Footfalls) : +5 ft, +10 ft en rage',
          source: 'barbare 3',
          coded: true,
        },
        { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
      ],
    },
    5: {
      ranks: { weapons: 'expert' },
      attributes: { dex: 4, con: 2, wis: 2 },
      feats: [{ name: 'Brutalité (Brutality) : armes expert', source: 'barbare 5', coded: true }],
    },
    7: {
      ranks: { fortitude: 'master', athletics: 'master' },
      abilities: { saveUpgrades: ['fortitude'], weaponSpecialization: 2, rageDamage: 7 },
      speedBonus: 5,
      feats: [
        {
          name: 'Colosse (Juggernaut) : Vigueur maître, réussite critique',
          source: 'barbare 7',
          coded: true,
        },
        {
          name: 'Spécialisation martiale : +2 dégâts, Rage +7',
          source: 'barbare 7',
          coded: true,
        },
        { name: 'Pied léger (Fleet) : +5 ft de Vitesse', source: 'don général 7', coded: true },
      ],
    },
    9: {
      ranks: { reflex: 'expert' },
      abilities: { ragingResistance: true },
      feats: [
        {
          name: 'Résistance furieuse (Raging Resistance) : en rage, 3 + Constitution contre les armes',
          source: 'barbare 9',
          coded: true,
        },
      ],
    },
    10: { attributes: { str: 5, con: 3, wis: 3 } },
  },
  feats: [
    { name: 'Rage', source: 'barbare', coded: true },
    {
      name: 'Instinct de la furie (Fury Instinct) : Rage +3 dégâts, un don de barbare 1 de plus',
      source: 'barbare',
      coded: true,
    },
    { name: 'Quick-Tempered : rage gratuite à l’initiative', source: 'barbare', coded: true },
    {
      name: 'Lanceur enragé (Raging Thrower) : la rage compte aussi pour les armes lancées',
      source: 'don de barbare 1',
      coded: true,
    },
    { name: 'Charge soudaine (Sudden Charge)', source: 'don de barbare 1 (furie)', coded: true },
  ],
};

export const RANGED_SPECS: readonly PregenSpec[] = [MAELYS, TORVALD];
