/**
 * Rogue Riders : la halte. Le lieu, le convoi, le marchand (s'il y en a un), les soins, les ouvrages, et
 * les vœux avec une Chapelle noire ou à un autel. Chaque achat dit son prix et son effet avant.
 */
import type { Scene } from './menuFrame.ts';
import type {
  Creature,
  GameState,
  HaltAct,
  Linger,
  PassengerId,
  RoadVehicle,
  StallId,
  VowId,
  WagonKind,
  WalkAct,
  World,
} from '@jeu-iso/shared';
import {
  ACTS,
  FEED_WORKS,
  FOOT_MAPS,
  GEAR,
  HEAL_HP,
  MAX_DIGS,
  MAX_SHELLS,
  PASSENGERS,
  PURSUITS,
  ROAD_LANDS,
  SPIKES,
  STALLS,
  STOPS,
  UPGRADE_COST,
  VOWS,
  WAGONS,
  actOf,
  companionSpec,
  companionTemplateId,
  descendProblem,
  gridToScreen,
  haltProblem,
  legOf,
  legsOf,
  lingerProblem,
  lingerRepairHp,
  maxHpOf,
  midiSpeaks,
  passengersOf,
  pilotAboard,
  ransomGold,
  repairHp,
  restHp,
  seatProblem,
  seatsOf,
  shellsLeft,
  stallOpen,
  stopAt,
  vowsAllowed,
  wagonsOf,
  working,
} from '@jeu-iso/shared';
import { button, h, portraitImg, priceTag } from './dom.ts';
import { ownedRows } from './roadGoods.ts';
import { paintedHead } from './menuFrame.ts';
import { recruitCard } from './statCard.ts';
import { factionRows, taleRows } from './eventPanel.ts';
import { LAND_ICONS, STOP_ICONS } from './landIcons.ts';
import {
  arms,
  bar,
  buyer,
  cardStall,
  giftRows,
  goodStall,
  healStall,
  mercStall,
  roster,
  stallImg,
  wagonStall,
} from './stallPanels.ts';
import { purseRow } from './talkScenes.ts';
import { passengerCard } from './walkPanel.ts';
import { middleOf } from '../render/roadPoints.ts';
import type { WorldTag } from './worldTags.ts';

/** Avant le départ : équiper ses premiers wagons. */
export function packingRows(v: HaltView): HTMLElement[] {
  return convoy(v, buyer(v));
}

/** On n'améliore les wagons qu'à l'atelier, ou avant le départ. */
const canImprove = (s: GameState): boolean => s.road?.step === 'crew' || stallOpen(s, 'atelier');

/** Un onglet par étal, puis le convoi, l'équipe et le journal. */
export type HaltTab = 'lieu' | 'convoi' | 'equipe' | 'journal' | StallId;

export interface HaltView {
  state: GameState;
  world: World;
  tab: HaltTab;
  setTab: (tab: HaltTab) => void;
  /** Ce que l'on regarde du convoi : un wagon, ou « bete ». */
  wagon: string;
  setWagon: (id: string) => void;
  deal: (act: HaltAct) => void;
  /** Rangée d'ouvrages à poser, la même qu'avant le départ. */
  works: () => HTMLElement;
  /** Ouvrir la carte. */
  map: () => void;
  /** Choisir la montée de niveau. */
  level: () => void;
  /** Descendre à pied, prendre ou déposer un passager. */
  walk: (act: WalkAct) => void;
}

/** Où l'on est arrêté : son nom, et ce qu'on y voit. */
function siteOf(s: GameState): { name: string; text: string; icon: string } {
  const kind = s.road?.site?.kind;
  const foot = s.road?.site?.foot;
  if (foot) return { name: FOOT_MAPS[foot].name, text: FOOT_MAPS[foot].summary, icon: 'marcher' };
  switch (kind) {
    case 'depart':
      return {
        name: 'Le départ',
        text: 'Le convoi est attelé. Derrière, la nuit n’est encore qu’un trait.',
        icon: 'abri',
      };
    case 'entracte': {
      const act = actOf(s.road?.trip);
      return {
        name: `Acte ${'I'.repeat(act)}, ${ACTS[act].name}`,
        text: `${ACTS[act].intro} Avant, une vraie halte : on dort, on répare, et des étals attendaient.`,
        icon: 'abri',
      };
    }
    case 'victoire':
      return {
        name: 'Après le combat',
        text: 'La poussière retombe. On compte les siens, et on souffle.',
        icon: 'marcher',
      };
    case 'aube':
      return {
        name: 'La lueur',
        text: 'Le jour, devant. Personne ne parle de ce qui marchait derrière.',
        icon: 'light',
      };
    case 'passage':
      return {
        name: 'De l’autre côté',
        text: 'On est passés. Personne n’a tiré, et tout le monde fait comme si c’était normal.',
        icon: 'porte',
      };
    case 'lieu':
      return {
        name: ROAD_LANDS[s.road?.site?.land ?? 'piste'].name,
        text: 'On s’arrête un peu plus loin, le temps de se raconter ce qui vient d’arriver.',
        icon: LAND_ICONS[s.road?.site?.land ?? 'piste'],
      };
    case undefined:
      return { name: 'Halte', text: '', icon: 'abri' };
    default:
      return { name: STOPS[kind].name, text: STOPS[kind].text, icon: STOP_ICONS[kind] };
  }
}

/** Un étal, ou le cadeau d'un combat : plein écran. L'atelier se voit à côté du convoi. */
export function atStall(v: HaltView): boolean {
  const { road } = v.state;
  if (road?.hire?.length) return true;
  const tab = tabOf(v);
  return !!road?.market && !['convoi', 'equipe', 'journal', 'atelier'].includes(tab);
}

/** Le tableau derrière la halte : chaque étal a son lieu ; le cadre seul, à côté du convoi. */
export function haltScene(v: HaltView): Scene | 'cote' {
  if (v.state.road?.hire?.length) return 'riders';
  if (!atStall(v)) return 'cote';
  const tab = tabOf(v);
  return tab === 'marchand' || tab === 'soigneur' || tab === 'mercenaires' || tab === 'entraineur'
    ? tab
    : 'halte';
}

const SHELVES: readonly StallId[] = [
  'marchand',
  'soigneur',
  'atelier',
  'entraineur',
  'mercenaires',
];
/** Les étals ouverts ici. */
const shelves = (s: GameState): StallId[] => SHELVES.filter((id) => stallOpen(s, id));

/** « Le soigneur » : « Soigneur ». */
function shortName(id: StallId): string {
  const name = STALLS[id].name.replace(/^L[ea]s? |^L’/, '');
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function tabsOf(s: GameState): [HaltTab, string][] {
  const { trip, market } = s.road ?? {};
  const open = shelves(s);
  return [
    ...(trip || market ? [['lieu', market ? 'La halte' : 'Le lieu'] as [HaltTab, string]] : []),
    ...open.map((id): [HaltTab, string] => [id, shortName(id)]),
    // À l'atelier, on a déjà le convoi sous les yeux.
    ...(open.includes('atelier') ? [] : [['convoi', 'Le convoi'] as [HaltTab, string]]),
    ['equipe', 'L’équipe'],
    ...(trip ? [['journal', 'Le journal'] as [HaltTab, string]] : []),
  ];
}
function tabOf(v: HaltView): HaltTab {
  const tabs = tabsOf(v.state).map(([id]) => id);
  if (v.tab === 'convoi' && tabs.includes('atelier')) return 'atelier';
  return tabs.includes(v.tab) ? v.tab : (tabs[0] ?? 'convoi');
}

export function haltPanel(v: HaltView): HTMLElement[] {
  const { state: s } = v;
  const road = s.road;
  const market = road?.market;
  if (!road) return [];
  if (road.hire?.length) return hirePanel(v, road.hire);
  const trip = road.trip;
  const buy = buyer(v);
  const tab = tabOf(v);
  const next = PURSUITS[road.stage ?? 1];
  const wagons = (): HTMLElement[] => [
    ...convoy(v, buy),
    ...(stallOpen(s, 'atelier')
      ? [
          h('h3', {}, 'Ouvrages'),
          h('p', { class: 'gp-hint' }, 'Choisissez-en un, puis cliquez sur un wagon.'),
          v.works(),
          ...arms(v, 'craft'),
        ]
      : []),
    ...(vowsAllowed(s) > 0 && road.site?.kind !== 'autel'
      ? [h('h3', {}, 'Vœux'), ...vows(v, buy)]
      : []),
  ];
  const body: Record<HaltTab, () => HTMLElement[]> = {
    lieu: () => place(v, buy),
    cadeau: () => giftRows(v),
    marchand: () => goodStall(v, buy),
    soigneur: () => healStall(v, buy),
    atelier: () => [...wagonStall(v, buy), h('h3', {}, 'Votre convoi'), ...wagons()],
    entraineur: () => cardStall(v, buy),
    mercenaires: () => [...mercStall(v, buy), ...captives(v, buy)],
    convoi: wagons,
    equipe: () => [
      ...roster(v, buy),
      ...captives(v, buy),
      ...(passengersOf(s).length > 0 ? [h('h3', {}, 'Passagers'), ...passengers(v)] : []),
      ...(trip ? [h('h3', {}, 'Cartes et objets'), ...ownedRows(s)] : []),
      ...(trip && !stallOpen(s, 'atelier') && working(s, 'forge') ? arms(v, 'craft') : []),
    ],
    journal: () => [
      ...factionRows(s),
      ...(road.tales?.length ? [h('h3', {}, 'Ce qui est arrivé'), ...taleRows(s)] : []),
    ],
  };
  const full = atStall(v);
  const rows = body[tab]();
  const stall = SHELVES.find((id) => id === tab);
  return [
    paintedHead(
      market ? 'marchand' : 'halte',
      stall ? STALLS[stall].name : siteOf(s).name,
      stall
        ? STALLS[stall].text
        : trip
          ? `Acte ${'I'.repeat(actOf(trip))}, étape ${legOf(trip)} sur ${legsOf(trip)}`
          : '',
    ),
    h('p', { class: 'rm-purse' }, purseRow(s)),
    h(
      'div',
      { class: 'rr-tabs' },
      ...tabsOf(s).map(([id, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: `rr-tab${tab === id ? ' on' : ''}${id === 'lieu' && market?.gifts ? ' todo' : ''}`,
            onclick: () => v.setTab(id),
          },
          SHELVES.some((x) => x === id)
            ? stallImg(id as StallId)
            : id === 'lieu' && market?.gifts
              ? stallImg('cadeau')
              : null,
          name,
        ),
      ),
    ),
    h(
      'div',
      { class: 'gp-body' },
      full ? h('div', { class: 'rm-aside' }, ...rows) : null,
      ...(full ? [] : rows),
    ),
    h(
      'div',
      { class: 'gp-foot' },
      h(
        'span',
        { class: 'gp-sub rr-lead' },
        trip
          ? onward(s)
          : next
            ? `${pilotAboard(s) ? '' : 'Personne aux rênes ! '}Ensuite : ${next.name}, ${next.rounds} rounds${midiSpeaks(road) ? '. Quelqu’un vous attend sur la route' : ''}.`
            : '',
      ),
      trip && !trip.onWay && trip.pending === undefined
        ? button('Choisir la piste', v.map, { primary: true })
        : button('En route', () => v.deal({ do: 'leave' }), {
            primary: true,
            disabled: haltProblem(s, { do: 'leave' }) ?? false,
          }),
    ),
  ];
}

/** Trois Riders attendent près du feu : on en choisit un. */
export function hirePanel(
  v: Pick<HaltView, 'state' | 'world' | 'deal'>,
  ids: readonly string[],
  pick = (id: string): void => v.deal({ do: 'welcome', companion: id }),
): HTMLElement[] {
  const s = v.state;
  const first = s.road?.step === 'crew';
  const level = s.survival?.level ?? 3;
  const n = s.creatures.filter((c) => !!c.companion).length;
  return [
    paintedHead(
      'riders',
      first ? 'Votre premier Rider' : n > 1 ? 'Un troisième Rider' : 'Un deuxième Rider',
      first
        ? 'Il monte avec un cadeau. Deux autres suivront, aux deux prochaines haltes'
        : 'Ils attendaient près du feu',
    ),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'div',
        { class: 'rm-aside st-riders' },
        ...ids.map((id) => {
          const t = v.world.templates[companionTemplateId(id, level)];
          const name = companionSpec(id).name;
          return h(
            'div',
            { class: 'rr-pilot rr-recruit' },
            portraitImg(id),
            t ? recruitCard(id, name, t) : h('b', {}, name),
            button('Faire monter', () => pick(id), { primary: true }),
          );
        }),
        h(
          'p',
          { class: 'gp-hint' },
          'Un Rider tombé à 0 PV n’est pas perdu : chaque chute lui coûte 20 % de PV maximum et −1 à tout, jusqu’à ce qu’un soigneur s’en occupe.',
        ),
      ),
    ),
  ];
}

export type Buy = (label: string, act: HaltAct, title?: string) => HTMLElement;

/** En bas de la halte : ce qui manque, et où l'on va. */
function onward(s: GameState): string {
  const trip = s.road?.trip;
  const seat = pilotAboard(s) ? '' : 'Personne aux rênes ! ';
  const to = trip ? stopAt(trip, trip.pending) : undefined;
  if (!to) return seat;
  return `${seat}Devant : ${ROAD_LANDS[to.land ?? 'piste'].name.toLowerCase()}.`;
}

/** Le lieu : ce qu'on y a trouvé, et ce qu'on y fait contre un cran d'avance. */
function place(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const road = s.road;
  const site = siteOf(s);
  const kind = road?.site?.kind;
  const left = MAX_DIGS - (road?.site?.digs ?? 0);
  const row = (icon: string, name: string, text: string, what: Linger): HTMLElement => {
    const why = lingerProblem(s, what, v.world);
    return h(
      'div',
      { class: 'rr-pilot' },
      h('img', { src: `images/icones/${icon}.webp`, alt: '' }),
      h('span', {}, h('b', {}, name), h('small', { class: 'plus' }, text)),
      button('1 cran', () => v.deal({ do: 'linger', what }), {
        disabled: why ?? false,
        ...(why ? { title: why } : {}),
      }),
    );
  };
  const gains = road?.gains ?? [];
  const level = s.survival?.pendingLevel;
  return [
    h(
      'div',
      { class: 'rr-site' },
      h('img', { src: `images/icones/${site.icon}.webp`, alt: '' }),
      h('p', { class: 'story' }, site.text),
    ),
    ...(level
      ? [
          h(
            'p',
            { class: 'jr-level' },
            `Votre Capitaine passe au niveau ${level}, et vos Riders avec lui. `,
            button('Choisir', v.level, { primary: true }),
          ),
        ]
      : []),
    ...(gains.length > 0
      ? [h('ul', { class: 'rr-gains' }, ...gains.map((t) => h('li', {}, t)))]
      : []),
    ...giftRows(v),
    ...(kind === 'pied'
      ? [
          h(
            'div',
            { class: 'rr-pilot' },
            h('img', { src: 'images/icones/marcher.webp', alt: '' }),
            h(
              'span',
              {},
              h('b', {}, 'Descendre'),
              h(
                'small',
                {},
                'Toute l’équipe, sauf les gardes et le pilote. Cinq endroits à voir ; les plus longs prennent un cran.',
              ),
            ),
            button('Y aller à pied', () => v.walk({ do: 'down' }), {
              primary: true,
              disabled: descendProblem(s) ?? false,
            }),
          ),
        ]
      : []),
    ...(road?.departed ?? []).map((id) =>
      h(
        'div',
        { class: 'rr-note ko' },
        h('p', {}, `${PASSENGERS[id].name} vous a quittés. ${PASSENGERS[id].bye}`),
      ),
    ),
    ...(road?.seatOffer ? seatOffer(v, road.seatOffer) : []),
    h('h3', {}, 'S’attarder'),
    h(
      'p',
      { class: 'gp-hint' },
      `Chaque chose prend du temps, et la nuit avance d’un cran. Il vous en reste ${road?.trip?.lead ?? 0}.`,
    ),
    h(
      'div',
      { class: 'rr-pilots' },
      ...(kind === 'epave'
        ? [row('pacte-outils', `Démonter (encore ${left})`, '+3 ferraille', 'dig')]
        : []),
      row('abri', 'Se reposer', `${restHp(s)} PV à chacun des vôtres, sans payer`, 'rest'),
      row('reparer', 'Réparer', `${lingerRepairHp(s)} PV à chaque wagon, sans payer`, 'repair'),
    ),
    ...(kind === 'autel'
      ? [
          h('h3', {}, 'L’autel'),
          h('p', { class: 'gp-hint' }, 'Un vœu pour la prochaine poursuite. Il ne se reprend pas.'),
          ...vowRows(v, buy),
        ]
      : []),
  ];
}

function convoy(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const list = wagonsOf(s);
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  const ids = list.map((w) => w.id);
  /** Glisser un wagon sur un autre : il prend sa place (demande de Rémi, 01/01/2027). */
  const moveTo = (id: string, onto: string): void => {
    if (id === onto || !ids.includes(id) || !ids.includes(onto)) return;
    const next = ids.filter((x) => x !== id);
    next.splice(ids.indexOf(onto), 0, id);
    v.deal({ do: 'order', ids: next });
  };
  const draggable = <T extends HTMLElement>(el: T, id: string): T => {
    if (ids.length < 2) return el;
    el.draggable = true;
    el.title = 'Glissez ce wagon sur un autre pour changer l’ordre du convoi';
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('text/plain', id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      el.classList.add('held');
    });
    el.addEventListener('dragend', () => el.classList.remove('held'));
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('drop');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drop');
      moveTo(e.dataTransfer?.getData('text/plain') ?? '', id);
    });
    return el;
  };
  const open = ids.includes(v.wagon) || v.wagon === 'bete' ? v.wagon : ids[0];
  /** Une ligne : on clique pour voir ce qu'on peut y faire. */
  const line = (id: string, name: string, hp: number, max: number, more = ''): HTMLElement =>
    h(
      // Pas un <button> : Firefox ne laisse pas glisser un bouton.
      'div',
      {
        class: 'rr-wagon rr-line-btn',
        role: 'button',
        tabindex: '0',
        onclick: () => v.setWagon(id),
        onkeydown: (e: Event) => {
          if (e instanceof KeyboardEvent && (e.key === 'Enter' || e.key === ' ')) v.setWagon(id);
        },
      },
      h('b', {}, name),
      bar(hp, max),
      h('span', {}, `${hp}/${max}`),
      h('small', {}, more),
    );
  const card = (w: RoadVehicle): HTMLElement => {
    const def = WAGONS[w.kind as WagonKind];
    // Loin de l'atelier, on ne montre que ce que le wagon a déjà.
    const shop = canImprove(s);
    if (w.id !== open)
      return draggable(
        line(
          w.id,
          def.name,
          w.hp,
          w.hpMax,
          [
            w.up ? def[w.up].name : shop ? 'à améliorer' : '',
            w.gear ? GEAR[w.gear].name : '',
            w.spikes ? SPIKES.name : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ),
        w.id,
      );
    const box = h(
      'div',
      { class: 'rr-wagon on' },
      h(
        'div',
        { class: 'rr-wagon-head' },
        h('b', {}, def.name),
        bar(w.hp, w.hpMax),
        h('span', {}, `${w.hp}/${w.hpMax}${w.hp <= 0 ? ', brisé' : ''}`),
        w.hp < w.hpMax
          ? buy(`Réparer ${Math.min(repairHp(s), w.hpMax - w.hp)} PV · ${priceTag(1)}`, {
              do: 'repair',
              id: w.id,
            })
          : null,
        ids.length > 1 ? h('span', { class: 'rr-move', 'aria-hidden': 'true' }, '⠿ glisser') : null,
      ),
      h('small', {}, def.text),
      w.up
        ? h('small', { class: 'plus' }, `${def[w.up].name} : ${def[w.up].text}`)
        : !shop
          ? null
          : h(
              'div',
              { class: 'rr-ups' },
              ...(['a', 'b'] as const).map((pick) =>
                h(
                  'div',
                  {},
                  buy(`${def[pick].name} · ${priceTag(UPGRADE_COST)}`, {
                    do: 'upgrade',
                    wagon: w.id,
                    pick,
                  }),
                  h('small', {}, def[pick].text),
                ),
              ),
            ),
      w.gear ? h('small', { class: 'plus' }, `${GEAR[w.gear].name} : ${GEAR[w.gear].text}`) : null,
      w.spikes ? h('small', { class: 'plus' }, `${SPIKES.name} : ${SPIKES.text}`) : null,
      def.walled || !s.road?.trip || (w.gear && w.spikes) || !shop
        ? null
        : h(
            'div',
            { class: 'rr-ups' },
            ...(w.gear ? [] : (['ramp', 'harpoon', 'flamer'] as const)).map((gear) =>
              h(
                'div',
                {},
                buy(`${GEAR[gear].name} · ${priceTag(GEAR[gear].cost)}`, {
                  do: 'gear',
                  wagon: w.id,
                  gear,
                }),
                h('small', {}, GEAR[gear].text),
              ),
            ),
            w.spikes
              ? null
              : h(
                  'div',
                  {},
                  buy(`${SPIKES.name} · ${priceTag(SPIKES.cost)}`, { do: 'spikes', wagon: w.id }),
                  h('small', {}, SPIKES.text),
                ),
          ),
      w.kind === 'catapulte'
        ? h(
            'small',
            { class: 'plus' },
            `Munitions : ${shellsLeft(s)}/${MAX_SHELLS}. Un marchand en vend.`,
          )
        : null,
    );
    return draggable(box, w.id);
  };
  return [
    ...(s.road?.trip || !s.road?.gains?.length
      ? []
      : [h('ul', { class: 'rr-gains' }, ...s.road.gains.map((t) => h('li', {}, t)))]),
    h(
      'p',
      { class: 'gp-hint' },
      `Cliquez un wagon de la liste. Pour changer l’ordre, glissez un wagon sur un autre, dans cette liste ou sur la route. Le dernier est le plus exposé, et le premier que l’on décroche.${canImprove(s) ? ' Deux améliorations par wagon, l’une exclut l’autre.' : ' Les améliorations s’achètent à l’atelier.'}`,
    ),
    // Avant le départ, elle va bien.
    ...(beast && s.road?.step !== 'crew'
      ? open === 'bete'
        ? [beastCard(v, buy, beast)]
        : [line('bete', 'Grand-Mère', beast.hp, maxHpOf(world, beast), 'soigner, nourrir')]
      : []),
    ...list.map(card),
  ];
}

/** Grand-Mère : la soigner, la nourrir. */
function beastCard(v: HaltView, buy: Buy, beast: Creature): HTMLElement {
  const max = maxHpOf(v.world, beast);
  return h(
    'div',
    { class: 'rr-wagon on' },
    h(
      'div',
      { class: 'rr-wagon-head' },
      h('b', {}, 'Grand-Mère'),
      bar(beast.hp, max),
      h('span', {}, `${beast.hp}/${max} PV`),
      beast.hp < max
        ? h(
            'span',
            { class: 'rr-move' },
            buy(`+${Math.min(HEAL_HP, max - beast.hp)} PV · ${priceTag(1)}`, {
              do: 'heal',
              id: beast.id,
            }),
          )
        : h('span', { class: 'rr-move gp-sub' }, 'en forme'),
    ),
    h(
      'div',
      { class: 'rr-pilot' },
      h(
        'span',
        {},
        h('b', {}, 'La nourrir de votre main'),
        h(
          'small',
          { class: 'plus' },
          'Elle part tendre : une fois, elle améliore un ordre d’un degré (faible, normal, fort).',
        ),
      ),
      buy(priceTag(FEED_WORKS), { do: 'feed' }),
    ),
  );
}

/** Prisonniers à bord : rendus contre rançon, ou passés de votre côté. */
function captives(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const list = s.road?.captives ?? [];
  if (list.length === 0) return [];
  return [
    h('h3', {}, 'Prisonniers'),
    h(
      'div',
      { class: 'rr-pilots' },
      ...list.map((x, index) =>
        h(
          'div',
          { class: 'rr-pilot' },
          portraitImg(x.templateId),
          h('span', {}, h('b', {}, x.name), h('small', {}, 'Les siens paieraient pour le revoir.')),
          h(
            'span',
            { class: 'rr-works' },
            buy(`Rançon · +${ransomGold(s)} po`, { do: 'ransom', index }),
            buy('L’enrôler comme garde', { do: 'enlist', index }),
          ),
        ),
      ),
    ),
  ];
}

/** Quelqu'un demande à monter. */
function seatOffer(v: HaltView, id: PassengerId): HTMLElement[] {
  const why = seatProblem(v.state, id);
  return [
    h('h3', {}, 'Quelqu’un demande à monter'),
    passengerCard(id),
    h(
      'div',
      { class: 'rr-works' },
      button('Lui faire une place', () => v.walk({ do: 'seat', take: true }), {
        primary: true,
        disabled: why ?? false,
        ...(why ? { title: why } : {}),
      }),
      button('Refuser', () => v.walk({ do: 'seat', take: false })),
      why ? h('small', { class: 'gp-hint' }, why) : null,
    ),
  ];
}

function passengers(v: HaltView): HTMLElement[] {
  const s = v.state;
  const list = passengersOf(s);
  return [
    h(
      'p',
      { class: 'gp-hint' },
      `${list.length}/${seatsOf(s)} place${seatsOf(s) > 1 ? 's' : ''}. Un passager ne se bat pas et ne trahit pas. Si vous rompez sa condition, il descend et ne revient pas.`,
    ),
    h(
      'div',
      { class: 'rr-pilots' },
      ...list.map((id) =>
        passengerCard(
          id,
          button('Déposer', () => v.walk({ do: 'dropOff', passenger: id }), {
            title: 'Pour de bon : il ne remontera pas.',
          }),
        ),
      ),
    ),
  ];
}

function vows(v: HaltView, buy: Buy): HTMLElement[] {
  const said = v.state.road?.vows ?? [];
  return [
    h(
      'p',
      { class: 'gp-hint' },
      `Pour la prochaine poursuite seulement. ${said.length}/${vowsAllowed(v.state)} prononcé${said.length > 1 ? 's' : ''}. Un vœu ne se reprend pas.`,
    ),
    ...vowRows(v, buy),
  ];
}

function vowRows(v: HaltView, buy: Buy): HTMLElement[] {
  const said = v.state.road?.vows ?? [];
  return [
    ...(Object.keys(VOWS) as VowId[]).map((id) =>
      h(
        'div',
        { class: 'rr-pilot' },
        h(
          'span',
          {},
          h('b', {}, VOWS[id].name),
          h('small', { class: 'plus' }, VOWS[id].gain),
          h('small', { class: 'moins' }, VOWS[id].price),
        ),
        said.includes(id)
          ? h('span', { class: 'gp-sub' }, 'prononcé')
          : buy('Prononcer', { do: 'vow', vow: id }),
      ),
    ),
  ];
}

/** À la halte : chaque wagon et Grand-Mère se cliquent sur la route. */
export function haltTags(v: HaltView): WorldTag[] {
  const s = v.state;
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  const list = wagonsOf(s);
  const tag = (
    id: string,
    name: string,
    hp: number,
    max: number,
    at: { x: number; y: number },
    more = '',
  ): WorldTag => ({
    key: id,
    at,
    apart: [120, 44],
    el: h(
      'button',
      {
        type: 'button',
        class: `rr-place${v.tab === 'convoi' && v.wagon === id ? ' on' : ''}`,
        onclick: () => v.setWagon(id),
      },
      h('b', {}, name),
      h(
        'small',
        { class: hp / max <= 0.35 ? 'bad' : '' },
        [`${hp}/${max}`, more].filter(Boolean).join(' · '),
      ),
    ),
  });
  const up = (p: { x: number; y: number }, by: number): { x: number; y: number } => ({
    x: p.x,
    y: p.y - by,
  });
  return [
    ...(beast
      ? [
          tag(
            'bete',
            'Grand-Mère',
            beast.hp,
            maxHpOf(v.world, beast),
            up(gridToScreen(1.5, 9.5, 2), 150),
          ),
        ]
      : []),
    ...list.map((w) =>
      tag(
        w.id,
        w.name,
        w.hp,
        w.hpMax,
        up(middleOf(w), 120),
        w.up || !canImprove(s) ? '' : 'à améliorer',
      ),
    ),
  ];
}
