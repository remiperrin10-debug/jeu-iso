/** Rogue Riders, lot B : l'or, les trois récompenses, les cartes, les armes et les objets uniques. */
import { describe, expect, it } from 'vitest';
import {
  CARDS_SOLD,
  ELITES,
  FINDS,
  PLANKS_HP,
  PURSE_GOLD,
  ROAD_CARDS,
  ROAD_EVENTS,
  MIGHTY_SCROLLS,
  SHOP,
  START_GOLD,
  WAGONS,
  addWagon,
  adjustDamage,
  ahead,
  answersTo,
  applyIntent,
  chariotsOf,
  createRoadState,
  drawCard,
  drawThing,
  drive,
  firebolt,
  giveCard,
  giveFind,
  giveThing,
  goodPrice,
  haltProblem,
  hasCard,
  heldBonus,
  isRepeat,
  kitSpec,
  liftFallen,
  maxHpOf,
  onConvoy,
  engineSpent,
  spendEngine,
  OFFERS,
  cardPrice,
  openStalls,
  orderQuality,
  ourGuns,
  pursuitWon,
  roadCardById,
  roadRound,
  roadWatch,
  startTurn,
  swept,
  usersOf,
  wagonsOf,
  worldFor,
} from '../src/index.ts';
import type { Creature, Ctx, GameState, RoadCardId, Stop, World } from '../src/index.ts';
import { apply, arenaWorld, takePrize } from './helpers/combat.ts';
import { constantRoller } from './helpers/survie.ts';

const world: World = arenaWorld(5, 5);
const road = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('pas de route');
  return s.road;
};
const ctxOf = (s: GameState, die20 = 10): Ctx => ({
  s,
  world: worldFor(world, s),
  dice: constantRoller(die20),
  events: [],
});
const fresh = (kit: Parameters<typeof kitSpec>[0] = 'ost', companions = ['bram', 'aldis']) => {
  let s = createRoadState(world, { seed: 5, calm: true });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions }, world);
  return structuredClone(apply(s, { type: 'roadDepart' }, world));
};
function facing(pursuit: string, s = fresh(), more: Partial<Stop> = {}): GameState {
  const to = ahead(road(s).trip as NonNullable<GameState['road']>['trip'] & object)[0] as Stop;
  Object.assign(to, { kind: 'chasse', pursuit, ...more });
  delete to.foot;
  delete to.way;
  let g = apply(s, { type: 'roadHalt', act: { do: 'travel', to: to.id } }, world);
  if (road(g).step === 'offer') g = apply(g, { type: 'roadAnswer', answer: 'refuse' }, world);
  return structuredClone(g);
}
const won = (s: GameState): GameState => {
  for (const c of s.creatures) if (c.side === 'enemy') Object.assign(c, { dead: true, hp: 0 });
  pursuitWon(ctxOf(s));
  s.combat = null;
  return s;
};
const withCards = (s: GameState, ...ids: RoadCardId[]): GameState => {
  for (const id of ids) giveCard(ctxOf(s), id);
  return s;
};
const pilot = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.name === 'Cocher');
  if (!c) throw new Error('pas de pilote');
  return c;
};
const foe = (s: GameState): Creature => {
  const c = s.creatures.find((x) => x.side === 'enemy' && !x.dead);
  if (!c) throw new Error('personne en face');
  return c;
};
const turn = (s: GameState, id: string): GameState => {
  if (!s.combat) throw new Error('pas de combat');
  s.combat.activeId = id;
  s.combat.actionsLeft = 3;
  return s;
};
const shop = (s: GameState): GameState => {
  road(s).step = 'halt';
  road(s).site = { kind: 'marchand' };
  openStalls(ctxOf(s, 7), ['marchand', 'entraineur']);
  return s;
};

describe('Un cadeau après un combat gagné', () => {
  it('une carte, un objet, de l’or ; on ne repart pas sans choisir', () => {
    const s = won(facing('meute'));
    const list = road(s).market?.gifts?.[0]?.options ?? [];
    expect(list.map((x) => x.kind)).toEqual(['card', 'thing', 'gold']);
    const next = ahead(road(s).trip!)[0]!;
    const r = applyIntent(s, { type: 'roadHalt', act: { do: 'travel', to: next.id } }, world);
    expect(r.ok).toBe(false);
    const cash = s.money;
    const gift = (index: number): GameState =>
      apply(s, { type: 'roadHalt', act: { do: 'gift', gift: 0, index } }, world);
    const gold = gift(2);
    expect(gold.money).toBe(cash + 100 * PURSE_GOLD[1]);
    expect(road(gold).market?.gifts ?? []).toHaveLength((road(s).market?.gifts?.length ?? 1) - 1);
    const card = gift(0);
    expect(road(card).cards).toHaveLength(1);
    expect(card.money).toBe(cash);
  });

  it('le combat paie aussi en or, et l’élite tombée donne une carte rare au moins', () => {
    const s = facing('meute', fresh(), { elite: 'horloger' });
    const cash = s.money;
    won(s);
    expect(s.money).toBeGreaterThan(cash);
    expect(road(s).event?.id).toBe('prise-horloger');
    const first = road(s).market?.gifts?.[0]?.options[0];
    expect(
      first?.kind === 'card' && (roadCardById(first.card)?.rarity ?? 0),
    ).toBeGreaterThanOrEqual(2);
  });

  it('un objet tiré sert à quelqu’un, et arrive dans son sac', () => {
    for (let k = 1; k <= 6; k++) {
      const s = fresh();
      const ctx = ctxOf(s, k);
      const r = drawThing(ctx);
      if (r.id === 'or') continue;
      expect(usersOf(s, ctx.world, r.id).length).toBeGreaterThan(0);
      giveThing(ctx, r);
      const bags = s.creatures.flatMap((c) => c.inventory.map((i) => i.itemId));
      expect([...bags, ...(s.survival?.hero?.permanent ?? [])]).toContain(r.id);
    }
  });
});

describe('Le marchand et l’entraîneur', () => {
  it('proposent trois cartes et trois articles de l’acte, au prix des livres', () => {
    const s = shop(fresh());
    const { goods = [], cards = [] } = road(s).market ?? {};
    expect(cards).toHaveLength(CARDS_SOLD);
    expect(new Set(cards).size).toBe(CARDS_SOLD);
    expect(goods).toHaveLength(OFFERS);
    for (const id of goods) {
      const e = SHOP.find((x) => x.id === id);
      // Sauf les parchemins puissants, un ou deux rangs au-dessus de l'équipe.
      if (!Object.values(MIGHTY_SCROLLS).flat().includes(id))
        expect(e?.minWave).toBeLessThanOrEqual(2);
      expect(goodPrice(s, id)).toBe(e?.price);
    }
    // Au troisième acte, il a ce qu'il n'avait pas au premier.
    const late = fresh();
    road(late).trip!.act = 3;
    const rare = (road(shop(late)).market?.goods ?? []).filter(
      (id) => (SHOP.find((x) => x.id === id)?.minWave ?? 0) > 6,
    );
    expect(rare.length).toBeGreaterThan(0);
  });

  it('on paie en or, une seule fois pour ce qui dure', () => {
    let s = shop(fresh());
    const id = road(s).market!.goods![0]!;
    s.money = 0;
    expect(haltProblem(s, { do: 'good', item: id }, worldFor(world, s))).toMatch(/Il faut/);
    s.money = 100000;
    s = apply(s, { type: 'roadHalt', act: { do: 'good', item: id } }, world);
    expect(s.money).toBe(100000 - goodPrice(s, id));
    expect(road(s).market?.goods).not.toContain(id);
    // La première carte est offerte, la suivante se paie.
    const [card, next] = road(s).market!.cards!;
    const cash = s.money;
    s = apply(s, { type: 'roadHalt', act: { do: 'card', card: card! } }, world);
    expect(s.money).toBe(cash);
    const price = cardPrice(s, next!);
    s = apply(s, { type: 'roadHalt', act: { do: 'card', card: next! } }, world);
    expect(s.money).toBe(cash - price);
    expect(hasCard(s, card!)).toBe(true);
    expect(road(s).market?.cards).not.toContain(card);
    // L'intendant de la survie, lui, n'est pas là.
    expect(applyIntent(s, { type: 'careFor', patientId: null }, world).ok).toBe(false);
  });

  it('le tampon de la Douane fait baisser les prix', () => {
    const s = shop(fresh());
    const id = 'rune-frappe';
    const before = goodPrice(s, id);
    giveFind(ctxOf(s), 'tampon');
    expect(goodPrice(s, id)).toBeLessThan(before);
  });
});

describe('Les cartes', () => {
  it('trente cartes, quatre familles, trois raretés ; les marques se répondent', () => {
    expect(new Set(ROAD_CARDS.map((x) => x.id)).size).toBe(30);
    for (const tag of ['chute', 'feu', 'ordre', 'baliste'] as const)
      expect(ROAD_CARDS.filter((x) => x.tags.includes(tag)).length).toBeGreaterThanOrEqual(5);
    const s = withCards(fresh(), 'vive', 'cuir');
    expect(answersTo(s, roadCardById('trainee')!).map((x) => x.id)).toEqual(['vive']);
    const seen = new Set<string>();
    for (let n = 1; n <= 100; n++) seen.add(drawCard(ctxOf(s, n))?.id ?? '');
    expect(seen.has('vive')).toBe(false);
  });

  it('Grand-Mère et les wagons, même futurs, gagnent des PV', () => {
    const s = fresh();
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId)!;
    const [hp, wagon] = [maxHpOf(world, beast), wagonsOf(s)[0]!.hpMax];
    withCards(s, 'cuir', 'planches');
    expect(maxHpOf(world, beast)).toBe(hp + 25);
    expect(wagonsOf(s)[0]!.hpMax).toBe(wagon + PLANKS_HP);
    addWagon(ctxOf(s), 'forge');
    expect(wagonsOf(s).at(-1)!.hpMax).toBe(WAGONS.forge.hp + PLANKS_HP);
  });

  it('le feu : plus vif contre eux, moins contre les vôtres', () => {
    const s = facing('meute');
    const me = s.creatures.find((c) => c.companion === 'bram')!;
    const [a, b] = [
      adjustDamage(ctxOf(s), foe(s), 8, 'fire'),
      adjustDamage(ctxOf(s), me, 8, 'fire'),
    ];
    withCards(s, 'vive', 'baches', 'incendiaires');
    expect(adjustDamage(ctxOf(s), foe(s), 8, 'fire')).toBe(a + 3);
    expect(adjustDamage(ctxOf(s), me, 8, 'fire')).toBe(Math.max(0, b - 5));
    const c = foe(s);
    c.hp = 40;
    firebolt(ctxOf(s, 4), c);
    expect(c.hp).toBe(40 - 4 - 3);
  });

  it('les ordres : rênes, mesure, baguettes et tambour', () => {
    const s = facing('meute');
    const me = pilot(s);
    const round = s.combat?.round ?? 1;
    road(s).given = [{ round: round - 1, by: me.id, kind: 'brake' }];
    withCards(s, 'renes', 'mesure');
    giveFind(ctxOf(s), 'baguettes');
    expect(isRepeat(s, 'brake')).toBe(false);
    // Les baguettes effacent la répétition ; les rênes seules ne suffisent pas à rendre l'ordre fort.
    expect(orderQuality(s, me, 'brake')).toMatchObject({
      grade: 'normal',
      why: ['+ rênes neuves'],
    });
    road(s).order = { round, by: me.id, kind: 'steady' };
    expect(heldBonus(s)).toEqual({ attack: 1, ac: 1 });
    giveFind(ctxOf(s), 'tambour');
    expect(heldBonus(s)).toEqual({ attack: 2, ac: 1 });
  });

  it('un ordre réussi donne des PV temporaires ; la barrière brise ce que le frein emporte', () => {
    const s = facing('meute');
    withCards(s, 'ensemble');
    giveFind(ctxOf(s), 'barriere');
    turn(s, pilot(s).id);
    const hp = chariotsOf(s).map((v) => v.hp);
    drive(ctxOf(s, 19), pilot(s), 'brake');
    const bram = s.creatures.find((c) => c.companion === 'bram')!;
    expect(bram.tempHp).toBeGreaterThanOrEqual(6);
    expect(chariotsOf(s).some((v, i) => v.hp < (hp[i] ?? 0))).toBe(true);
  });

  it('les chutes : ils ont peur, et la Route brûle', () => {
    const s = withCards(facing('meute'), 'prend', 'brule');
    const [a, b] = s.creatures.filter((c) => c.side === 'enemy' && !c.dead);
    if (!a || !b) throw new Error();
    b.pos = { ...a.pos, x: a.pos.x + 1 };
    b.hp = 60;
    swept(ctxOf(s, 6), a);
    expect(a.dead).toBe(true);
    expect(b.frightened).toBe(1);
    expect(b.hp).toBeLessThan(60);
  });

  it('au début du combat : tendre, serment, ceinturons, sans s’ajouter d’un combat à l’autre', () => {
    let s = withCards(fresh(), 'chemin', 'serment', 'ceinturons');
    for (let k = 0; k < 2; k++) {
      s = facing('meute', s);
      const bram = s.creatures.find((c) => c.companion === 'bram')!;
      expect(road(s).tender).toBe(true);
      expect(bram.edge).toMatchObject({ attack: 1, damage: 2 });
      expect(bram.tempHp).toBe(8);
      if (k === 0) s = takePrize(won(s), world, 2);
    }
  });

  it('la seconde salve, et une chute qui affaiblit moins', () => {
    const s = withCards(facing('meute'), 'salve', 'personne');
    const gun = ourGuns(s)[0]!;
    spendEngine(ctxOf(s), gun);
    expect(engineSpent(s, gun)).toBe(false);
    spendEngine(ctxOf(s), gun);
    expect(engineSpent(s, gun)).toBe(true);
    const bram = s.creatures.find((c) => c.companion === 'bram')!;
    bram.downed = true;
    liftFallen(ctxOf(s));
    expect(bram.worn).toBe(0.5);
  });
});

describe('Douze objets uniques', () => {
  it('chacun se prend quelque part, une seule fois', () => {
    const given = ROAD_EVENTS.flatMap((e) => e.options.flatMap((o) => o.ok.find ?? []));
    expect([...given].sort()).toEqual(FINDS.map((x) => x.id).sort());
    for (const id of Object.keys(ELITES))
      expect(
        ROAD_EVENTS.find((e) => e.id === `prise-${id}`)?.options.filter((o) => o.ok.find),
      ).toHaveLength(2);
    const s = fresh();
    giveFind(ctxOf(s), 'chat');
    giveFind(ctxOf(s), 'chat');
    expect(road(s).finds).toEqual(['chat']);
  });

  it('la nappe fait tomber le premier qui aborde, une fois par round', () => {
    const s = facing('meute');
    giveFind(ctxOf(s), 'nappe');
    const [a, b] = s.creatures.filter((c) => c.side === 'enemy' && !c.dead);
    if (!a || !b) throw new Error();
    a.pos = { x: 11, y: 8, layer: 0 };
    expect(onConvoy(a.pos)).toBe(true);
    roadWatch(ctxOf(s));
    expect(a.prone).toBe(true);
    b.pos = { x: 11, y: 10, layer: 0 };
    roadWatch(ctxOf(s));
    expect(b.prone).toBeFalsy();
  });

  it('le chat repêche le premier des vôtres, une fois par combat', () => {
    const s = facing('meute');
    giveFind(ctxOf(s), 'chat');
    const bram = s.creatures.find((c) => c.companion === 'bram')!;
    const points = bram.heroPoints;
    swept(ctxOf(s), bram);
    expect(bram.leftBehind).toBeFalsy();
    expect(bram.heroPoints).toBe(points);
    bram.heroPoints = 0;
    swept(ctxOf(s), bram);
    expect(bram.leftBehind).toBe(true);
  });

  it('les montres : une action de plus au premier round', () => {
    const s = facing('meute');
    giveFind(ctxOf(s), 'montres');
    const bram = s.creatures.find((c) => c.companion === 'bram')!;
    startTurn(ctxOf(s), bram.id);
    expect(s.combat?.actionsLeft).toBe(4);
    s.combat!.round = 2;
    startTurn(ctxOf(s), bram.id);
    expect(s.combat?.actionsLeft).toBe(3);
  });

  it('le mangonneau tire au round 2', () => {
    const s = facing('meute');
    giveFind(ctxOf(s), 'mangonneau');
    s.combat!.round = 2;
    const ctx = ctxOf(s, 3);
    roadRound(ctx);
    expect(ctx.events.some((e) => e.type === 'roadCall' && /Horloger/.test(e.text))).toBe(true);
  });
});

it('trente pièces d’or au départ', () => {
  expect(createRoadState(world, { seed: 2 }).money).toBe(100 * START_GOLD);
});
