/** Rogue Road : images et fiches des cartes, des objets uniques et des articles du marchand. */
import type { Find, GameState, RoadCard, RoadCardId, World } from '@jeu-iso/shared';
import {
  RARITY_NAMES,
  ROAD_CARD_FAMILIES,
  ROAD_CARD_TAGS,
  answersTo,
  cardsOf,
  findsOf,
  formatMoney,
  itemById,
  usersOf,
} from '@jeu-iso/shared';
import { h } from './dom.ts';
import { goodsIcon, paint } from './goods.ts';

/** Icônes provisoires, prises à d'autres objets en attendant les leurs. */
const CARD_ICONS: Readonly<Record<RoadCardId, string>> = {
  savon: 'renverser',
  prime: 'or',
  epaule: 'pousser',
  vive: 'relique-braise',
  baches: 'pacte-ecailles',
  renes: 'command',
  mesure: 'relique-cloche',
  carreaux: 'baliste-tir',
  ceinturons: 'bless',
  cuir: 'relique-pierre',
  planches: 'ouvrage-palissade',
  caisse: 'pieces',
  sifflet: 'relique-banniere',
  trainee: 'ignition',
  incendiaires: 'fireball',
  'coup-sec': 'slow',
  embardee: 'pacte-fievre',
  chemin: 'marcher',
  cliquet: 'recharger',
  prend: 'fear',
  personne: 'soigner',
  toles: 'bouclier',
  contrebande: 'ouvrage-baril',
  mord: 'pacte-lames',
  pied: 'relique-bottes',
  brule: 'relique-phenix',
  salve: 'ouvrage-baliste',
  ensemble: 'pacte-legion',
  serment: 'relique-sceau',
  coeur: 'pacte-coeur',
};

const FIND_ICONS: Readonly<Record<Find['id'], string>> = {
  nappe: 'web',
  cartes: 'parchemin',
  mangonneau: 'ouvrage-baril',
  montres: 'relique-sablier',
  tambour: 'relique-cloche',
  baguettes: 'command',
  chat: 'furtif',
  marmite: 'ouvrage-chaudron',
  tampon: 'relique-comptes',
  barriere: 'ouvrage-herse',
  masque: 'relique-masque',
  sermon: 'relique-grimoire',
};

export const roadCardIcon = (id: RoadCardId): HTMLElement => paint(CARD_ICONS[id]);
export const findIcon = (id: Find['id']): HTMLElement => paint(FIND_ICONS[id]);

/** « Wagons · Feu, Ordres ». */
export const cardKind = (x: RoadCard): string =>
  [ROAD_CARD_FAMILIES[x.family], x.tags.map((t) => ROAD_CARD_TAGS[t]).join(', ')]
    .filter(Boolean)
    .join(' · ');

/** Avec quelles cartes à vous elle marche. */
export function answersLine(s: GameState, x: RoadCard): HTMLElement | null {
  const list = answersTo(s, x);
  return list.length > 0
    ? h('small', { class: 'plus' }, `Répond à : ${list.map((k) => k.name).join(', ')}`)
    : null;
}

export const rarityName = (x: RoadCard): string => RARITY_NAMES[x.rarity];

/** À qui sert un article. */
export function servesLine(s: GameState, world: World, id: string): string {
  const names = usersOf(s, world, id).map((c) => c.name);
  const all = names.length >= 3 && !itemById(id).rune ? 'à tout le monde' : `à ${names.join(', ')}`;
  return `Sert ${all}.`;
}

/** Les descriptions viennent de la survie : ici, une vague est un combat. */
export const onRoad = (text: string): string =>
  text
    .replace(/une fois par vague/g, 'une fois par combat')
    .replace(/dix bombes par vague/gi, 'Dix bombes par combat')
    .replace(/par vague/g, 'par combat');

export const po = (n: number): string => formatMoney(Math.round(n * 100));

/** Rappel en plein combat : les noms, l'effet au survol. */
export function ownedLine(s: GameState): HTMLElement | null {
  const all = [...findsOf(s), ...cardsOf(s)];
  if (all.length === 0) return null;
  return h(
    'div',
    { class: 'rr-owned' },
    h('b', {}, 'Cartes et objets'),
    ' ',
    ...all.map((x) => h('span', { title: x.effect }, x.name)),
  );
}

/** Tout ce que l'on a gagné depuis le départ. */
export function ownedRows(s: GameState): HTMLElement[] {
  const finds = findsOf(s);
  const cards = [...cardsOf(s)].sort((a, b) => b.rarity - a.rarity);
  const row = (icon: HTMLElement, name: string, kind: string, text: string, rar = 0): HTMLElement =>
    h(
      'div',
      { class: `rr-good own r${rar}` },
      icon,
      h('span', {}, h('b', {}, name), kind ? h('i', {}, kind) : null, h('small', {}, text)),
    );
  return [
    ...(finds.length > 0
      ? [
          h('h3', {}, `Objets uniques (${finds.length})`),
          ...finds.map((x) => row(findIcon(x.id), x.name, '', x.effect, 3)),
        ]
      : []),
    ...(cards.length > 0
      ? [
          h('h3', {}, `Cartes (${cards.length})`),
          ...cards.map((x) =>
            row(
              roadCardIcon(x.id),
              x.name,
              `${rarityName(x)} · ${cardKind(x)}`,
              x.effect,
              x.rarity,
            ),
          ),
        ]
      : []),
    ...(finds.length + cards.length === 0
      ? [
          h(
            'p',
            { class: 'gp-hint' },
            'Rien encore. Une carte parmi les trois récompenses de chaque combat gagné, d’autres chez les marchands. Les objets uniques se prennent aux élites et aux boss.',
          ),
        ]
      : []),
  ];
}

export { goodsIcon };
