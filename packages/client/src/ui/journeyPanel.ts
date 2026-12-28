/**
 * Rogue Riders, lot 3 : la carte de la Route. On va vers l'ouest (la gauche), la nuit vient de l'est.
 * Lot C : des lieux que l'on voit, on ne connaît que le paysage, une phrase, deux ou trois indices
 * (l'un peut être faux) et un danger estimé. Seul le boss est certain. Observer l'horizon fait le tri.
 */
import type {
  GameState,
  LandId,
  Pursuit,
  SceneId,
  SignId,
  Stop,
  StopKind,
  World,
} from '@jeu-iso/shared';
import {
  ACTS,
  actOf,
  BEASTS,
  ELITES,
  captiveOf,
  DAWN_LEAD,
  DROP_LEAD,
  FOOT_MAPS,
  LEGS,
  LOOT_GOLD,
  CHECK_NAMES,
  ROAD_LANDS,
  SCOUT_DC,
  SIGNS,
  goldOwned,
  PURSUITS,
  SCENES,
  STOPS,
  ahead,
  degreeChances,
  eventBonus,
  fightKnown,
  legOf,
  roadEventById,
  scoutProblem,
  signsShown,
  speakersOf,
  stageOf,
  stopAt,
  travelCost,
  travelProblem,
  trueName,
  wagonsOf,
} from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import { button, h, portraitImg } from './dom.ts';
import { paintedHead } from './menuFrame.ts';
import { landArt } from './landArt.ts';

const NS = 'http://www.w3.org/2000/svg';
const W = 1000;
const H = 330;

function svg(
  tag: string,
  attrs: Record<string, string | number> = {},
  ...children: (SVGElement | string)[]
): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

export const STOP_ICONS: Readonly<Record<StopKind, string>> = {
  chasse: 'danger-1',
  arret: 'porte',
  pied: 'marcher',
  marchand: 'or',
  gisement: 'relique-braise',
  epave: 'pacte-outils',
  abri: 'abri',
  autel: 'pacte-dette',
  captif: 'summonAnimal',
  lieu: 'pacte-route',
  col: 'danger-3',
};
/** Un paysage, tant qu'on ne sait pas ce qu'il cache. */
export const LAND_ICONS: Readonly<Record<LandId, string>> = {
  piste: 'pas',
  borne: 'pacte-page',
  camp: 'relique-banniere',
  puits: 'pacte-source',
  ruine: 'pacte-route',
  os: 'relique-crane',
  epave: 'pacte-outils',
  noir: 'pacte-nuit',
};
const SIGN_ICONS: Readonly<Record<SignId, string>> = {
  combat: 'frapper',
  gens: 'pacte-avant-garde',
  or: 'or',
  metal: 'pieces',
  braise: 'relique-braise',
  repos: 'abri',
  objet: 'objet',
  voeu: 'pacte-dette',
  noir: 'pacte-voiles',
  etal: 'sac',
  pas: 'marcher',
};
/** Rencontres à l'arrêt. */
const SITE_ICONS: Readonly<Record<SceneId, string>> = {
  gue: 'pacte-source',
  pillards: 'reparer',
  barrage: 'ouvrage-herse',
  sauvetage: 'infirmerie',
  defile: 'escalader',
  pillage: 'sac',
  veillee: 'light',
};
const legX = (leg: number): number => 938 - leg * 122;
const spotOf = (x: Stop): [number, number] => [legX(x.leg), 150 + x.lane * 96];
/** Où en est la nuit : tant de crans derrière le convoi. */
const nightX = (leg: number, lead: number): number => legX(leg) + 34 + lead * 40;

export const crans = (n: number): string => `${n} cran${n > 1 ? 's' : ''}`;
/** Ce que rapporte une rencontre à l'arrêt. */
function siteGain(p: Pursuit): string {
  const scene = p.scene ? SCENES[p.scene] : undefined;
  const what = (n: { works: number; fuel: number }): string =>
    [n.works ? `${n.works} pièce${n.works > 1 ? 's' : ''}` : '', n.fuel ? `${n.fuel} braise` : '']
      .filter(Boolean)
      .join(', ');
  const each = scene?.each
    ? `${what(scene.each)} par ${scene.goal === 'rescue' ? 'personne sauvée' : 'caisse'}`
    : '';
  return `À l’arrêt, autour du convoi. À gagner : ${[what(p.loot), each].filter(Boolean).join(', plus ')}.`;
}

const pursuitAt = (x: Stop) => (x.pursuit ? PURSUITS[stageOf(x.pursuit)] : undefined);

export interface JourneyView {
  state: GameState;
  world: World;
  /** Observer l'horizon. */
  scout: (who: string) => void;
  go: (to: number) => void;
  close: () => void;
  level: () => void;
}

export function journeyPanel(v: JourneyView): HTMLElement[] {
  const s = v.state;
  const trip = s.road?.trip;
  if (!trip) return [];
  const next = ahead(trip);
  const go = new Set(next.map((x) => x.id));
  const leg = legOf(trip);
  const act = actOf(trip);
  const spots = new Map<number, SVGElement>();
  const night = svg('g', { class: 'night' });
  /** La nuit telle qu'elle est, ou telle qu'elle serait après ce trajet. */
  const drawNight = (to?: Stop): void => {
    const lead = to ? Math.max(0, trip.lead - travelCost(s, to).lead) : trip.lead;
    const x = nightX(to ? to.leg : leg, lead);
    night.replaceChildren(
      // Bien plus grande que la carte : elle déborde sur tout le fond peint, et s'estompe en haut et en bas.
      svg('rect', {
        x,
        y: -H,
        width: Math.max(0, W - x) + 1200,
        height: H * 3,
        fill: 'url(#jr-night)',
        mask: 'url(#jr-fade)',
      }),
    );
    if (x < W - 60)
      night.append(svg('text', { class: 'night-name', x: x + 40, y: H - 14 }, 'La nuit'));
    for (const [id, el] of spots) el.classList.toggle('on', id === to?.id);
  };

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'jr-map' });
  root.innerHTML = `<defs>
    <linearGradient id="jr-fall" x1="0" x2="0" y1="0" y2="1"><stop offset=".2" stop-color="#000"/><stop offset=".34" stop-color="#fff"/><stop offset=".66" stop-color="#fff"/><stop offset=".95" stop-color="#000"/></linearGradient>
    <mask id="jr-fade" maskUnits="userSpaceOnUse" x="-100" y="${-H}" width="${W + 1400}" height="${H * 3}"><rect x="-100" y="${-H}" width="${W + 1400}" height="${H * 3}" fill="url(#jr-fall)"/></mask>
    <linearGradient id="jr-night" gradientUnits="objectBoundingBox" x1="0" x2="1"><stop offset="0" stop-color="#0b0d18" stop-opacity="0"/><stop offset=".08" stop-color="#0b0d18" stop-opacity=".82"/><stop offset="1" stop-color="#07080f"/></linearGradient>
    <clipPath id="jr-disc"><circle r="21"/></clipPath></defs>`;
  root.append(
    svg('text', { class: 'side', x: 14, y: 22 }, '← l’ouest, le jour'),
    svg('text', { class: 'side end', x: W - 14, y: 22 }, 'l’est, d’où vient la nuit'),
  );
  for (const a of trip.stops)
    for (const id of a.next) {
      const b = stopAt(trip, id);
      if (!b) continue;
      const [x1, y1] = spotOf(a);
      const [x2, y2] = spotOf(b);
      const walked = trip.path.includes(a.id) && trip.path.includes(b.id);
      const open = a.id === trip.at;
      root.append(
        svg('path', {
          class: `road${walked ? ' walked' : ''}${open ? ' open' : ''}`,
          d: `M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`,
        }),
      );
    }
  if (trip.at === null)
    for (const b of next) {
      const [x2, y2] = spotOf(b);
      const x1 = legX(0);
      root.append(
        svg('path', {
          class: 'road open',
          d: `M ${x1} 150 C ${(x1 + x2) / 2} 150 ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`,
        }),
      );
    }
  for (const x of trip.stops) {
    const walked = trip.path.includes(x.id);
    // Vu de près, ou très bien observé : on sait. Sinon, un paysage.
    const known = walked || x.kind === 'col' || x.clear === 2;
    const land = x.land ?? 'piste';
    const [px, py] = spotOf(x);
    const past = x.leg <= leg && !walked;
    const p = pursuitAt(x);
    const g = svg('g', {
      class: `spot${go.has(x.id) ? ` go d${x.danger ?? 0}` : ''}${past ? ' past' : ''}${known ? '' : ' rumor'}`,
      transform: `translate(${px} ${py})`,
    });
    const icon = !known
      ? LAND_ICONS[land]
      : p?.scene
        ? SITE_ICONS[p.scene]
        : p
          ? `danger-${Math.min(3, p.danger)}`
          : x.kind === 'lieu'
            ? LAND_ICONS[land]
            : STOP_ICONS[x.kind];
    g.append(
      svg('title', {}, known ? trueName(trip, x) : (x.omen ?? ROAD_LANDS[land].far)),
      svg('circle', { class: 'ring', r: 24 }),
      svg('image', {
        href: `images/icones/${icon}.webp`,
        x: -21,
        y: -21,
        width: 42,
        height: 42,
        'clip-path': 'url(#jr-disc)',
      }),
      svg('text', { class: 'name', y: 42 }, known ? trueName(trip, x) : ROAD_LANDS[land].name),
    );
    if (x.crown && (go.has(x.id) || x.signs))
      g.append(
        svg('path', {
          class: 'crown',
          d: 'M -13 -26 l 0 -13 l 7 6 l 6 -10 l 6 10 l 7 -6 l 0 13 Z',
        }),
      );
    if (go.has(x.id)) {
      g.addEventListener('mouseenter', () => drawNight(x));
      g.addEventListener('mouseleave', () => drawNight());
      g.addEventListener('click', () => v.go(x.id));
      spots.set(x.id, g);
    }
    root.append(g);
  }
  const here = stopAt(trip, trip.at);
  const [hx, hy] = here ? spotOf(here) : [legX(0), 150];
  root.append(
    night,
    svg(
      'g',
      { class: 'token', transform: `translate(${hx} ${hy - 26})` },
      svg('path', { d: 'M 0 0 l -9 -14 h 18 Z' }),
    ),
  );
  drawNight();

  const signRow = (x: Stop): HTMLElement =>
    h(
      'div',
      { class: 'jr-signs' },
      ...signsShown(x).map((id) =>
        h(
          'span',
          {},
          h('img', { src: `images/icones/${SIGN_ICONS[id]}.webp`, alt: '' }),
          SIGNS[id],
        ),
      ),
    );
  /** Ce que l'on sait pour de bon : le boss, ou un lieu très bien observé. */
  const sure = (x: Stop): HTMLElement[] => {
    const p = pursuitAt(x);
    const tale = roadEventById(x.event)?.name;
    const foot = x.foot ? FOOT_MAPS[x.foot] : undefined;
    const text = p
      ? p.summary
      : x.kind === 'captif'
        ? `${BEASTS[captiveOf(act).id].name}. ${STOPS.captif.text}`
        : (foot?.summary ?? STOPS[x.kind].text);
    return [
      ...(x.kind === 'lieu'
        ? [h('p', { class: 'jr-omen' }, x.omen ?? ''), signRow(x)]
        : [h('small', {}, text)]),
      ...(tale && x.kind !== 'lieu' && x.kind !== 'captif'
        ? [
            h(
              'small',
              { class: 'jr-elite' },
              h('b', {}, 'Il s’y passe quelque chose : '),
              `${tale}.`,
            ),
          ]
        : []),
      ...(x.elite
        ? [
            h(
              'small',
              { class: 'jr-elite' },
              h('b', {}, `Élite : ${ELITES[x.elite].name}. `),
              `${ELITES[x.elite].rule} Au bout, une prise à choisir en plus.`,
            ),
          ]
        : []),
      ...(p && x.kind !== 'col'
        ? [
            h(
              'small',
              { class: 'plus' },
              p.scene
                ? siteGain(p)
                : `${p.rounds} rounds. Au bout : ${LOOT_GOLD[act]} po, ${p.loot.works} pièces, ${p.loot.fuel} braise, et une récompense à choisir parmi trois.`,
            ),
          ]
        : []),
    ];
  };
  /** Ce que l'on devine. */
  const guess = (x: Stop): HTMLElement[] => {
    const fight = fightKnown(x);
    const danger = x.danger ?? 0;
    return [
      h('p', { class: 'jr-omen' }, x.omen ?? ROAD_LANDS[x.land ?? 'piste'].far),
      signRow(x),
      h('small', {}, x.trace ?? ''),
      h(
        'small',
        { class: `jr-guess d${danger}` },
        h(
          'span',
          { class: 'pips', title: 'Danger estimé de loin : on se trompe parfois d’un cran.' },
          ...[1, 2, 3].map((n) => h('i', { class: n <= danger ? 'on' : '' })),
        ),
        fight === null
          ? ([
              'Sans doute tranquille',
              'Peut-être risqué',
              'Sans doute risqué',
              'Sans doute très risqué',
            ][danger] ?? '')
          : fight
            ? 'On s’y battra'
            : 'Pas de combat',
        x.crown ? ', et l’on croit voir une bannière de chef' : '',
      ),
    ];
  };

  const cards = [...next]
    .sort((a, b) => a.lane - b.lane)
    .map((x) => {
      const cost = travelCost(s, x);
      const left = trip.lead - cost.lead;
      const why = travelProblem(s, x.id);
      const known = x.kind === 'col' || x.clear === 2;
      const land = x.land ?? 'piste';
      const extra = [
        ...(cost.detour ? ['1 de détour'] : []),
        ...(cost.short ? [`${cost.short} faute de braise`] : []),
      ];
      const el = h(
        'div',
        { class: `jr-card${left <= 0 ? ' dark' : ''}` },
        h(
          'div',
          { class: 'jr-view' },
          landArt(land, act) as unknown as HTMLElement,
          h('b', {}, known ? trueName(trip, x) : ROAD_LANDS[land].name),
        ),
        ...(known ? sure(x) : guess(x)),
        h(
          'p',
          { class: 'jr-cost' },
          [cost.fuel ? `${cost.fuel} braise` : '', crans(cost.lead)].filter(Boolean).join(' · '),
          extra.length > 0 ? ` (dont ${extra.join(', ')})` : '',
        ),
        left <= 0
          ? h('small', { class: 'moins' }, 'La nuit vous rattrape en chemin.')
          : h('small', {}, `Il restera ${crans(left)} d’avance.`),
        button('Rouler', () => v.go(x.id), {
          primary: true,
          disabled: why ?? false,
          ...(why ? { title: why } : {}),
        }),
      );
      el.addEventListener('mouseenter', () => drawNight(x));
      el.addEventListener('mouseleave', () => drawNight());
      return el;
    });
  const blind = scoutProblem(s);
  const watch = next.every((x) => x.kind === 'col')
    ? null
    : h(
        'div',
        { class: 'jr-scout' },
        h('b', {}, 'Observer l’horizon'),
        h(
          'small',
          {},
          (blind && next.some((x) => x.clear)
            ? 'L’horizon a parlé : plus un indice faux sur ces cartes.'
            : blind) ??
            'Une fois par halte. Réussi : plus d’indice faux, et l’on sait où l’on se battra. Réussite critique : tout, par son nom.',
        ),
        blind
          ? null
          : h(
              'span',
              { class: 'who' },
              ...speakersOf(s)
                .map((c) => {
                  const bonus = eventBonus(v.world, c, 'perception');
                  const odds = degreeChances(bonus, SCOUT_DC);
                  return { c, bonus, pct: Math.round((odds.success + odds.critSuccess) * 100) };
                })
                .sort((a, b) => b.pct - a.pct)
                .map(({ c, bonus, pct }) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'sv-try',
                      title: `${CHECK_NAMES.perception} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${SCOUT_DC}`,
                      onclick: () => v.scout(c.id),
                    },
                    portraitImg(artId(c, heroLook(s)), c.id),
                    h('span', {}, c.name),
                    h('b', {}, `${pct} %`),
                  ),
                ),
            ),
      );
  const big = wagonsOf(s).length >= 5;
  return [
    paintedHead(
      'carte',
      'La Route',
      `Acte ${'I'.repeat(act)}, ${ACTS[act].name}, étape ${leg}/${LEGS}${s.road?.degree ? `, degré ${s.road.degree}` : ''}`,
    ),
    h('div', { class: 'jr-frame' }, root as unknown as HTMLElement),
    h(
      'div',
      { class: 'gp-body' },
      s.survival?.pendingLevel
        ? h(
            'p',
            { class: 'jr-level' },
            `Votre Capitaine passe au niveau ${s.survival.pendingLevel}. `,
            button('Choisir', v.level, { primary: true }),
          )
        : null,
      h('div', { class: 'jr-cards' }, ...cards),
      watch,
      h(
        'p',
        { class: 'gp-hint' },
        `Une étape coûte ${big ? '2 braise (cinq wagons ou plus)' : '1 braise'} et 1 cran d’avance ; changer de voie, 1 cran de plus. À zéro, la nuit est là : il faudra l’affronter, ou lui laisser un wagon. Un indice sur un lieu peut être faux. Survolez un lieu : la nuit avance sur la carte.`,
      ),
    ),
    h(
      'div',
      { class: 'gp-foot' },
      h(
        'span',
        { class: 'gp-sub rr-purse' },
        `${crans(trip.lead)} d’avance sur la nuit · ${s.road?.fuel ?? 0} braise · ${goldOwned(s)} po`,
      ),
      button('Retour au convoi', v.close),
    ),
  ];
}

/** La nuit a rattrapé le convoi : l'affronter, ou lui laisser le dernier wagon. */
export function nightPanel(s: GameState, answer: (a: 'face' | 'drop') => void): HTMLElement[] {
  const p = PURSUITS[stageOf('nuit')];
  const tail = wagonsOf(s).at(-1);
  const only = wagonsOf(s).length < 2;
  const choice = (title: string, text: string, up: string[], down: string[], b: HTMLElement) =>
    h(
      'div',
      { class: 'sv-choice' },
      h('div', { class: 'head' }, h('b', {}, title)),
      h('p', { class: 'gp-hint' }, text),
      h(
        'span',
        { class: 'fx' },
        ...up.map((t) => h('i', { class: 'up' }, t)),
        ...down.map((t) => h('i', { class: 'down' }, t)),
      ),
      h('div', { class: 'who' }, b),
    );
  return [
    h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, 'La nuit vous a rattrapés')),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'p',
        { class: 'story' },
        'Le ciel s’éteint derrière vous, puis au-dessus. Il n’y a pas de bruit. Grand-Mère force l’allure sans qu’on le lui demande. À la queue du convoi, quelque chose vient de poser la main sur le bois.',
      ),
      h(
        'div',
        { class: 'sv-choices' },
        choice(
          `Laisser ${tail?.name.replace(/^L/, 'l') ?? 'un wagon'} à la nuit`,
          'Tout le monde passe devant, et on dételle. Elle s’arrêtera pour l’examiner.',
          [`${crans(DROP_LEAD)} d’avance, et vous arrivez où vous alliez`],
          [`${tail?.name ?? 'Le wagon'} et tout ce qu’il y a dessus : perdus`],
          button('Dételer', () => answer('drop'), {
            disabled: only ? 'Il ne reste qu’un wagon.' : false,
          }),
        ),
        choice(
          'L’affronter',
          `${p?.rounds ?? 7} rounds. Le noir remonte le convoi depuis la queue, et des Éteints s’y hissent. Le galop lui reprend du terrain ; dans le noir, le froid mord.`,
          [
            `Tenir : ${crans(DAWN_LEAD)} d’avance, et un combat de plus vers le niveau suivant (un tous les trois combats)`,
            'Vous gardez vos wagons',
          ],
          ['Rien à gagner sur la route'],
          button('Tenir', () => answer('face'), { primary: true }),
        ),
      ),
    ),
  ];
}
