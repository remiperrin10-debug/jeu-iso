/**
 * Survie, étape B : les reliques. Trois ou quatre par run (MAX_RELICS), gagnées sur les menaces de
 * danger élevé, les pactes lourds et certains événements ; l'étape C y ajoutera les boss. Elles
 * agissent toute la run. Inventions du jeu : aucune règle de Pathfinder.
 *
 * Ce fichier ne dépend que des types : les règles de combat (combat/core.ts) le lisent.
 */
import type { GameState } from '../state/types.ts';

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
    effect: 'Quand un ennemi meurt, le magicien regagne 3 PV.',
  },
  {
    id: 'miroir',
    name: 'Miroir fêlé',
    effect: 'Un ennemi qui blesse le magicien au contact subit 4 dégâts de force.',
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
    effect: 'Une fois par vague, le magicien qui devrait tomber à 0 PV reste debout à 1 PV.',
  },
  {
    id: 'grimoire',
    name: 'Grimoire sans fin',
    effect:
      'Le premier sort préparé que le magicien lance à chaque vague ne dépense pas son emplacement.',
  },
  {
    id: 'gemme',
    name: 'Gemme insondable',
    effect: 'Le magicien commence chaque vague avec 1 point de focalisation de plus.',
  },
  {
    id: 'vent',
    name: 'Talonnières du vent',
    effect: 'La Vitesse du magicien augmente de 10 ft pendant les vagues.',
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
];

export function relicById(id: string): RelicDef | undefined {
  return RELICS.find((r) => r.id === id);
}

export function hasRelic(s: GameState, id: string): boolean {
  return !!s.survival?.relics?.includes(id);
}

/** Effets qui ne durent que la prochaine vague (conséquence d'un événement). */
export const BOONS = {
  renforces: 'Prochaine vague : un quart d’ennemis en plus',
  affaiblis: 'Prochaine vague : un cinquième d’ennemis en moins',
  effrayes: 'Prochaine vague : les ennemis arrivent effrayés 1',
  lents: 'Prochaine vague : les ennemis perdent 10 ft de Vitesse',
  benis: 'Prochaine vague : vos défenseurs ont 8 PV temporaires',
  brume: 'Prochaine vague : brume, tout est masqué à plus de 30 ft',
  fatigue: 'Prochaine vague : le magicien est fatigué',
  fendu: 'Prochaine vague : le cœur commence avec 20 PV de moins',
} as const;

export type BoonId = keyof typeof BOONS;

export function hasBoon(s: GameState, id: BoonId): boolean {
  return !!s.survival?.boons?.includes(id);
}
