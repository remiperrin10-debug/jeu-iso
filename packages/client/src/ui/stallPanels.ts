/**
 * Rogue Riders : les étals d'une halte, chacun sur un écran (demande de Rémi, 02/01/2027). Trois offres
 * en grand, achetées d'un clic, puis de quoi les renouveler dans la même monnaie ; dessous, ce que
 * l'étal fait toujours.
 */
import type {
  Creature,
  CureId,
  GameState,
  HaltAct,
  MercOffer,
  RoadPrize,
  StallId,
} from '@jeu-iso/shared';
import {
  BASIC_ARMS,
  BASIC_RUNES,
  DRILLS,
  EXTORT,
  HEAL_HP,
  MAX_SHELLS,
  SHOP,
  STALLS,
  SWAP,
  WAGONS,
  WAGON_RARITY,
  armUsers,
  cardPrice,
  companionSpec,
  craftCost,
  cureById,
  cureHp,
  curesOf,
  curesTotal,
  goodPrice,
  guardsMax,
  haltProblem,
  healGold,
  holderOf,
  isRiding,
  itemById,
  maxHpOf,
  mendGold,
  offerGold,
  packGold,
  pilotAboard,
  pilotOfTemplate,
  roadCardById,
  sellable,
  shellGold,
  shellsLeft,
  speakersOf,
  stallOpen,
  stallPrice,
  thingUseless,
  trainGold,
  wagonPrice,
  wagonsOf,
  wornText,
} from '@jeu-iso/shared';
import { concept } from './concepts.ts';
import type { Child } from './dom.ts';
import { button, h, portraitImg, priceTag } from './dom.ts';
import { goodsIcon, paint } from './goods.ts';
import type { Buy, HaltView } from './haltPanel.ts';
import { optionCard } from './optionCard.ts';
import { answersLine, cardKind, po, rarityName, roadCardIcon, servesLine } from './roadGoods.ts';

/** L'image de chaque étal, sur la carte comme sur les onglets. */
export const STALL_ICONS: Readonly<Record<StallId, string>> = {
  cadeau: 'c-butin',
  marchand: 'c-marchand',
  soigneur: 'c-soin',
  atelier: 'atelier-forge',
  entraineur: 'c-carte',
  mercenaires: 'c-garde',
};
export const stallImg = (id: StallId): HTMLElement =>
  h('img', { src: `images/icones/${STALL_ICONS[id]}.webp`, alt: '', draggable: 'false' });

/** Un achat : grisé avec sa raison, sinon il part. */
export const buyer =
  (v: HaltView): Buy =>
  (label, act, title = '') => {
    const why = haltProblem(v.state, act, v.world);
    return button(label, () => v.deal(act), { disabled: why ?? false, title: why ?? title });
  };

// ---------------------------------------------------------------------------------------------
// Trois offres
// ---------------------------------------------------------------------------------------------

interface Offer {
  icon: HTMLElement | null;
  name: string;
  kind?: string;
  text: Child[];
  tone?: 1 | 2 | 3;
  buy: HTMLElement;
}
const offerCard = (x: Offer): HTMLElement =>
  h(
    'div',
    { class: `st-offer${x.tone ? ` r${x.tone}` : ''}` },
    h('span', { class: 'st-pic' }, x.icon),
    h('b', {}, x.name),
    x.kind ? h('i', {}, x.kind) : null,
    h('div', { class: 'st-text' }, ...x.text),
    x.buy,
  );
/** Les offres, et de quoi en voir d'autres. */
function offers(v: HaltView, id: StallId, list: Offer[], empty: string): HTMLElement {
  const price = stallPrice(v.state, id);
  const act: HaltAct = { do: 'reroll', stall: id };
  const why = haltProblem(v.state, act, v.world);
  return h(
    'div',
    { class: 'st-stall' },
    list.length > 0
      ? h('div', { class: 'st-offers' }, ...list.map(offerCard))
      : h('p', { class: 'gp-hint' }, empty),
    id === 'cadeau'
      ? null
      : h(
          'div',
          { class: 'st-more' },
          button(
            `Voir d’autres offres · ${price.works ? priceTag(price.works) : po(price.gold)}`,
            () => v.deal(act),
            { disabled: why ?? false, title: why ?? 'Un peu plus cher à chaque fois' },
          ),
        ),
  );
}

/** Le contenu d'un cadeau, en clair. */
function prizeOffer(v: HaltView, x: RoadPrize, take: () => void): Offer {
  const { state: s, world } = v;
  const buy = button('Prendre', take, { primary: true });
  if (x.kind === 'gold') return { icon: paint('or'), name: po(x.po), kind: 'Or', text: [], buy };
  if (x.kind === 'works')
    return { icon: paint('pieces'), name: `${x.n} ferraille`, kind: 'Ferraille', text: [], buy };
  if (x.kind === 'cures') {
    const c = cureById(x.cure);
    return {
      icon: goodsIcon(x.cure),
      name: `${x.qty} × ${c?.name ?? ''}`,
      kind: 'Soins',
      text: [h('small', {}, `${cureHp(s, x.cure)} PV chacun, dans la réserve commune.`)],
      buy,
    };
  }
  if (x.kind === 'card') {
    const c = roadCardById(x.card);
    return {
      icon: roadCardIcon(x.card),
      name: c?.name ?? '',
      kind: c ? `Carte ${rarityName(c).toLowerCase()} · ${cardKind(c)}` : '',
      text: c ? [h('small', {}, c.effect), answersLine(s, c)] : [],
      ...(c ? { tone: c.rarity } : {}),
      buy,
    };
  }
  const r = x.reward;
  const cure = cureById(r.id);
  const who = r.id === 'or' || cure ? undefined : holderOf(s, world, r.id);
  return {
    icon: goodsIcon(r.id),
    name: r.label,
    kind: itemById(r.id).rune ? 'Rune' : 'Objet',
    text: [
      h(
        'small',
        {},
        cure ? `${cureHp(s, cure.id)} PV chacun, dans la réserve commune.` : r.description,
      ),
      who
        ? h('small', { class: 'plus' }, `${servesLine(s, world, r.id)} Dans le sac de ${who.name}.`)
        : null,
    ],
    buy,
  };
}

/** Les cadeaux de cette halte : une chose parmi trois, chaque fois. */
export function giftRows(v: HaltView): HTMLElement[] {
  return (v.state.road?.market?.gifts ?? []).flatMap((g, gift) => [
    h('h3', { class: 'st-gift' }, stallImg('cadeau'), `${g.why}. Une seule chose :`),
    offers(
      v,
      'cadeau',
      g.options.map((x, index) => prizeOffer(v, x, () => v.deal({ do: 'gift', gift, index }))),
      '',
    ),
  ]);
}

// ---------------------------------------------------------------------------------------------
// Chaque étal
// ---------------------------------------------------------------------------------------------

/** Une ligne courte : image, nom, effet, prix. */
const line = (icon: HTMLElement | null, name: string, text: Child[], buy: HTMLElement) =>
  h('div', { class: 'rr-good st-line' }, icon, h('span', {}, h('b', {}, name), ...text), buy);

export function goodStall(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const goods = s.road?.market?.goods ?? [];
  const runes = BASIC_RUNES.filter((id) => !thingUseless(s, world, id));
  const kindOf = (id: string): string => {
    const e = SHOP.find((x) => x.id === id);
    if (itemById(id).rune) return 'Rune';
    return e?.category === 'consumable' ? 'Ne sert qu’une fois' : 'Objet';
  };
  return [
    offers(
      v,
      'marchand',
      goods.map((id) => ({
        icon: goodsIcon(id),
        name: itemById(id).name,
        kind: kindOf(id),
        text: [
          h('small', {}, itemById(id).description),
          h('small', { class: 'plus' }, servesLine(s, world, id)),
        ],
        buy: buy(po(goodPrice(s, id) / 100), { do: 'good', item: id }),
      })),
      'Plus rien sur la table.',
    ),
    ...(runes.length > 0
      ? [
          h('h3', {}, 'Toujours en vente'),
          ...runes.map((id) =>
            line(
              goodsIcon(id),
              itemById(id).name,
              [h('small', { class: 'plus' }, servesLine(s, world, id))],
              buy(po(goodPrice(s, id) / 100), { do: 'good', item: id }),
            ),
          ),
        ]
      : []),
    ...arms(v, 'good'),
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
    ...sellRows(v),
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

/** Ce que chacun a en trop, à la moitié du prix. */
function sellRows(v: HaltView): HTMLElement[] {
  const bags = v.state.creatures
    .filter((c) => c.side === 'party' && !c.npcAlly && !c.structure && !c.dead)
    .flatMap((c) => sellable(c).map((x) => ({ c, x })));
  if (bags.length === 0) return [];
  return [
    h('h3', {}, 'Vendre, à la moitié du prix'),
    ...bags.map(({ c, x }) =>
      line(
        goodsIcon(x.id),
        `${itemById(x.id).name}${x.qty > 1 ? ` × ${x.qty}` : ''}`,
        [h('small', {}, `Dans le sac de ${c.name}`)],
        button(`Vendre ${po(x.po)}`, () => v.deal({ do: 'sell', item: x.id, who: c.id })),
      ),
    ),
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
          'aux haltes suivantes, un wagon coûte 1 ferraille de plus, et le reste 10 % de plus',
        ),
      ),
      pick: (who) => v.deal({ do: 'extort', ...(who ? { who } : {}) }),
    }),
  ];
}

/** Armes de base : à qui l'on clique, elle va dans son sac. */
export function arms(v: HaltView, how: 'good' | 'craft'): HTMLElement[] {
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
              title: why ?? `Dans le sac de ${c.name}`,
            }),
          ),
        ),
      ),
    ];
  });
  if (rows.length === 0) return [];
  return [
    h(
      'details',
      { class: 'st-fold' },
      h('summary', {}, how === 'craft' ? 'Fabriquer une arme de base' : 'Armes de base'),
      h(
        'p',
        { class: 'gp-hint' },
        'Cliquez sur celui qui la reçoit. On change d’arme depuis son sac, ou en combat pour 1 action.',
      ),
      h('div', { class: 'st-arms' }, ...rows),
    ),
  ];
}

export function cardStall(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const market = s.road?.market;
  const list = market?.cards ?? [];
  return [
    h(
      'p',
      { class: 'gp-hint' },
      market?.taught
        ? 'Il a donné sa leçon. Les suivantes se paient.'
        : 'Une carte, offerte. Elle sert jusqu’au bout de la Route ; celles qui portent la même marque se renforcent.',
    ),
    offers(
      v,
      'entraineur',
      list.flatMap((id) => {
        const x = roadCardById(id);
        if (!x) return [];
        return [
          {
            icon: roadCardIcon(id),
            name: x.name,
            kind: `${rarityName(x)} · ${cardKind(x)}`,
            text: [h('small', {}, x.effect), answersLine(s, x)],
            tone: x.rarity,
            buy: buy(market?.taught ? po(cardPrice(s, id) / 100) : 'Apprendre', {
              do: 'card',
              card: id,
            }),
          },
        ];
      }),
      'Plus une carte.',
    ),
  ];
}

const MAN_TEXT: Readonly<Record<string, string>> = {
  'garde-bouclier': 'Il se tient contre quelqu’un, et pare pour lui : +2 à la CA.',
  'garde-hallebarde': 'Il frappe à 10 ft : personne ne prend pied à côté de lui sans le sentir.',
  'garde-archer': 'Arc long, 100 ft. Il tire sur les conducteurs, et tient mal au contact.',
};
export function mercStall(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  const list = s.road?.market?.offers ?? [];
  const pilot = pilotAboard(s);
  const men = s.creatures.filter(
    (c) => c.npcAlly && !c.helper && !c.dead && c.templateId.startsWith('garde'),
  ).length;
  const one = (x: MercOffer, index: number): Offer => {
    const pay = buy(po(offerGold(s, x)), { do: 'hire', index });
    if (x.kind === 'drill') {
      const d = DRILLS[x.drill];
      return {
        icon: portraitImg(x.rider),
        name: `${companionSpec(x.rider).name} : ${d.name}`,
        kind: 'Une leçon, pour toute la Route',
        text: [h('small', { class: 'plus' }, d.effect)],
        buy: pay,
      };
    }
    if (x.kind === 'pilot') {
      const p = pilotOfTemplate(x.id);
      return {
        icon: portraitImg(x.id),
        name: p.name,
        kind: `Aux rênes, à la place de ${pilot?.name ?? 'personne'}`,
        text: [
          h('small', { class: 'plus' }, p.strong),
          p.weak ? h('small', { class: 'moins' }, p.weak) : null,
        ],
        buy: pay,
      };
    }
    const t = world.templates[x.id];
    return {
      icon: portraitImg(x.id),
      name: t?.name ?? 'Un garde',
      kind: `Homme d’armes · ${t?.hpMax ?? 0} PV · CA ${t?.ac ?? 0}`,
      text: [h('small', { class: 'plus' }, MAN_TEXT[x.id] ?? '')],
      buy: pay,
    };
  };
  return [
    h(
      'p',
      { class: 'gp-hint' },
      `Hommes d’armes à bord : ${men}/${guardsMax(s)}. Ils se battent seuls, et meurent pour de bon.`,
    ),
    offers(v, 'mercenaires', list.map(one), 'Plus personne au comptoir.'),
    ...(pilot
      ? [
          line(
            portraitImg(pilot.templateId),
            `Former ${pilot.name}`,
            [
              h(
                'small',
                { class: 'plus' },
                'Ses points faibles redeviennent normaux ; avec des rênes neuves, tous ses ordres sont forts. +10 PV pour Grand-Mère.',
              ),
            ],
            buy(po(trainGold(s)), { do: 'train' }),
          ),
        ]
      : []),
  ];
}

export function wagonStall(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  const list = s.road?.market?.wagons ?? [];
  return [
    h('h3', {}, 'Wagons à vendre'),
    offers(
      v,
      'atelier',
      list.map((kind) => {
        const def = WAGONS[kind];
        return {
          icon: null,
          name: def.name,
          kind: `${def.hp} PV · ${WAGON_RARITY[def.rarity]}`,
          text: [h('small', { class: 'plus' }, def.text), h('small', { class: 'moins' }, def.weak)],
          tone: def.rarity,
          buy: buy(priceTag(wagonPrice(s, kind)), { do: 'buy', wagon: kind }),
        };
      }),
      'Plus rien à vendre.',
    ),
  ];
}

// ---------------------------------------------------------------------------------------------
// Les soins
// ---------------------------------------------------------------------------------------------

export function healStall(v: HaltView, buy: Buy): HTMLElement[] {
  const s = v.state;
  return [
    offers(
      v,
      'soigneur',
      (s.road?.market?.cures ?? []).map((x, index) => {
        const c = cureById(x.cure);
        return {
          icon: goodsIcon(x.cure),
          name: `${x.qty} × ${c?.name ?? ''}`,
          kind: 'Pour la réserve commune',
          text: [
            h('small', { class: 'plus' }, `${cureHp(s, x.cure)} PV chacun, à boire à la halte.`),
          ],
          buy: buy(po(packGold(s, x)), { do: 'pack', index }),
        };
      }),
      'Plus une fiole.',
    ),
    ...roster(v, buy),
  ];
}

/** La réserve commune, puis chacun des vôtres : un clic, une fiole. */
export function roster(v: HaltView, buy: Buy): HTMLElement[] {
  const { state: s, world } = v;
  // Le pilote ne prend pas de coups : il est sur le dos de Grand-Mère.
  const ours = s.creatures.filter(
    (c) => c.side === 'party' && !c.dead && !c.structure && !isRiding(c),
  );
  const cures = curesOf(s);
  const healer = stallOpen(s, 'soigneur');
  const weak = ours.filter((c) => c.worn || c.falls);
  const drink = (c: Creature, id: CureId, max: number): HTMLElement =>
    button(
      `+${Math.min(cureHp(s, id), max - c.hp)}`,
      () => v.deal({ do: 'cure', cure: id, id: c.id }),
      {
        title: `${cureById(id)?.name ?? ''} : ${cureHp(s, id)} PV`,
      },
    );
  const row = (c: Creature): HTMLElement => {
    const max = maxHpOf(world, c);
    const hurt = c.hp < max;
    return h(
      'div',
      { class: 'rr-wagon-head rr-care st-care' },
      h('b', {}, c.name),
      bar(c.hp, max),
      h('span', {}, `${c.hp}/${max} PV`),
      h(
        'span',
        { class: 'rr-move' },
        ...(hurt
          ? cures.map((x) => {
              const el = drink(c, x.cure, max);
              el.prepend(goodsIcon(x.cure) ?? '');
              el.classList.add('st-sip');
              return el;
            })
          : []),
        hurt && healer
          ? buy(`+${Math.min(HEAL_HP, max - c.hp)} PV · ${po(healGold(s))}`, {
              do: 'heal',
              id: c.id,
            })
          : null,
        healer && (c.worn || c.falls)
          ? buy(`Une chute de moins · ${po(mendGold(s))}`, { do: 'mend', id: c.id })
          : null,
        hurt || c.worn || c.falls ? null : h('span', { class: 'gp-sub' }, 'en forme'),
      ),
    );
  };
  return [
    h(
      'div',
      { class: 'st-pool' },
      h('b', {}, 'La réserve'),
      ...(cures.length > 0
        ? cures.map((x) =>
            h(
              'span',
              { class: 'cpt', title: `${cureById(x.cure)?.name ?? ''} : ${cureHp(s, x.cure)} PV` },
              goodsIcon(x.cure),
              h('b', {}, `${x.qty}`),
              h('small', {}, `de ${cureHp(s, x.cure)} PV`),
            ),
          )
        : [h('small', {}, 'Vide. Le soigneur en vend, la Serre en donne.')]),
      cures.length > 0 ? h('small', {}, `${curesTotal(s)} PV en tout`) : null,
    ),
    ...ours.map(row),
    ...(weak.length > 0
      ? [
          h(
            'p',
            { class: 'rr-worn' },
            `${weak.map((c) => `${c.name} : ${wornText(c)}`).join(' · ')}. « À tout » : CA, attaques, DD, sauvegardes, Perception et compétences. Seul un soigneur l’efface, chute par chute.`,
          ),
        ]
      : []),
  ];
}

export const bar = (now: number, top: number): HTMLElement =>
  h(
    'span',
    { class: `rr-bar${now / top <= 0.35 ? ' low' : ''}` },
    h('i', { style: `width:${Math.max(0, Math.round((100 * now) / top))}%` }),
  );

/** Ce que l'on a en poche pour cet étal. */
export const coinOf = (s: GameState, id: StallId): HTMLElement | null =>
  STALLS[id].coin === 'ferraille'
    ? concept('pieces', `${s.survival?.works?.points ?? 0}`)
    : STALLS[id].coin === 'or'
      ? concept('or', po(s.money / 100))
      : null;
