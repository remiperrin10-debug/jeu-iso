/**
 * Renfort du lot B (demande de Rémi, 26/12/2026) : Valère, bretteur au style de l'escrimeur. Mêmes
 * règles de fiche que les autres prétirés (pregens.ts) ; progression du bretteur (Player Core 2
 * p. 158-161), dons p. 163-167. Mécanique : combat/swashbuckler.ts.
 */
import type { PregenSpec } from './pregens.ts';

const VALERE: PregenSpec = {
  id: 'valere',
  name: 'Valère',
  summary: 'Humain, bretteur escrimeur',
  ancestry: { hp: 8, speed: 25 },
  classHp: 10,
  attributes: { str: 1, dex: 4, con: 2, int: 0, wis: 0, cha: 2 },
  ranks: {
    perception: 'expert',
    fortitude: 'trained',
    reflex: 'expert',
    will: 'expert',
    weapons: 'trained',
    armor: 'trained',
    intimidation: 'trained',
    athletics: 'trained',
  },
  armorId: 'leather',
  weapons: ['rapier', 'compositeShortbow'],
  weaponCategories: ['simple', 'martial'],
  kit: {
    items: [
      { itemId: 'rapier', qty: 1 },
      { itemId: 'dagger', qty: 1 },
      { itemId: 'compositeShortbow', qty: 1 },
      { itemId: 'leather', qty: 1 },
      { itemId: 'potion-soins-mineure', qty: 1 },
    ],
    held: ['rapier'],
  },
  classKey: 'dex',
  critSpecAt5: { groups: ['sword'] },
  abilities: {
    preciseStrike: 2,
    panacheSpeed: 5,
    bravadoBonus: 1,
    extravagantParry: true,
    incredibleInitiative: true,
  },
  skillRanks: {
    acrobatics: { attr: 'dex', rank: 'trained' },
    deception: { attr: 'cha', rank: 'trained' },
    diplomacy: { attr: 'cha', rank: 'trained' },
  },
  feats: [
    {
      name: 'Panache : une Feinte ou une riposte le donne ; Vitesse et Frappe précise (+2 dégâts)',
      source: 'bretteur 1',
      coded: true,
      note: 'raté, il ne dure que jusqu’à la fin du prochain tour ; Traverser n’est pas codé',
    },
    {
      name: 'Botte assurée (Confident Finisher) : dépense le panache, +2d6 ; la moitié si elle rate',
      source: 'bretteur 1',
      coded: true,
      note: 'plus d’attaque ensuite jusqu’à la fin du tour',
    },
    {
      name: 'Parade extravagante (Extravagant Parry) : 1 action, +2 à la CA ; un coup raté donne le panache',
      source: 'don de bretteur 1',
      coded: true,
    },
    {
      name: 'Formation générale (General Training) → Initiative incroyable : +2 à l’initiative',
      source: 'don d’humain 1',
      coded: true,
    },
  ],
  levels: {
    2: {
      abilities: { finishingFollowThrough: true },
      feats: [
        {
          name: 'Dans la foulée (Finishing Follow-Through) : achever d’une botte rend le panache',
          source: 'don de bretteur 2',
          coded: true,
        },
      ],
    },
    3: {
      ranks: { fortitude: 'expert' },
      skillRanks: {
        deception: { attr: 'cha', rank: 'expert' },
        acrobatics: { attr: 'dex', rank: 'expert' },
      },
      // Vitesse vivace : +10 ft avec le panache, dont 5 ft même sans.
      speedBonus: 5,
      toughness: true,
      abilities: { toughness: true, opportuneRiposte: true },
      feats: [
        {
          name: 'Riposte opportune (Opportune Riposte) : une Frappe contre qui le rate complètement',
          source: 'bretteur 3',
          coded: true,
          note: 'réaction ; Désarmer à la place n’est pas proposé',
        },
        {
          name: 'Vitesse vivace (Vivacious Speed) : +5 ft, +10 ft avec le panache',
          source: 'bretteur 3',
          coded: true,
        },
        { name: 'Robustesse (Toughness)', source: 'don général 3', coded: true },
      ],
    },
    4: {
      abilities: { impalingFinisher: true },
      feats: [
        {
          name: 'Botte empalante (Impaling Finisher) : un jet pour deux ennemis alignés',
          source: 'don de bretteur 4',
          coded: true,
        },
      ],
    },
    5: {
      ranks: { weapons: 'expert' },
      attributes: { str: 2, con: 3, cha: 3 },
      abilities: { preciseStrike: 3 },
      feats: [
        { name: 'Armes expertes, effet critique des épées', source: 'bretteur 5', coded: true },
        {
          name: 'Frappe précise : +3 dégâts, 3d6 sur une botte',
          source: 'bretteur 5',
          coded: true,
        },
      ],
    },
    6: {
      abilities: { preciseFinisher: true },
      feats: [
        {
          name: 'Botte précise (Precise Finisher) : ratée, la Botte assurée garde tous ses dés',
          source: 'don de bretteur 6',
          coded: true,
        },
      ],
    },
    7: {
      ranks: { reflex: 'master' },
      skillRanks: {
        deception: { attr: 'cha', rank: 'master' },
        acrobatics: { attr: 'dex', rank: 'master' },
      },
      speedBonus: 5,
      abilities: { saveUpgrades: ['reflex'], weaponSpecialization: 2, panacheSpeed: 10 },
      feats: [
        {
          name: 'Esquive assurée (Confident Evasion) : Réflexes maître, réussite critique',
          source: 'bretteur 7',
          coded: true,
        },
        { name: 'Spécialisation martiale : +2 dégâts', source: 'bretteur 7', coded: true },
        { name: 'Vitesse vivace : +15 ft avec le panache', source: 'bretteur 7', coded: true },
        {
          name: 'Pied léger (Fleet) : +5 ft de Vitesse',
          source: 'don général 7',
          coded: true,
        },
      ],
    },
    8: {
      abilities: { bleedingFinisher: true },
      feats: [
        {
          name: 'Botte sanglante (Bleeding Finisher) : saignement égal aux dés de Frappe précise',
          source: 'don de bretteur 8',
          coded: true,
        },
      ],
    },
    9: {
      ranks: { classDc: 'expert' },
      abilities: { preciseStrike: 4, exemplaryFinisher: true, bravadoBonus: 2 },
      feats: [
        {
          name: 'Frappe précise : +4 dégâts, 4d6 sur une botte',
          source: 'bretteur 9',
          coded: true,
        },
        {
          name: 'Botte exemplaire (Exemplary Finisher) : la cible touchée est prise au dépourvu',
          source: 'bretteur 9',
          coded: true,
        },
      ],
    },
    10: {
      attributes: { dex: 5, str: 3, con: 4, cha: 4 },
      abilities: { reflexiveRiposte: true },
      feats: [
        {
          name: 'Riposte réflexe (Reflexive Riposte) : une réaction de plus par tour, pour riposter',
          source: 'don de bretteur 10',
          coded: true,
        },
      ],
    },
  },
};

export const LOT_B_SPECS: readonly PregenSpec[] = [VALERE];
