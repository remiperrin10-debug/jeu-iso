/** Les lois d'Ismérie : ce qu'une prédiction juste donne jusqu'à la fin de la run, et son revers. */
import type { HeroSpec } from './hero.ts';

export type LawId =
  | 'chair'
  | 'peau'
  | 'verbe'
  | 'feu'
  | 'volonte'
  | 'jambes'
  | 'bourse'
  | 'coeur'
  | 'rang'
  | 'pieces'
  | 'fleau'
  | 'compagnie';

export interface LawDef {
  id: LawId;
  name: string;
  /** Ce qu'elle donne, et ce que donne son revers. */
  good: string;
  bad: string;
  up: number;
  down: number;
  /** Combien de fois elle peut s'écrire, revers compris. */
  most: number;
}

export const LAWS: readonly LawDef[] = [
  {
    id: 'chair',
    name: 'Loi de la chair',
    good: '+6 PV au maximum',
    bad: '−5 PV au maximum',
    up: 6,
    down: 5,
    most: 5,
  },
  {
    id: 'peau',
    name: 'Loi de la peau',
    good: '+1 à la CA',
    bad: '−1 à la CA',
    up: 1,
    down: 1,
    most: 3,
  },
  {
    id: 'verbe',
    name: 'Loi du verbe',
    good: '+1 au DD et à l’attaque de ses sorts',
    bad: '−1 au DD et à l’attaque de ses sorts',
    up: 1,
    down: 1,
    most: 2,
  },
  {
    id: 'feu',
    name: 'Loi du feu',
    good: '+2 aux dégâts de ses sorts',
    bad: '−1 aux dégâts de ses sorts',
    up: 2,
    down: 1,
    most: 4,
  },
  {
    id: 'volonte',
    name: 'Loi du refus',
    good: '+1 à toutes ses sauvegardes',
    bad: '−1 à toutes ses sauvegardes',
    up: 1,
    down: 1,
    most: 3,
  },
  {
    id: 'jambes',
    name: 'Loi du départ',
    good: '+5 ft de Vitesse',
    bad: '−5 ft de Vitesse',
    up: 5,
    down: 5,
    most: 3,
  },
  {
    id: 'bourse',
    name: 'Loi de l’aumône',
    good: '+10 po après chaque vague',
    bad: '−8 po après chaque vague',
    up: 10,
    down: 8,
    most: 4,
  },
  {
    id: 'coeur',
    name: 'Loi du cœur',
    good: 'le cœur commence chaque vague avec 12 PV temporaires',
    bad: 'le cœur perd 4 PV au début de chaque vague',
    up: 12,
    down: 4,
    most: 4,
  },
  {
    id: 'rang',
    name: 'Loi des humbles',
    good: 'vos gardes ont +1 à l’attaque et aux dégâts',
    bad: 'vos gardes ont −1 à l’attaque et aux dégâts',
    up: 1,
    down: 1,
    most: 2,
  },
  {
    id: 'pieces',
    name: 'Loi de la pierre',
    good: '+1 pièce de construction après chaque vague',
    bad: '−1 pièce de construction après chaque vague',
    up: 1,
    down: 1,
    most: 3,
  },
  {
    id: 'fleau',
    name: 'Loi du fléau',
    good: 'chaque ennemi arrive avec 3 PV de moins',
    bad: 'chaque ennemi arrive avec 2 PV temporaires',
    up: 3,
    down: 2,
    most: 4,
  },
  {
    id: 'compagnie',
    name: 'Loi du nombre',
    good: 'vos défenseurs commencent chaque vague avec 5 PV temporaires',
    bad: 'vos défenseurs perdent 2 PV au début de chaque vague',
    up: 5,
    down: 2,
    most: 3,
  },
];

export const lawById = (id: string): LawDef | undefined => LAWS.find((l) => l.id === id);

/** Loi écrite : juste, ou son revers. */
export interface Law {
  id: LawId;
  good: boolean;
}

/** Ce que vaut une loi pour cette run : les justes moins les revers (la grande menteuse : double). */
export function lawValue(spec: HeroSpec | undefined, id: LawId): number {
  const def = lawById(id);
  if (!def || !spec?.laws?.length) return 0;
  const each = spec.variant === 'a' ? 2 : 1;
  const n = (good: boolean): number =>
    (spec.laws ?? []).filter((l) => l.id === id && l.good === good).length;
  return each * (n(true) * def.up - n(false) * def.down);
}
