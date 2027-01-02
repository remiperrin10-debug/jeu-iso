/**
 * Rogue Riders : la fourche (demande de Rémi, 02/01/2027). Deux pistes côte à côte ; de chacune, on
 * sait ce qu'il y a en chemin, le combat qui suit, et les étals de la halte au bout. Au-dessus, où l'on
 * en est dans l'acte, et la nuit derrière. Tout y est vrai ; le reste se découvre sur place.
 */
import type { GameState, Pursuit, SignId, StallId, Stop, Way, World } from '@jeu-iso/shared';
import {
  ACTS,
  BEASTS,
  ELITES,
  FOOT_MAPS,
  LOOT_GOLD,
  PURSUITS,
  RIDER_TALES,
  SCENES,
  SIGNS,
  STALLS,
  STOPS,
  actOf,
  ahead,
  captiveOf,
  legOf,
  legsOf,
  roadEventById,
  sightOf,
  signsOfEvent,
  stageOf,
  stopAt,
  travelCost,
  travelProblem,
  trueName,
} from '@jeu-iso/shared';
import type { Concept } from './concepts.ts';
import { concept, conceptUrl } from './concepts.ts';
import { button, h } from './dom.ts';
import { landArt } from './landArt.ts';
import { LAND_ICONS, STOP_ICONS } from './landIcons.ts';
import { paintedHead } from './menuFrame.ts';
import { stallImg } from './stallPanels.ts';
import { purseRow } from './talkScenes.ts';

const SIGN_ICONS: Readonly<Record<SignId, Concept>> = {
  combat: 'combat',
  gens: 'gens',
  or: 'or',
  metal: 'pieces',
  braise: 'avance',
  repos: 'repos',
  objet: 'butin',
  voeu: 'courage',
  noir: 'danger',
  etal: 'marchand',
  pas: 'inconnu',
  quete: 'quete',
};

export const crans = (n: number): string => `${n} cran${n > 1 ? 's' : ''}`;

const pursuitAt = (x: Stop): Pursuit | undefined =>
  x.pursuit ? PURSUITS[stageOf(x.pursuit)] : undefined;

/** Ce que rapporte le combat, en plus du cadeau. */
function gainOf(p: Pursuit, act: 1 | 2 | 3): string {
  const scene = p.scene ? SCENES[p.scene] : undefined;
  const each = scene?.each
    ? `${scene.each.works} ferraille par ${scene.goal === 'rescue' ? 'personne sauvée' : 'caisse'}`
    : '';
  return [`${LOOT_GOLD[act]} po`, p.loot.works ? `${p.loot.works} ferraille` : '', each]
    .filter(Boolean)
    .join(', ');
}

export interface JourneyView {
  state: GameState;
  world: World;
  go: (to: number) => void;
  close: () => void;
  level: () => void;
}

/** Un étal au bout de la piste : son image, son nom, ce que l'on y fait. */
const stallChip = (id: StallId): HTMLElement =>
  h(
    'span',
    { class: `fk-stall${id === 'cadeau' ? ' gift' : ''}`, title: STALLS[id].text },
    stallImg(id),
    h('b', {}, STALLS[id].name),
  );

/** Ce qui attend en chemin. */
function wayRow(way: Way, act: 1 | 2 | 3): HTMLElement {
  const foot = way.foot ? FOOT_MAPS[way.foot] : undefined;
  const event = roadEventById(way.event);
  const [icon, name, text]: [string, string, string] = foot
    ? ['marcher', `À pied : ${foot.name}`, foot.summary]
    : way.kind === 'captif'
      ? [STOP_ICONS.captif, BEASTS[captiveOf(act).id].name, STOPS.captif.text]
      : way.kind === 'lieu'
        ? [LAND_ICONS[way.land], 'Une aventure', event?.walk?.omen ?? '']
        : [STOP_ICONS[way.kind], STOPS[way.kind].name, STOPS[way.kind].text];
  return h(
    'div',
    { class: 'fk-row' },
    h('img', { src: `images/icones/${icon}.webp`, alt: '' }),
    h(
      'span',
      {},
      h('i', {}, 'En chemin'),
      h('b', {}, name),
      h('small', {}, text),
      way.kind === 'lieu' && event
        ? h(
            'span',
            { class: 'jr-signs' },
            ...signsOfEvent(event)
              .slice(0, 3)
              .map((id) =>
                h(
                  'span',
                  { class: 'cpt' },
                  h('img', { src: conceptUrl(SIGN_ICONS[id]), alt: '' }),
                  SIGNS[id],
                ),
              ),
          )
        : null,
    ),
  );
}

const pips = (danger: number): HTMLElement =>
  h(
    'span',
    { class: 'pips', title: 'Danger' },
    ...[1, 2, 3].map((n) => h('i', { class: n <= danger ? 'on' : '' })),
  );
const DANGER = ['Tranquille', 'Un peu risqué', 'Risqué', 'Très risqué'];

function fightRow(x: Stop, act: 1 | 2 | 3): HTMLElement | null {
  const p = pursuitAt(x);
  if (!p) return null;
  const danger = Math.min(3, p.danger);
  const elite = x.elite ? ELITES[x.elite] : undefined;
  return h(
    'div',
    { class: 'fk-row' },
    h('img', { src: `images/icones/danger-${Math.max(1, danger)}.webp`, alt: '' }),
    h(
      'span',
      {},
      h(
        'i',
        {},
        p.scene
          ? 'Le combat, à l’arrêt'
          : p.hunt
            ? `La traque, ${p.rounds} rounds`
            : `La poursuite, ${p.rounds} rounds`,
        pips(danger),
        DANGER[danger] ?? '',
      ),
      h('b', {}, p.name),
      p.hunt ? h('em', { class: 'fk-hunt' }, 'C’est vous qui chassez') : null,
      h('small', {}, p.summary),
      elite
        ? h(
            'small',
            { class: 'jr-elite' },
            h('b', {}, `Élite : ${elite.name}. `),
            `${elite.rule} Vaincue, elle laisse une prise et un cadeau plus riche.`,
          )
        : null,
      x.quest
        ? h(
            'small',
            { class: 'jr-elite' },
            h('b', {}, `${RIDER_TALES[x.quest].quest.name}. `),
            RIDER_TALES[x.quest].quest.text,
          )
        : null,
      h(
        'small',
        { class: 'plus' },
        `À gagner : ${gainOf(p, act)}${p.hunt ? ', et un cadeau riche si vous prenez le char. S’il s’échappe, un petit cadeau.' : '.'}`,
      ),
    ),
  );
}

/** Où l'on en est : trois combats, le boss, et la nuit qui suit. */
function strip(s: GameState, hover?: Stop): HTMLElement {
  const trip = s.road?.trip;
  if (!trip) return h('div');
  const legs = legsOf(trip);
  const leg = hover ? hover.leg : legOf(trip);
  const lead = hover ? Math.max(0, trip.lead - travelCost(s, hover).lead) : trip.lead;
  // De l'est (100 %) à l'ouest (0) ; un cran vaut un peu moins d'une demi-étape.
  const at = (n: number): number => 88 - (n * 78) / legs;
  const night = Math.min(97, at(leg) + 2 + lead * 5.4);
  const act = actOf(trip);
  return h(
    'div',
    { class: 'fk-strip' },
    h('span', { class: 'fk-night', style: `left:${night}%` }, h('small', {}, 'La nuit')),
    h('span', { class: 'fk-way' }),
    ...Array.from({ length: legs }, (_, i) => {
      const n = i + 1;
      const done = trip.stops.find((x) => x.leg === n && trip.path.includes(x.id));
      const boss = n === legs;
      const p = done ? pursuitAt(done) : undefined;
      return h(
        'span',
        {
          class: `fk-node${done ? ' done' : ''}${boss ? ' boss' : ''}${n === legOf(trip) + 1 ? ' next' : ''}`,
          style: `left:${at(n)}%`,
          title: boss ? ACTS[act].end.name : (p?.name ?? `Combat ${n}`),
        },
        boss ? '♛' : `${n}`,
      );
    }),
    h(
      'span',
      { class: 'fk-here', style: `left:${at(legOf(trip))}%`, title: 'Le convoi' },
      h('img', { src: 'images/icones/c-convoi.webp', alt: '' }),
    ),
  );
}

/** Une piste. */
function track(v: JourneyView, x: Stop, redraw: (to?: Stop) => void): HTMLElement {
  const s = v.state;
  const trip = s.road?.trip;
  const act = actOf(trip);
  const cost = travelCost(s, x);
  const left = (trip?.lead ?? 0) - cost.lead;
  const why = travelProblem(s, x.id);
  const boss = x.kind === 'col';
  const stalls: StallId[] = x.stalls ? ['cadeau', ...x.stalls] : [];
  const p = pursuitAt(x);
  const el = h(
    'div',
    {
      class: `fk-track${left <= 0 ? ' dark' : ''}${x.elite ? ' elite' : ''}${boss ? ' boss' : ''}`,
    },
    h(
      'div',
      { class: 'fk-view' },
      landArt(x.land ?? 'piste', act),
      h('b', {}, x.elite ? '♛ ' : '', trip ? trueName(trip, x) : ''),
    ),
    h(
      'div',
      { class: 'fk-info' },
      boss ? h('p', { class: 'jr-omen' }, ACTS[act].end.text) : null,
      x.way ? wayRow(x.way, act) : null,
      p ? fightRow(x, act) : h('p', { class: 'jr-omen' }, x.omen ?? STOPS[x.kind].text),
      stalls.length > 0
        ? h(
            'div',
            { class: 'fk-end' },
            h('i', {}, boss ? 'Après lui, l’entracte' : 'Au bout, la halte'),
            h('div', { class: 'fk-stalls' }, ...stalls.map(stallChip)),
          )
        : null,
    ),
    h(
      'div',
      { class: 'fk-go' },
      concept('avance', `−${cost.lead}`),
      left <= 0
        ? h('small', { class: 'moins' }, 'La nuit vous rattrape en chemin.')
        : h('small', {}, `Il restera ${crans(left)} d’avance.`),
      button(boss ? 'Y aller' : 'Prendre cette piste', () => v.go(x.id), {
        primary: true,
        disabled: why ?? false,
        ...(why ? { title: why } : {}),
      }),
    ),
  );
  el.addEventListener('mouseenter', () => redraw(x));
  el.addEventListener('mouseleave', () => redraw());
  return el;
}

/** La cartographe voit une fourche plus loin. */
function further(s: GameState, next: readonly Stop[]): HTMLElement | null {
  const trip = s.road?.trip;
  if (!trip || sightOf(s) < 2) return null;
  const ids = new Set(next.flatMap((x) => x.next));
  const list = [...ids].flatMap((id) => stopAt(trip, id) ?? []);
  if (list.length === 0) return null;
  return h(
    'p',
    { class: 'fk-far' },
    h('b', {}, 'Plus loin : '),
    ...list.map((x, i) =>
      h(
        'span',
        {},
        `${i > 0 ? ' ou ' : ''}${trueName(trip, x)}`,
        ...(x.stalls ?? []).map(stallImg),
      ),
    ),
  );
}

export function journeyPanel(v: JourneyView): HTMLElement[] {
  const s = v.state;
  const trip = s.road?.trip;
  if (!trip) return [];
  const next = [...ahead(trip)].sort((a, b) => a.lane - b.lane);
  const act = actOf(trip);
  let bar = strip(s);
  const redraw = (to?: Stop): void => {
    const fresh = strip(s, to);
    bar.replaceWith(fresh);
    bar = fresh;
  };
  const level = s.survival?.pendingLevel;
  return [
    paintedHead(
      'carte',
      next.length > 1 ? 'Deux pistes' : 'La Route',
      `Acte ${'I'.repeat(act)}, ${ACTS[act].name}${s.road?.degree ? `, degré ${s.road.degree}` : ''}`,
    ),
    h(
      'div',
      { class: 'gp-body fk-body' },
      bar,
      level
        ? h(
            'p',
            { class: 'jr-level' },
            `Votre Capitaine passe au niveau ${level}. `,
            button('Choisir', v.level, { primary: true }),
          )
        : null,
      h('div', { class: 'fk-tracks' }, ...next.map((x) => track(v, x, redraw))),
      further(s, next),
    ),
    h('div', { class: 'gp-foot' }, purseRow(s), button('Retour au convoi', v.close)),
  ];
}
