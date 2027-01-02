/** Carte de combattant en quatre chiffres et une capacité : renforts à engager ou à entraîner. */
import type { CreatureTemplate } from '@jeu-iso/shared';
import { weaponById } from '@jeu-iso/shared';
import { h } from './dom.ts';
import { HOW_TO_PLAY } from './playTips.ts';

/** Ce qui fait la valeur de chaque renfort, en une ligne. */
const KEY_ABILITY: Readonly<Record<string, string>> = {
  kael: 'Frappe réactive : il frappe qui bouge ou tire à côté de lui',
  lyra: 'Tir du chasseur : deux flèches pour une action, à 100 ft',
  bram: 'Rage et Charge soudaine : deux Marcher et une Frappe pour 2 actions',
  sora: 'Attaque sournoise : des dés de plus sur une cible prise au dépourvu',
  isaure: 'Guérison à distance, et des soins pour toute la ligne',
  elio: 'Hymne de courage : +1 à l’attaque et aux dégâts de tous',
  ysolde: 'Explosion sonore sur tout un pont, et un mort-vivant convoqué à ses côtés',
  maelys: 'Posture à bout portant : +2 dégâts à 60 ft. Deux flèches d’un coup au niveau 4',
  aldis: 'Un coup sur un allié à 15 ft : elle en retire 5 dégâts ou plus, et rend le coup',
  aubin: 'Déluge de coups : deux attaques pour une action. Le plus rapide de tous',
  orme: 'Déferlante de tempête et sorts d’orage, à l’abri d’un bouclier ; toute la liste primale',
  zelie: 'Dix bombes par combat, puis des fioles sans fin. Même ratées, elles éclaboussent',
  lucien: 'Lame et carreau : un coup d’épée et un tir pour 2 actions, et l’attaque sournoise',
  valere: 'Une feinte lui donne du panache ; sa botte le dépense pour 2d6 dégâts de plus',
  garance: 'Une lance à 10 ft, des représailles, et Tocsin, son cheval',
  torvald: 'Rage : ses javelots et ses lances font mal de loin comme de près',
};

const signed = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export interface FourStats {
  hp: number;
  ac: number;
  /** « +12 » ou « DD 20 ». */
  hit: string;
  hitLabel: string;
  /** « 2d8+4 » ; vide pour un lanceur de sorts. */
  damage: string;
}

/** `striking` : dés de plus de l'arme portée (rune de frappe), que le profil ignore. */
export function fourStats(t: CreatureTemplate, striking = 0): FourStats {
  const sc = t.spellcasting;
  const best = [...t.attacks].sort((a, b) => b.bonus - a.bonus)[0];
  const w = best ? weaponById(best.weaponId) : undefined;
  if (sc && (!best || sc.dc >= 10 + best.bonus))
    return { hp: t.hpMax, ac: t.ac, hit: `${sc.dc}`, hitLabel: 'DD', damage: signed(sc.attack) };
  return {
    hp: t.hpMax,
    ac: t.ac,
    hit: best ? signed(best.bonus) : '—',
    hitLabel: 'Attaque',
    damage:
      best && w
        ? `${1 + Math.max(best.striking ?? 0, striking)}d${w.die}${best.damageBonus ? signed(best.damageBonus) : ''}`
        : '—',
  };
}

/** « 45 PV · CA 20 · +12 · 1d12+4 », pour une liste. */
export function fourStatsText(t: CreatureTemplate): string {
  const x = fourStats(t);
  return `${x.hp} PV · CA ${x.ac} · ${x.hitLabel === 'DD' ? `DD ${x.hit}` : `${x.hit} · ${x.damage}`}`;
}

/** `next` : le profil au niveau suivant, montré à côté (entraînement). */
export function statCard(id: string, t: CreatureTemplate, next?: CreatureTemplate): HTMLElement {
  const a = fourStats(t);
  const b = next ? fourStats(next) : null;
  const cell = (label: string, now: string | number, then?: string | number): HTMLElement =>
    h(
      'span',
      { class: then !== undefined && then !== now ? 'up' : '' },
      h('i', {}, label),
      h('b', {}, then !== undefined && then !== now ? `${now} → ${then}` : `${now}`),
    );
  const spell = a.hitLabel === 'DD';
  return h(
    'span',
    { class: 'st-card' },
    h(
      'span',
      { class: 'st-four' },
      cell('PV', a.hp, b?.hp),
      cell('CA', a.ac, b?.ac),
      cell(spell ? 'DD sorts' : 'Attaque', a.hit, b?.hit),
      cell(spell ? 'Att. sort' : 'Dégâts', a.damage, b?.damage),
    ),
    KEY_ABILITY[id] ? h('span', { class: 'st-key' }, KEY_ABILITY[id]) : null,
  );
}

/** Ce que chaque recrue sait faire sur un convoi (Rogue Riders). */
const ROAD_KNACK: Readonly<Record<string, string>> = {
  kael: 'Au bord du convoi, il frappe quiconque aborde à côté de lui',
  lyra: 'De loin, elle abat les conducteurs : sans eux, un char quitte la route',
  bram: 'Il Pousse : au bord, un ennemi finit sous les roues',
  sora: 'Elle saute de char en char et se rattrape presque toujours',
  isaure: 'Elle soigne d’un wagon à l’autre',
  elio: 'Son hymne couvre tout un wagon, et il parle bien aux barrages',
  ysolde: 'Ses sorts de zone vident le pont d’un char',
  maelys: 'Ses flèches atteignent les chars encore au large',
  aldis: 'Postée près du pilote, elle prend les coups pour lui',
  aubin: 'Il traverse le convoi en une action, et se rattrape presque toujours',
  orme: 'Ses sorts d’orage balaient un char entier, et il soigne',
  zelie: 'Ses bombes éclaboussent tout un pont',
  lucien: 'Il saute de char en char, une lame d’une main, l’arbalète de l’autre',
  valere: 'Il passe de char en char sans tomber, et cherche les capitaines',
  garance: 'En selle, elle se faufile entre les chars et charge leur conducteur',
  torvald: 'Ses javelots touchent les conducteurs, sa Rage s’occupe du reste',
};

/** Rogue Riders : une recrue, ses quatre chiffres, sa capacité, et ce qu'elle vaut à bord. */
export const recruitCard = (id: string, name: string, t: CreatureTemplate): HTMLElement =>
  h(
    'span',
    { class: 'rr-hire' },
    h('b', {}, name),
    statCard(id, t),
    ROAD_KNACK[id]
      ? h(
          'small',
          { class: 'plus' },
          `Sur un convoi : ${ROAD_KNACK[id].charAt(0).toLowerCase()}${ROAD_KNACK[id].slice(1)}.`,
        )
      : null,
    HOW_TO_PLAY[id]
      ? h('small', { class: 'conseil' }, h('b', {}, 'Comment le jouer. '), HOW_TO_PLAY[id])
      : null,
  );
