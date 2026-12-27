/**
 * Rogue Road, lot 2 : la halte. Quatre onglets (le convoi, le marchand, les soins, les ouvrages), et
 * un cinquième si une Chapelle noire est attelée. Chaque achat dit son prix et son effet avant.
 */
import type { GameState, HaltAct, RoadVehicle, WagonKind, World } from '@jeu-iso/shared';
import {
  FEED_FUEL,
  GUARD_FUEL,
  HEAL_HP,
  PURSUITS,
  RECRUIT_FUEL,
  SWAP,
  TRAIN_FUEL,
  UPGRADE_COST,
  VOWS,
  WAGONS,
  berths,
  companionSpec,
  haltProblem,
  healHp,
  maxHpOf,
  midiSpeaks,
  pilotAboard,
  pilotFuel,
  pilotOfTemplate,
  repairHp,
  vowsAllowed,
  wagonsOf,
} from '@jeu-iso/shared';
import type { VowId } from '@jeu-iso/shared';
import { button, h, portraitImg, priceTag } from './dom.ts';

export type HaltTab = 'convoi' | 'marchand' | 'soins' | 'ouvrages' | 'voeux';

export interface HaltView {
  state: GameState;
  world: World;
  tab: HaltTab;
  setTab: (tab: HaltTab) => void;
  deal: (act: HaltAct) => void;
  /** Rangée d'ouvrages à poser, la même qu'avant le départ. */
  works: () => HTMLElement;
}

const bar = (now: number, top: number): HTMLElement =>
  h(
    'span',
    { class: `rr-bar${now / top <= 0.35 ? ' low' : ''}` },
    h('i', { style: `width:${Math.max(0, Math.round((100 * now) / top))}%` }),
  );
const braise = (n: number): string => `${n} braise`;
const pieces = (s: GameState): number => s.survival?.works?.points ?? 0;

export function haltPanel(v: HaltView): HTMLElement[] {
  const { state: s } = v;
  const road = s.road;
  const market = road?.market;
  if (!road || !market) return [];
  /** Un achat : grisé avec sa raison, sinon il part. */
  const buy = (label: string, act: HaltAct, title = ''): HTMLElement => {
    const why = haltProblem(s, act);
    return button(label, () => v.deal(act), { disabled: why ?? false, title: why ?? title });
  };
  const tabs: [HaltTab, string][] = [
    ['convoi', 'Le convoi'],
    ['marchand', 'Le marchand'],
    ['soins', 'Soins'],
    ['ouvrages', 'Ouvrages'],
    ...(vowsAllowed(s) > 0 ? [['voeux', 'Vœux'] as [HaltTab, string]] : []),
  ];
  const next = PURSUITS[road.stage ?? 1];
  const body = {
    convoi: () => convoy(v, buy),
    marchand: () => trader(v, buy),
    soins: () => care(v, buy),
    ouvrages: () => [
      h('p', { class: 'gp-hint' }, 'Posez-les en cliquant sur les wagons.'),
      v.works(),
    ],
    voeux: () => vows(v, buy),
  }[v.tab]();
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, 'Halte'),
      h('span', { class: 'gp-sub rr-purse' }, `${priceTag(pieces(s))} · ${braise(road.fuel)}`),
    ),
    h(
      'div',
      { class: 'rr-tabs' },
      ...tabs.map(([id, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: `rr-tab${v.tab === id ? ' on' : ''}`,
            onclick: () => v.setTab(id),
          },
          name,
        ),
      ),
    ),
    h('div', { class: 'gp-body' }, ...body),
    h(
      'div',
      { class: 'gp-foot' },
      h(
        'span',
        { class: 'gp-sub rr-lead' },
        next
          ? `${pilotAboard(s) ? '' : 'Personne aux rênes ! '}Ensuite : ${next.name}, ${next.rounds} rounds${midiSpeaks(road) ? '. Quelqu’un vous attend sur la route' : ''}.`
          : '',
      ),
      button('En route', () => v.deal({ do: 'leave' }), { primary: true }),
    ),
  ];
}

type Buy = (label: string, act: HaltAct, title?: string) => HTMLElement;

function convoy(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const list = wagonsOf(s);
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  const ids = list.map((w) => w.id);
  const swap = (i: number, by: number): void => {
    const next = [...ids];
    const [a] = next.splice(i, 1);
    if (a) next.splice(i + by, 0, a);
    v.deal({ do: 'order', ids: next });
  };
  const card = (w: RoadVehicle, i: number): HTMLElement => {
    const def = WAGONS[w.kind as WagonKind];
    return h(
      'div',
      { class: 'rr-wagon' },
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
        h(
          'span',
          { class: 'rr-move' },
          button('◀', () => swap(i, -1), {
            disabled: i === 0 ? 'Déjà en tête' : false,
            title: 'Plus près de Grand-Mère',
          }),
          button('▶', () => swap(i, 1), {
            disabled: i === list.length - 1 ? 'Déjà en queue' : false,
            title: 'Plus près de la queue',
          }),
        ),
      ),
      h('small', {}, def.text),
      w.up
        ? h('small', { class: 'plus' }, `${def[w.up].name} : ${def[w.up].text}`)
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
    );
  };
  return [
    h('ul', { class: 'rr-gains' }, ...(s.road?.market?.gains ?? []).map((t) => h('li', {}, t))),
    h(
      'p',
      { class: 'gp-hint' },
      `Grand-Mère d’abord (${beast?.hp ?? 0}/${beast ? maxHpOf(world, beast) : 0} PV), puis vos wagons dans l’ordre. Le dernier est le plus exposé, et le premier que l’on décroche. Deux améliorations par wagon : l’une exclut l’autre.`,
    ),
    ...list.map(card),
  ];
}

function trader(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const market = s.road?.market;
  if (!market) return [];
  const aboard = s.creatures.filter((c) => !!c.companion && !c.dead).length;
  const pilot = pilotAboard(s);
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
          h('span', {}, `${def.hp} PV`),
          h(
            'span',
            { class: 'rr-move' },
            buy(`Atteler · ${priceTag(def.cost)}`, { do: 'buy', wagon: kind }),
          ),
        ),
        h('small', { class: 'plus' }, def.text),
        h('small', { class: 'moins' }, def.weak),
      );
    }),
    h('h3', {}, 'Aux rênes'),
    h(
      'p',
      { class: 'gp-hint' },
      pilot
        ? `${pilot.name} tient les rênes (${pilot.hp}/${maxHpOf(world, pilot)} PV${s.road?.trained ? ', formé' : ''}).`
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
                h('small', { class: 'plus' }, 'Tous ses ordres plus faciles (DD −2), et +10 PV.'),
              ),
              buy(braise(TRAIN_FUEL), { do: 'train' }),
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
            buy(braise(pilotFuel(s, id)), { do: 'pilot', pilot: id }),
          );
        }),
    ),
    h('h3', {}, `Recrues (${aboard}/${berths(s)} couchettes)`),
    h(
      'div',
      { class: 'rr-pilots' },
      ...market.recruits.map((id) => {
        const t = world.templates[`renfort-${id}-3`];
        return h(
          'div',
          { class: 'rr-pilot' },
          portraitImg(id),
          h('span', {}, h('b', {}, companionSpec(id).name), h('small', {}, t?.summary ?? '')),
          buy(braise(RECRUIT_FUEL), { do: 'recruit', companion: id }),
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
        buy(braise(GUARD_FUEL), { do: 'guard' }),
      ),
    ),
    h('h3', {}, 'Change'),
    h(
      'div',
      { class: 'rr-works' },
      buy(`${priceTag(SWAP.works.give)} → ${braise(SWAP.works.get)}`, {
        do: 'swap',
        give: 'works',
      }),
      buy(`${braise(SWAP.fuel.give)} → ${priceTag(SWAP.fuel.get)}`, { do: 'swap', give: 'fuel' }),
    ),
  ];
}

function care(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  const ours = s.creatures.filter((c) => c.side === 'party' && !c.dead && !c.structure);
  const row = (id: string, name: string, hp: number, max: number, by: number): HTMLElement =>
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
            buy(`+${Math.min(by, max - hp)} PV · ${priceTag(1)}`, { do: 'heal', id }),
          )
        : h('span', { class: 'rr-move gp-sub' }, 'en forme'),
    );
  return [
    h(
      'p',
      { class: 'gp-hint' },
      'Les sorts et les états reviennent avec le repos. Les blessures, non : une pièce, une fois.',
    ),
    ...ours.map((c) => row(c.id, c.name, c.hp, maxHpOf(world, c), healHp(s))),
    h('h3', {}, 'Grand-Mère'),
    ...(beast ? [row(beast.id, 'Grand-Mère', beast.hp, maxHpOf(world, beast), HEAL_HP)] : []),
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
          'Elle part tendre : une fois, elle réussit d’elle-même un ordre raté.',
        ),
      ),
      buy(braise(FEED_FUEL), { do: 'feed' }),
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
