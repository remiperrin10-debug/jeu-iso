/**
 * Garance, championne à cheval (demande de Rémi, 28/12/2026) : recrue de Rogue Riders seulement. Même
 * classe et même cause qu'Aldis (Player Core 2 p. 86-97), avec Monture fidèle au lieu du bouclier :
 * sa lance tient l'ennemi à 10 ft, et Tocsin la porte entre les chars (road/steed.ts).
 *
 * Pas de sort de dévotion : la Route est toujours en Challenger, où l'on ne soigne pas, et Boucliers
 * spirituels demande un bouclier. Choix du jeu : Tocsin est monté dès le niveau 3 (un poulain ne porte
 * une humaine qu'au niveau 6).
 */
import type { PregenSpec } from './pregens.ts';

const human = (name: string, source: string): { name: string; source: string; coded: boolean } => ({
  name,
  source,
  coded: true,
});

const GARANCE: PregenSpec = {
  id: 'garance',
  name: 'Garance',
  summary: 'Humaine, championne à cheval',
  ancestry: { hp: 8, speed: 25 },
  classHp: 10,
  attributes: { str: 4, dex: 1, con: 2, int: 0, wis: 1, cha: 1 },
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
  weapons: ['lance', 'longsword'],
  weaponCategories: ['simple', 'martial'],
  kit: {
    items: [
      { itemId: 'lance', qty: 1 },
      { itemId: 'longsword', qty: 1 },
      { itemId: 'fullPlate', qty: 1 },
      { itemId: 'potion-soins-mineure', qty: 1 },
    ],
    held: ['lance'],
  },
  classKey: 'str',
  abilities: { retributiveStrike: true },
  skillRanks: {
    religion: { attr: 'wis', rank: 'trained' },
    nature: { attr: 'wis', rank: 'expert' },
  },
  feats: [
    human(
      'Monture fidèle (Faithful Steed) : Tocsin, son cheval. En poursuite, elle le lance entre les chars',
      'don de champion 1',
    ),
    human(
      'Frappe de représailles : un ennemi frappe un allié à 15 ft, il subit 2 + niveau dégâts de moins',
      'cause de la justice',
    ),
  ],
  levels: {
    3: {
      ranks: { athletics: 'expert' },
      toughness: true,
      abilities: { toughness: true },
      speedBonus: 5,
      feats: [
        human(
          'Bénédiction de célérité (Blessed Swiftness) : +5 ft de Vitesse',
          'bénédiction du dévot 3',
        ),
        human('Robustesse (Toughness)', 'don général 3'),
      ],
    },
    5: {
      ranks: { weapons: 'expert' },
      attributes: { con: 3, wis: 2, cha: 2 },
      feats: [human('Armes expertes', 'champion 5')],
    },
    7: {
      ranks: { armor: 'expert', athletics: 'master' },
      abilities: { weaponSpecialization: 2 },
      feats: [
        human('Armures expertes', 'champion 7'),
        human('Spécialisation martiale : +2 dégâts', 'champion 7'),
      ],
    },
    9: {
      ranks: { classDc: 'expert', reflex: 'expert', fortitude: 'master' },
      abilities: { saveUpgrades: ['fortitude'] },
      feats: [human('Corps sacré (Sacred Body) : Vigueur maître, réussite critique', 'champion 9')],
    },
    10: { attributes: { str: 5, con: 4, wis: 3, cha: 3 }, feats: [] },
  },
};

/** Lancée au galop, son prochain coup de lance du tour : +1 à l'attaque, un dé de plus. */
export const GALLOP = { attack: 1, dice: 1 } as const;

export const MOUNTED_SPECS: readonly PregenSpec[] = [GARANCE];
/** Recrues qui n'ont leur place que sur la Route. */
export const ROAD_ONLY_COMPANIONS: readonly string[] = ['garance', 'lucien'];
/** Celles que la Route ne propose plus : Garance est Capitaine, Lucien a pris la place de Sora. */
export const OFF_ROAD_COMPANIONS: readonly string[] = ['garance', 'sora'];
