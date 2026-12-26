/**
 * Survie, étape B : les reliques. Trois ou quatre par run (MAX_RELICS), gagnées sur les menaces de
 * danger élevé, les pactes lourds et certains événements ; l'étape C y ajoutera les boss. Elles
 * agissent toute la run. Inventions du jeu : aucune règle de Pathfinder.
 *
 * Ce fichier ne dépend que des types : les règles de combat (combat/core.ts) le lisent.
 */
import type { Creature, GameState } from '../state/types.ts';
import { hasKit, heroCasts, heroIsMage } from './heroes.ts';

export const MAX_RELICS = 4;

/** Mode sans fin : une relique de plus par boss (toutes les cinq vagues). */
export function maxRelics(s: GameState): number {
  const run = s.survival;
  return run?.endless ? MAX_RELICS + Math.floor((run.wave - 5) / 5) : MAX_RELICS;
}

export interface RelicDef {
  id: string;
  name: string;
  effect: string;
}

export const RELICS: readonly RelicDef[] = [
  {
    id: 'braise',
    name: 'Cœur de braise',
    effect: 'Chaque dégât de feu infligé à un ennemi augmente de 3 (sorts, armes, brûlures).',
  },
  {
    id: 'orage',
    name: 'Éclat d’orage',
    effect:
      'Quand un ennemi meurt, un éclair frappe l’ennemi le plus proche à 10 ft : 5 dégâts d’électricité. S’il en meurt, l’éclair repart.',
  },
  {
    id: 'crane',
    name: 'Crâne affamé',
    effect: 'Quand un ennemi meurt, votre héros regagne 3 PV.',
  },
  {
    id: 'miroir',
    name: 'Miroir fêlé',
    effect: 'Un ennemi qui blesse votre héros au contact subit 4 dégâts de force.',
  },
  {
    id: 'ronces',
    name: 'Ronces vivantes',
    effect:
      'Un ennemi qui entame au contact une barricade, une palissade ou une porte extérieure subit 3 dégâts perforants.',
  },
  {
    id: 'macon',
    name: 'Sceau du maçon',
    effect: 'La Solidité du cœur et de tous les ouvrages augmente de 2.',
  },
  {
    id: 'pierre',
    name: 'Pierre de garde',
    effect: 'Le cœur regagne 5 PV à chaque nouveau round.',
  },
  {
    id: 'phenix',
    name: 'Larme de phénix',
    effect: 'Une fois par vague, votre héros qui devrait tomber à 0 PV reste debout à 1 PV.',
  },
  {
    id: 'grimoire',
    name: 'Grimoire sans fin',
    effect:
      'Le premier sort préparé que votre héros lance à chaque vague ne dépense pas son emplacement.',
  },
  {
    id: 'gemme',
    name: 'Gemme insondable',
    effect: 'Votre héros commence chaque vague avec 1 point de focalisation de plus.',
  },
  {
    id: 'vent',
    name: 'Talonnières du vent',
    effect: 'La Vitesse de votre héros augmente de 10 ft pendant les vagues.',
  },
  {
    id: 'masque',
    name: 'Masque d’effroi',
    effect: 'Les ennemis arrivent effrayés 1.',
  },
  {
    id: 'banniere',
    name: 'Bannière déchirée',
    effect: 'Gardes et renforts commencent chaque vague avec 8 PV temporaires.',
  },
  {
    id: 'passeur',
    name: 'Pièce du passeur',
    effect: 'Chaque ennemi vaincu rapporte 1 po de plus à la fin de la vague.',
  },
  {
    id: 'givre',
    name: 'Dent de givre',
    effect:
      'Chaque sort de votre héros qui blesse un ennemi lui retire 10 ft de Vitesse jusqu’à la fin du prochain tour de votre héros.',
  },
  {
    id: 'faucon',
    name: 'Œil de faucon',
    effect: 'La portée des sorts à distance de votre héros augmente de 30 ft.',
  },
  {
    id: 'sablier',
    name: 'Sablier fendu',
    effect: 'Votre héros a une action de plus au premier round de chaque vague.',
  },
  {
    id: 'de',
    name: 'Dé pipé',
    effect: 'Votre héros gagne 1 point d’héroïsme au début de chaque vague (3 au plus).',
  },
  {
    id: 'cloche',
    name: 'Cloche d’alarme',
    effect: 'Au premier round, tous les ennemis sont pris au dépourvu (−2 à la CA).',
  },
  {
    id: 'cape',
    name: 'Cape d’ombre',
    effect: 'La CA de votre héros augmente de 1 pendant les vagues.',
  },
  {
    id: 'comptes',
    name: 'Livre de comptes',
    effect: 'L’intendant vend tout 20 % moins cher.',
  },
  {
    id: 'enclume',
    name: 'Enclume naine',
    effect: 'Chaque vague repoussée rapporte 2 pièces de construction de plus.',
  },
  {
    id: 'lanterne',
    name: 'Lanterne des veilleurs',
    effect: 'Pendant les vagues, les gardes ont +1 à l’attaque et +2 aux dégâts.',
  },
  {
    id: 'aimant',
    name: 'Aimant de guerre',
    effect: 'Béliers et catapultes arrivent avec la moitié de leurs PV.',
  },
  {
    id: 'sceau',
    name: 'Sceau d’appel',
    effect: 'Les créatures que votre héros convoque apparaissent avec 10 PV temporaires.',
  },
  // 26/12/2026 : dix reliques qui changent une règle.
  {
    id: 'verbe',
    name: 'Premier verbe',
    effect:
      'Le premier sort de votre héros à chaque tour coûte une action de moins (une au moins).',
  },
  {
    id: 'bombe',
    name: 'Cœur instable',
    effect:
      'Une créature convoquée par votre héros qui tombe à 0 PV explose : 3d6 de feu à tous les ennemis à 10 ft.',
  },
  {
    id: 'ressort',
    name: 'Ressort d’horloger',
    effect: 'Fosses et filets se réarment à chaque round, et vos chausse-trappes ne s’usent plus.',
  },
  {
    id: 'onde',
    name: 'Onde de choc',
    effect:
      'Quand votre héros tue un ennemi, les dégâts en trop frappent l’ennemi le plus proche à 15 ft.',
  },
  {
    id: 'linceul',
    name: 'Linceul du veilleur',
    effect: 'Un garde tué se relève, une fois par vague, avec la moitié de ses PV.',
  },
  {
    id: 'fond',
    name: 'Chaudron sans fond',
    effect: 'Vos chaudrons d’huile se remplissent à chaque round.',
  },
  {
    id: 'stupeur',
    name: 'Bague de stupeur',
    effect:
      'Un ennemi qui rate de façon critique sa sauvegarde contre un sort de votre héros perd aussi une action à son tour.',
  },
  {
    id: 'avarice',
    name: 'Couronne d’avarice',
    effect:
      'Les sorts de votre héros font 1 dégât de plus par tranche de 40 po dans la bourse (5 au plus).',
  },
  {
    id: 'epines',
    name: 'Cœur d’épines',
    effect: 'Un ennemi qui blesse le cœur au contact subit 8 dégâts de force.',
  },
  {
    id: 'metronome',
    name: 'Métronome',
    effect: 'Un sort préparé sur trois, à chaque vague, ne dépense pas son emplacement.',
  },
  {
    id: 'bottes',
    name: 'Bottes de brume',
    effect: 'Le terrain difficile ne ralentit plus votre héros.',
  },
];

export function relicById(id: string): RelicDef | undefined {
  return RELICS.find((r) => r.id === id);
}

export function hasRelic(s: GameState, id: string): boolean {
  return !!s.survival?.relics?.includes(id);
}

export function hasPact(s: GameState, id: string): boolean {
  return !!s.survival?.pacts?.includes(id);
}

/** Amélioration d'ouvrage gagnée (survival/cards.ts). */
export function hasUpgrade(s: GameState, id: string): boolean {
  return !!s.survival?.upgrades?.includes(id);
}

/** Relique mineure gagnée (survival/cards.ts). */
export function hasMinor(s: GameState, id: string): boolean {
  return !!s.survival?.minors?.includes(id);
}

/** Mode Challenger, choisi au lancement (survival/challenger.ts). */
export function isChallenger(s: GameState): boolean {
  return !!s.survival?.settings?.challenger;
}

/** Reliques qui soignent ou réparent toutes seules : jamais proposées en Challenger. */
const HEALING_RELICS: readonly string[] = ['crane', 'pierre'];

/** Reliques qui ne servent qu'à un lanceur de sorts. */
const SPELL_RELICS: readonly string[] = [
  'grimoire',
  'gemme',
  'givre',
  'faucon',
  'sceau',
  'verbe',
  'bombe',
  'stupeur',
  'avarice',
  'metronome',
];

/** Reliques que cette run peut encore donner. */
export function relicsLeft(s: GameState): RelicDef[] {
  return RELICS.filter(
    (r) =>
      !hasRelic(s, r.id) &&
      !(isChallenger(s) && HEALING_RELICS.includes(r.id)) &&
      !(SPELL_RELICS.includes(r.id) && !heroCasts(s)) &&
      !(r.id === 'crane' && hasKit(s, 'ost')) &&
      // Ni point de focalisation, ni convocation dans ces fiches-là.
      !(r.id === 'gemme' && !heroIsMage(s)) &&
      !(['bombe', 'sceau'].includes(r.id) && hasKit(s, 'ismerie')),
  );
}

/** Pacte « Fanatisme » : aucun ennemi ne peut être effrayé. */
export function fearless(s: GameState, c: Creature): boolean {
  return c.side === 'enemy' && hasPact(s, 'fanatisme');
}

/** Relique « Bottes de brume » : le terrain difficile ne ralentit pas le magicien. */
export function ignoresTerrain(s: GameState, c: Creature): boolean {
  return c.id === s.survival?.heroId && hasRelic(s, 'bottes');
}

/** Effets qui ne durent que la prochaine vague (conséquence d'un événement). */
export const BOONS = {
  renforces: 'Prochaine vague : un quart d’ennemis en plus',
  affaiblis: 'Prochaine vague : un cinquième d’ennemis en moins',
  effrayes: 'Prochaine vague : les ennemis arrivent effrayés 1',
  lents: 'Prochaine vague : les ennemis perdent 10 ft de Vitesse',
  benis: 'Prochaine vague : vos défenseurs ont 8 PV temporaires',
  brume: 'Prochaine vague : brume, tout est masqué à plus de 30 ft',
  fatigue: 'Prochaine vague : votre héros est fatigué',
  fendu: 'Prochaine vague : le cœur commence avec 20 PV de moins',
} as const;

export type BoonId = keyof typeof BOONS;

export function hasBoon(s: GameState, id: BoonId): boolean {
  return !!s.survival?.boons?.includes(id);
}
