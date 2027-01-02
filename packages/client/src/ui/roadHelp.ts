/** Rogue Riders : l'aide en six images. Chaque dessin est une vue de dessus du convoi. */
import { h } from './dom.ts';

const NS = 'http://www.w3.org/2000/svg';
type Shape = readonly [string, Readonly<Record<string, string | number>>, string?];

const draw = (shapes: readonly Shape[]): SVGElement => {
  const root = document.createElementNS(NS, 'svg');
  root.setAttribute('viewBox', '0 0 240 120');
  for (const [tag, attrs, text] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== undefined) el.textContent = text;
    root.append(el);
  }
  return root;
};

const WOOD = '#8a6236';
const FOE = '#b8403a';
const OURS = '#6fa8dc';
const GOLD = '#f3d68c';
const road: Shape = ['rect', { x: 0, y: 0, width: 240, height: 120, fill: '#2b2119' }];
const box = (x: number, y: number, w: number, tall: number, fill: string): Shape => [
  'rect',
  { x, y, width: w, height: tall, rx: 3, fill, stroke: '#120b06', 'stroke-width': 1.5 },
];
const dot = (x: number, y: number, fill: string, r = 5): Shape => [
  'circle',
  { cx: x, cy: y, r, fill, stroke: '#120b06', 'stroke-width': 1.5 },
];
const line = (d: string, color = GOLD, dash = ''): Shape => [
  'path',
  { d, fill: 'none', stroke: color, 'stroke-width': 3, 'stroke-dasharray': dash },
];
const tip = (x: number, y: number, dx: number, dy: number, color = GOLD): Shape => {
  const p = [
    [x + dx * 9, y + dy * 9],
    [x + dy * 6, y - dx * 6],
    [x - dy * 6, y + dx * 6],
  ];
  return ['path', { d: `M ${p.map((q) => q.join(' ')).join(' L ')} Z`, fill: color }];
};
const word = (x: number, y: number, text: string, fill = '#ecdfc4', size = 12): Shape => [
  'text',
  { x, y, fill, 'font-size': size, 'font-weight': 700, 'text-anchor': 'middle' },
  text,
];
/** Grand-Mère à gauche, trois wagons derrière. */
const convoy: readonly Shape[] = [
  ['ellipse', { cx: 26, cy: 60, rx: 18, ry: 13, fill: '#a99a82', stroke: '#120b06' }],
  box(52, 47, 40, 26, WOOD),
  box(96, 47, 40, 26, WOOD),
  box(140, 47, 40, 26, WOOD),
];

const CARDS: readonly { title: string; text: string; art: readonly Shape[] }[] = [
  {
    title: '1. Passer, pas tout tuer',
    text: 'Une poursuite dure un nombre de rounds. Tenez jusqu’au bout, avec Grand-Mère debout et votre Capitaine à bord : vous êtes passés. Dans une traque, c’est l’inverse : rattrapez la proie, montez à bord, mettez son conducteur hors de combat.',
    art: [
      road,
      ...convoy,
      line('M 20 100 H 200', GOLD, '7 5'),
      tip(12, 100, -1, 0),
      word(120, 20, 'round 3 sur 8'),
    ],
  },
  {
    title: '2. Les rênes',
    text: 'Au début du round, vous choisissez l’ordre du pilote. Il réussit toujours : faible, normal ou fort, selon le pilote. Le même ordre deux rounds de suite faiblit ; freiner et galoper comptent ensemble. Le pilote est sur le dos de Grand-Mère : personne ne peut le viser, mais c’est elle qui prend les coups. Galoper fait monter l’allure, freiner la fait baisser : plus on va vite, plus les jets de la route sont durs, et plus les chocs font mal, pour tout le monde.',
    art: [
      road,
      ...convoy,
      dot(47, 60, OURS, 6),
      line('M 47 48 V 26'),
      tip(47, 24, 0, -1),
      word(150, 24, 'freiner · galoper · embardée'),
      box(98, 92, 34, 16, FOE),
      line('M 138 100 H 168'),
      tip(168, 100, 1, 0),
    ],
  },
  {
    title: '3. Les chars annoncent',
    text: 'Chaque char dit ce qu’il fera au prochain round : se coller, heurter, jeter ses planches. Il le fera là où il se trouve à ce moment-là. Sans conducteur, il quitte la route.',
    art: [
      road,
      ...convoy,
      box(98, 90, 34, 18, FOE),
      dot(104, 99, '#ffd0c8', 4),
      line('M 115 88 V 80'),
      tip(115, 80, 0, -1),
      word(190, 104, '« se colle »', '#ffb3ab'),
    ],
  },
  {
    title: '4. Le vide',
    text: 'Pousser, renverser au bord, une embardée : qui bascule sur la route est perdu pour le combat. Un point d’héroïsme rattrape un des vôtres à l’arrière, s’il est conscient. À 0 PV, le Capitaine est inconscient et stable, sans jet ; pendant un combat, aucun sort ne soigne l’équipe, seuls les élixirs le font ; un Rider est hors de combat jusqu’à la halte. Chaque chute à 0 PV, du Capitaine ou d’un Rider, coûte −1 à tout et 20 % de PV maximum jusqu’à ce qu’un soigneur s’en occupe ; un garde ne revient pas.',
    art: [
      road,
      ...convoy,
      dot(112, 54, OURS, 6),
      dot(112, 42, FOE, 6),
      line('M 112 36 V 18', '#ff8a6a', '4 4'),
      tip(112, 16, 0, -1, '#ff8a6a'),
      word(186, 22, 'chute !', '#ff8a6a'),
    ],
  },
  {
    title: '5. La nuit derrière',
    text: 'Un acte : trois combats, puis le boss. Avant chacun, deux pistes côte à côte : vous savez le combat, ce qu’il y a en chemin, et les étals de la halte au bout. Une piste coûte 1 cran d’avance, 2 s’il y a un lieu en chemin ; fouiller ou se reposer, 1 aussi. À zéro, la nuit vous rattrape : il faut l’affronter, ou lui laisser votre wagon le plus solide.',
    art: [
      road,
      ...convoy,
      ['rect', { x: 172, y: 0, width: 68, height: 120, fill: '#07080f', opacity: 0.86 }],
      line('M 172 0 V 120', '#8ea2e8', '6 5'),
      line('M 232 60 H 196', '#8ea2e8'),
      tip(196, 60, -1, 0, '#8ea2e8'),
    ],
  },
  {
    title: '6. La halte',
    text: 'Un cadeau, toujours, puis les deux étals de votre piste. La ferraille ne se dépense qu’à l’atelier ; tout le reste se paie en or. Les fioles sont à tout le monde : un clic, une personne. En combat, 2 actions. Un Rider tombé reste affaibli jusqu’au soigneur. Une rune se grave depuis le sac (I).',
    art: [
      road,
      ...convoy,
      ['path', { d: 'M 70 112 L 92 84 L 114 112 Z', fill: '#6d5a3a', stroke: '#120b06' }],
      dot(140, 100, '#ff9a4a', 7),
      dot(140, 100, '#ffd98a', 3.5),
      word(192, 104, 'deux étals, un cadeau'),
    ],
  },
];

export const ROAD_KEYS: readonly (readonly [string, string])[] = [
  ['1 à 8', 'l’ordre du pilote, quand sa fenêtre est ouverte'],
  ['G', 'parler à Grand-Mère, ou prendre les rênes'],
  ['E', 'le grand geste du Capitaine (le moulinet)'],
  ['R', 'se relever'],
  ['V', 'la baliste : tirer, recharger'],
  ['X', 'siffler une créature libérée'],
  ['H', 'verser l’huile, à côté d’un chaudron'],
];

export const roadHelp = (): HTMLElement =>
  h(
    'div',
    { class: 'rh-cards' },
    ...CARDS.map((c) =>
      h('div', { class: 'rh-card' }, draw(c.art), h('b', {}, c.title), h('p', {}, c.text)),
    ),
  );
