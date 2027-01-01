/**
 * Rogue Riders : la halte. Le lieu, le convoi, le marchand (s'il y en a un), les soins, les ouvrages, et
 * les vœux avec une Chapelle noire ou à un autel. Chaque achat dit son prix et son effet avant.
 */
import type { GameState, HaltAct, RoadVehicle, WagonKind, World } from '@jeu-iso/shared';
import {
  ACTS,
  actOf,
  BUGGY,
  EXTORT,
  GEAR,
  isRiding,
  BASIC_ARMS,
  BASIC_RUNES,
  sellable,
  thingUseless,
  craftCost,
  isBasicArm,
  armUsers,
  speakersOf,
  FEED_WORKS,
  FOOT_MAPS,
  HEAL_HP,
  LEGS,
  MAX_DIGS,
  PASSENGERS,
  PURSUITS,
  ROAD_LANDS,
  recruitGold,
  wagonPrice,
  STOPS,
  SWAP,
  cardPrice,
  goodPrice,
  guardGold,
  healGold,
  roadCardById,
  trainGold,
  UPGRADE_COST,
  VOWS,
  WAGONS,
  WAGON_RARITY,
  SPIKES,
  MAX_SHELLS,
  shellGold,
  shellsLeft,
  wornText,
  berths,
  companionSpec,
  companionTemplateId,
  itemById,
  WEAPONS,
  descendProblem,
  gridToScreen,
  haltProblem,
  healHp,
  legOf,
  lingerProblem,
  lingerRepairHp,
  restHp,
  maxHpOf,
  passengersOf,
  seatProblem,
  seatsOf,
  midiSpeaks,
  pilotAboard,
  pilotGold,
  pilotOfTemplate,
  repairHp,
  stopAt,
  vowsAllowed,
  wagonsOf,
  working,
} from '@jeu-iso/shared';
import type { Creature, Linger, PassengerId, VowId, WalkAct } from '@jeu-iso/shared';
import { button, h, portraitImg, priceTag } from './dom.ts';
import { goodsIcon } from './goods.ts';
import {
  answersLine,
  cardKind,
  ownedRows,
  po,
  rarityName,
  roadCardIcon,
  servesLine,
} from './roadGoods.ts';
import { paintedHead } from './menuFrame.ts';
import { recruitCard } from './statCard.ts';
import { factionRows, taleRows } from './eventPanel.ts';
import { LAND_ICONS, STOP_ICONS } from './landIcons.ts';
import { optionCard } from './optionCard.ts';
import { purseRow } from './talkScenes.ts';
import { passengerCard } from './walkPanel.ts';
import { middleOf, waspRest } from '../render/roadPoints.ts';
import type { WorldTag } from './worldTags.ts';

const BUGGY_TEXT =
  'Un char léger, arrimé au convoi. En poursuite, le Capitaine ou un Rider le lance (1 action) et le conduit : il file, percute, passe d’un côté à l’autre. Deux autres peuvent sauter dessus.';

/** Un marchand ou une Forge : on peut améliorer les wagons ici. */
const canImprove = (s: GameState): boolean =>
  s.road?.step === 'crew' || !!s.road?.market || !!working(s, 'forge');

/** Quatre onglets : le lieu (et son marchand), le convoi, l'équipe, le journal. */
export type HaltTab = 'lieu' | 'convoi' | 'equipe' | 'journal';

export type Stall = 'cartes' | 'objets' | 'vendre' | 'gens' | 'wagons';
const STALLS: readonly (readonly [Stall, string])[] = [
  ['cartes', 'Cartes'],
  ['objets', 'Armes et objets'],
  ['vendre', 'Vendre'],
  ['gens', 'Des gens'],
  ['wagons', 'Wagons et change'],
];

export interface HaltView {
  state: GameState;
  world: World;
  tab: HaltTab;
  setTab: (tab: HaltTab) => void;
  /** Chez le marchand : ce que l'on regarde. */
  stall: Stall;
  setStall: (stall: Stall) => void;
  /** Ce que l'on regarde du convoi : un wagon, « bete » ou « guepe ». */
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
        text: `${ACTS[act].intro} Avant, une vraie halte : on dort, on répare, et un marchand attendait.`,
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

const bar = (now: number, top: number): HTMLElement =>
  h(
    'span',
    { class: `rr-bar${now / top <= 0.35 ? ' low' : ''}` },
    h('i', { style: `width:${Math.max(0, Math.round((100 * now) / top))}%` }),
  );

/** Un achat : grisé avec sa raison, sinon il part. */
const buyer =
  (v: HaltView): Buy =>
  (label, act, title = '') => {
    const why = haltProblem(v.state, act, v.world);
    return button(label, () => v.deal(act), { disabled: why ?? false, title: why ?? title });
  };

/** Avant le départ : équiper ses premiers wagons, et la Guêpe si elle est ouverte. */
export function packingRows(v: HaltView): HTMLElement[] {
  const buy = buyer(v);
  return [...convoy(v, buy), ...(v.state.road?.buggy ? [] : [buggyCard(buy)])];
}

/** Chez le marchand, plein écran ; le reste de la halte se lit à côté du convoi. */
export const atStall = (v: HaltView): boolean => v.tab === 'lieu' && !!v.state.road?.market;

export function haltPanel(v: HaltView): HTMLElement[] {
  const { state: s } = v;
  const road = s.road;
  const market = road?.market;
  if (!road) return [];
  const trip = road.trip;
  const buy = buyer(v);
  const tabs: [HaltTab, string][] = [
    ...(trip || market ? [['lieu', market ? 'Le marchand' : 'Le lieu'] as [HaltTab, string]] : []),
    ['convoi', 'Le convoi'],
    ['equipe', 'L’équipe'],
    ...(trip ? [['journal', 'Le journal'] as [HaltTab, string]] : []),
  ];
  const tab = tabs.some(([id]) => id === v.tab) ? v.tab : trip ? 'lieu' : 'convoi';
  const next = PURSUITS[road.stage ?? 1];
  const body = {
    lieu: () => (trip ? place(v, buy) : trader(v, buy)),
    convoi: () => [
      ...convoy(v, buy),
      h('h3', {}, 'Ouvrages'),
      h('p', { class: 'gp-hint' }, 'Choisissez-en un, puis cliquez sur un wagon.'),
      v.works(),
      ...(vowsAllowed(s) > 0 && road.site?.kind !== 'autel'
        ? [h('h3', {}, 'Vœux'), ...vows(v, buy)]
        : []),
    ],
    equipe: () => [
      ...care(v, buy),
      ...(passengersOf(s).length > 0 ? [h('h3', {}, 'Passagers'), ...passengers(v)] : []),
      ...(trip ? [h('h3', {}, 'Cartes et objets'), ...ownedRows(s)] : []),
      ...(trip ? arms(v, 'craft') : []),
    ],
    journal: () => [
      ...factionRows(s),
      ...(road.tales?.length ? [h('h3', {}, 'Ce qui est arrivé'), ...taleRows(s)] : []),
    ],
  }[tab]();
  return [
    paintedHead(
      market ? 'marchand' : 'halte',
      siteOf(s).name,
      trip ? `Acte ${'I'.repeat(actOf(trip))}, étape ${legOf(trip)}/${LEGS}` : '',
    ),
    h('p', { class: 'rm-purse' }, purseRow(s)),
    h(
      'div',
      { class: 'rr-tabs' },
      ...tabs.map(([id, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: `rr-tab${tab === id ? ' on' : ''}`,
            onclick: () => v.setTab(id),
          },
          name,
        ),
      ),
    ),
    h(
      'div',
      { class: 'gp-body' },
      atStall(v) ? h('div', { class: 'rm-aside' }, ...body) : null,
      ...(atStall(v) ? [] : body),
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
      trip && trip.pending === undefined
        ? button('Choisir la route', v.map, { primary: true })
        : button('En route', () => v.deal({ do: 'leave' }), {
            primary: true,
            disabled: haltProblem(s, { do: 'leave' }) ?? false,
          }),
    ),
  ];
}

type Buy = (label: string, act: HaltAct, title?: string) => HTMLElement;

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
    ...trader(v, buy),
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
  const open = ids.includes(v.wagon) || ['bete', 'guepe'].includes(v.wagon) ? v.wagon : ids[0];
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
    // Hors d'un marchand ou d'une Forge, on ne montre que ce que le wagon a déjà.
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
  const own = s.road?.buggy;
  return [
    ...(s.road?.trip || !s.road?.gains?.length
      ? []
      : [h('ul', { class: 'rr-gains' }, ...s.road.gains.map((t) => h('li', {}, t)))]),
    h(
      'p',
      { class: 'gp-hint' },
      `Cliquez un wagon de la liste. Pour changer l’ordre, glissez un wagon sur un autre, dans cette liste ou sur la route. Le dernier est le plus exposé, et le premier que l’on décroche.${canImprove(s) ? ' Deux améliorations par wagon, l’une exclut l’autre.' : ' Les améliorations s’achètent chez un marchand, ou avec une Forge.'}`,
    ),
    // Avant le départ, elle va bien.
    ...(beast && s.road?.step !== 'crew'
      ? open === 'bete'
        ? [beastCard(v, buy, beast)]
        : [line('bete', 'Grand-Mère', beast.hp, maxHpOf(world, beast), 'soigner, nourrir')]
      : []),
    ...list.map(card),
    ...(own
      ? open === 'guepe'
        ? [
            h(
              'div',
              { class: 'rr-wagon on' },
              h(
                'div',
                { class: 'rr-wagon-head' },
                h('b', {}, BUGGY.name),
                bar(own.hp, own.hpMax),
                h('span', {}, `${own.hp}/${own.hpMax}`),
                own.hp < own.hpMax
                  ? buy(
                      `Réparer ${Math.min(repairHp(s), own.hpMax - own.hp)} PV · ${priceTag(1)}`,
                      { do: 'repair', id: 'guepe' },
                    )
                  : null,
              ),
              h('small', {}, BUGGY_TEXT),
            ),
          ]
        : [line('guepe', BUGGY.name, own.hp, own.hpMax, 'arrimée au convoi')]
      : []),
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

/** Le marchand : quatre étals. */
function trader(v: HaltView, buy: Buy): HTMLElement[] {
  if (!v.state.road?.market) return [];
  const body = {
    cartes: cardStall,
    objets: goodStall,
    vendre: sellStall,
    gens: peopleStall,
    wagons: wagonStall,
  };
  return [
    h(
      'div',
      { class: 'rr-stalls' },
      ...STALLS.map(([id, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: `rr-tab${v.stall === id ? ' on' : ''}`,
            onclick: () => v.setStall(id),
          },
          name,
        ),
      ),
    ),
    ...body[v.stall](v, buy),
  ];
}

function cardStall(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const list = s.road?.market?.cards ?? [];
  return [
    h(
      'p',
      { class: 'gp-hint' },
      'Une carte sert jusqu’au bout de la Route. Celles qui portent la même marque se renforcent.',
    ),
    ...(list.length === 0 ? [h('p', { class: 'gp-hint' }, 'Plus une carte.')] : []),
    ...list.flatMap((id) => {
      const x = roadCardById(id);
      if (!x) return [];
      return [
        h(
          'div',
          { class: `rr-good r${x.rarity}` },
          roadCardIcon(id),
          h(
            'span',
            {},
            h('b', {}, x.name),
            h('i', {}, `${rarityName(x)} · ${cardKind(x)}`),
            h('small', {}, x.effect),
            answersLine(s, x),
          ),
          buy(po(cardPrice(s, id) / 100), { do: 'card', card: id }),
        ),
      ];
    }),
  ];
}

function goodStall(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const runes = BASIC_RUNES.filter((id) => !thingUseless(s, world, id));
  const list = [...runes, ...(s.road?.market?.goods ?? [])];
  const row = (id: string): HTMLElement => {
    const def = itemById(id);
    return h(
      'div',
      { class: 'rr-good' },
      goodsIcon(id),
      h(
        'span',
        {},
        h('b', {}, def.name),
        h('small', {}, def.description),
        h('small', { class: 'plus' }, servesLine(s, world, id)),
      ),
      buy(po(goodPrice(s, id) / 100), { do: 'good', item: id }),
    );
  };
  const kinds: [string, (id: string) => boolean][] = [
    ['Runes et objets', (id) => !WEAPONS[id] && !isSupply(id)],
    ['Armes', (id) => !!WEAPONS[id] && !isBasicArm(id)],
    ['Potions et parchemins', isSupply],
  ];
  return [
    ...kinds.flatMap(([name, fits]) => {
      const some = list.filter(fits);
      return some.length > 0 ? [h('h3', {}, name), ...some.map(row)] : [];
    }),
    ...arms(v, 'good'),
  ];
}

/** Ce que chacun a en trop, à la moitié du prix. */
function sellStall(v: HaltView): HTMLElement[] {
  const s = v.state;
  const bags = s.creatures
    .filter((c) => c.side === 'party' && !c.npcAlly && !c.structure && !c.dead)
    .map((c) => ({ c, list: sellable(c) }))
    .filter((x) => x.list.length > 0);
  return [
    h(
      'p',
      { class: 'gp-hint' },
      bags.length > 0
        ? 'Le marchand reprend tout à la moitié du prix. Pas ce que l’on tient en main, ni les armes de base.'
        : 'Rien à vendre : les sacs ne contiennent que le nécessaire.',
    ),
    ...bags.flatMap(({ c, list }) => [
      h('h3', {}, c.name),
      ...list.map((x) => {
        const def = itemById(x.id);
        return h(
          'div',
          { class: 'rr-good' },
          goodsIcon(x.id),
          h(
            'span',
            {},
            h('b', {}, `${def.name}${x.qty > 1 ? ` × ${x.qty}` : ''}`),
            h('small', {}, def.description),
          ),
          button(`Vendre ${po(x.po)}`, () => v.deal({ do: 'sell', item: x.id, who: c.id })),
        );
      }),
    ]),
  ];
}

/** Armes de base : à qui l'on clique, elle va dans son sac. */
function arms(v: HaltView, how: 'good' | 'craft'): HTMLElement[] {
  const { state: s, world } = v;
  const cost = craftCost(s);
  const rows = BASIC_ARMS.flatMap((id) => {
    const users = armUsers(s, world, id);
    if (users.length === 0) return [];
    const def = itemById(id);
    const why = haltProblem(s, { do: how, item: id }, world);
    const cp = goodPrice(s, id);
    return [
      h(
        'div',
        { class: 'rr-good rr-arm' },
        goodsIcon(id),
        h('span', {}, h('b', {}, def.name), h('small', {}, def.description)),
        h(
          'span',
          { class: 'rr-arm-for' },
          h('b', {}, how === 'craft' ? priceTag(cost) : cp ? po(cp / 100) : 'offerte'),
          ...users.map((c) =>
            button(c.name, () => v.deal({ do: how, item: id, forId: c.id }), {
              disabled: why ?? false,
              title: `Dans le sac de ${c.name}`,
            }),
          ),
        ),
      ),
    ];
  });
  if (rows.length === 0) return [];
  return [
    h('h3', {}, how === 'craft' ? 'Fabriquer une arme' : 'Armes de base'),
    h(
      'p',
      { class: 'gp-hint' },
      how === 'craft'
        ? `${priceTag(cost)} par arme${cost > 1 ? ', une seule avec une Forge, qui permet aussi les arcs composites' : ' avec votre Forge'}. Cliquez sur celui qui la reçoit.`
        : 'Cliquez sur celui qui la reçoit. On change d’arme depuis son sac, ou en combat pour 1 action.',
    ),
    ...rows,
  ];
}
const isSupply = (id: string): boolean => /^(potion|elixir|antidote|parchemin)/.test(id);

function peopleStall(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const market = s.road?.market;
  if (!market) return [];
  const aboard = s.creatures.filter((c) => !!c.companion && !c.dead).length;
  const pilot = pilotAboard(s);
  const hide = s.road?.hide ?? 0;
  const level = s.survival?.level ?? 3;
  return [
    h('h3', {}, `Riders (${aboard}/${berths(s)} couchettes)`),
    h(
      'div',
      { class: 'rr-pilots' },
      ...market.recruits.map((id) => {
        const t = world.templates[companionTemplateId(id, level)];
        return h(
          'div',
          { class: 'rr-pilot' },
          portraitImg(id),
          t ? recruitCard(id, companionSpec(id).name, t) : h('span', {}, companionSpec(id).name),
          buy(po(recruitGold(s)), { do: 'recruit', companion: id }),
        );
      }),
      h(
        'div',
        { class: 'rr-pilot' },
        portraitImg('garde-fortin'),
        h(
          'span',
          {},
          h('b', {}, 'Un garde'),
          h('small', {}, 'Épée et arbalète, 20 PV. Il sert la baliste, ou reprend les rênes.'),
        ),
        buy(po(guardGold(s)), { do: 'guard' }),
      ),
    ),
    h('h3', {}, 'Aux rênes'),
    h(
      'p',
      { class: 'gp-hint' },
      pilot
        ? `${pilot.name} tient les rênes${s.road?.trained ? ', formé' : ''}, sur le dos de Grand-Mère.${hide ? ` ${hide > 0 ? '+' : '−'}${Math.abs(hide)} PV pour elle.` : ''}`
        : 'Plus personne ne tient les rênes : prenez un pilote, ou un garde s’en chargera, moins habile.',
    ),
    h(
      'div',
      { class: 'rr-pilots' },
      ...(pilot
        ? [
            h(
              'div',
              { class: 'rr-pilot' },
              portraitImg(pilot.templateId),
              h(
                'span',
                {},
                h('b', {}, `Former ${pilot.name}`),
                h(
                  'small',
                  { class: 'plus' },
                  'Ses ordres lui viennent mieux : ses points faibles redeviennent normaux, et avec des rênes neuves tous ses ordres sont forts. +10 PV pour Grand-Mère.',
                ),
              ),
              buy(po(trainGold(s)), { do: 'train' }),
            ),
          ]
        : []),
      ...market.pilots
        .filter((id) => id !== pilot?.templateId)
        .map((id) => {
          const p = pilotOfTemplate(id);
          return h(
            'div',
            { class: 'rr-pilot' },
            portraitImg(id),
            h(
              'span',
              {},
              h('b', {}, p.name),
              h('i', {}, p.role),
              h('small', { class: 'plus' }, p.strong),
              p.weak ? h('small', { class: 'moins' }, p.weak) : null,
            ),
            buy(po(pilotGold(s, id)), { do: 'pilot', pilot: id }),
          );
        }),
    ),
  ];
}

const buggyCard = (buy: Buy): HTMLElement =>
  h(
    'div',
    { class: 'rr-wagon' },
    h(
      'div',
      { class: 'rr-wagon-head' },
      h('b', {}, BUGGY.name),
      h('span', {}, `${BUGGY.hp} PV`),
      h('span', { class: 'rr-move' }, buy(`Acheter · ${priceTag(BUGGY.cost)}`, { do: 'buggy' })),
    ),
    h('small', { class: 'plus' }, BUGGY_TEXT),
    h('small', { class: 'moins' }, 'Brisée, ou laissée sans conducteur, elle est perdue.'),
  );

function wagonStall(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const market = s.road?.market;
  if (!market) return [];
  return [
    h('h3', {}, 'Wagons'),
    ...(market.wagons.length === 0 ? [h('p', { class: 'gp-hint' }, 'Plus rien à vendre.')] : []),
    ...market.wagons.map((kind) => {
      const def = WAGONS[kind];
      return h(
        'div',
        { class: 'rr-wagon' },
        h(
          'div',
          { class: 'rr-wagon-head' },
          h('b', {}, def.name),
          h('span', {}, `${def.hp} PV · ${WAGON_RARITY[def.rarity]}`),
          h(
            'span',
            { class: 'rr-move' },
            buy(`Atteler · ${priceTag(wagonPrice(s, kind))}`, { do: 'buy', wagon: kind }),
          ),
        ),
        h('small', { class: 'plus' }, def.text),
        h('small', { class: 'moins' }, def.weak),
      );
    }),
    ...(wagonsOf(s).some((w) => w.kind === 'catapulte')
      ? [
          h('h3', {}, `Munitions de catapulte : ${shellsLeft(s)}/${MAX_SHELLS}`),
          h(
            'div',
            { class: 'rr-works' },
            buy(`Une munition · ${po(shellGold(s))}`, { do: 'shell' }),
          ),
        ]
      : []),
    ...(s.road?.trip ? [h('h3', {}, 'Un char à vous'), buggyCard(buy)] : []),
    h('h3', {}, 'Change'),
    h(
      'div',
      { class: 'rr-works' },
      buy(`${po(SWAP.gold.give)} → ${priceTag(SWAP.gold.get)}`, { do: 'swap', give: 'gold' }),
      buy(`${priceTag(SWAP.scrap.give)} → ${po(SWAP.scrap.get)}`, { do: 'swap', give: 'scrap' }),
    ),
    ...racket(v),
  ];
}

/** Lui prendre sa caisse, plutôt que lui acheter. */
function racket(v: HaltView): HTMLElement[] {
  const s = v.state;
  if (haltProblem(s, { do: 'extort' })) return [];
  return [
    h('h3', {}, 'Ou bien…'),
    optionCard(EXTORT, {
      state: s,
      world: v.world,
      why: null,
      team: speakersOf(s),
      extra: h(
        'span',
        { class: 'fx' },
        h('i', {}, 'Dans tous les cas :'),
        h('i', { class: 'down' }, 'il remballe, plus rien à acheter ici'),
        h(
          'i',
          { class: 'down' },
          'chez les suivants, un wagon coûte 1 ferraille de plus, et le reste 10 % de plus',
        ),
      ),
      pick: (who) => v.deal({ do: 'extort', ...(who ? { who } : {}) }),
    }),
  ];
}

function care(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  // Le pilote ne prend pas de coups : il est sur le dos de Grand-Mère.
  const ours = s.creatures.filter(
    (c) => c.side === 'party' && !c.dead && !c.structure && !isRiding(c),
  );
  const ember = s.creatures.find((c) => c.id === s.survival?.emberId && !c.dead);
  const weak = ours.filter((c) => c.worn);
  const row = (
    id: string,
    name: string,
    hp: number,
    max: number,
    by: number,
    beastly = false,
  ): HTMLElement =>
    h(
      'div',
      { class: 'rr-wagon-head rr-care' },
      h('b', {}, name),
      bar(hp, max),
      h('span', {}, `${hp}/${max} PV`),
      hp < max
        ? h(
            'span',
            { class: 'rr-move' },
            buy(`+${Math.min(by, max - hp)} PV · ${beastly ? priceTag(1) : po(healGold(s))}`, {
              do: 'heal',
              id,
            }),
          )
        : h('span', { class: 'rr-move gp-sub' }, 'en forme'),
    );
  return [
    h(
      'p',
      { class: 'gp-hint' },
      'Les sorts et les états reviennent avec le repos. Les blessures, non : elles se soignent en pièces d’or.',
    ),
    ...(weak.length > 0
      ? [
          h(
            'p',
            { class: 'rr-worn' },
            `${weak.map((c) => `${c.name} : ${wornText(c)}`).join(' · ')}. « À tout » : CA, attaques, DD, sauvegardes, Perception et compétences. Seule la défaite du boss de l’acte les remet d’aplomb.`,
          ),
        ]
      : []),
    ...ours.map((c) => row(c.id, c.name, c.hp, maxHpOf(world, c), healHp(s))),
    ...(ember ? [row(ember.id, ember.name, ember.hp, maxHpOf(world, ember), HEAL_HP, true)] : []),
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

/** À la halte : chaque wagon, Grand-Mère et la Guêpe se cliquent sur la route. */
export function haltTags(v: HaltView): WorldTag[] {
  const s = v.state;
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  const own = s.road?.buggy;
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
    ...(own ? [tag('guepe', 'La Guêpe', own.hp, own.hpMax, up(waspRest(s), -40))] : []),
  ];
}
