/** Rogue Riders, lot 8 : appeler une créature qu'on a libérée (data/beasts.ts), une fois par combat. */
import type { Ctx } from '../combat/core.ts';
import { applyDamage, fail, log, rollDice, setProne } from '../combat/core.ts';
import { BEASTS, BEAST_LIST, beastFlag } from '../data/beasts.ts';
import type { BeastId } from '../data/beasts.ts';
import { toPos } from '../grid/mapIndex.ts';
import { sees } from '../vision/view.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { call, hurtVehicle, jolt } from './falls.ts';
import { ROADSIDE, ROAD_MAP, chariotsOf, ridersOf } from './layout.ts';
import type { RoadVehicle } from './types.ts';

export const freedBeasts = (s: GameState): BeastId[] =>
  BEAST_LIST.filter((b) => s.road?.flags?.includes(beastFlag(b.id))).map((b) => b.id);

export const beastChars = (s: GameState): RoadVehicle[] =>
  chariotsOf(s).filter((v) => v.leaving === undefined);

const foes = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      !c.dead &&
      !c.leftBehind &&
      !c.structure &&
      c.mapId === ROAD_MAP &&
      c.hp > 0,
  );
export const beastFoes = (s: GameState, world: World, me: Creature): Creature[] =>
  foes(s).filter((c) => sees(s, world, me, c) > 0);

/** Pourquoi on ne peut pas l'appeler, ou null. */
export function callProblem(s: GameState, world: World, me: Creature, id: BeastId): string | null {
  const road = s.road;
  if (!road || road.step !== 'chase' || !s.combat || me.mapId !== ROAD_MAP) return 'Pas ici.';
  if (!freedBeasts(s).includes(id)) return 'Elle n’est pas libre.';
  if (road.called) return 'Une seule fois par combat.';
  if (me.npcAlly || me.structure) return 'Elle ne connaît que votre équipe.';
  if (id === 'ver' && road.scene) return 'Il lui faut un char.';
  if (id === 'ver' && beastChars(s).length === 0) return 'Aucun char sur la route.';
  if (id === 'raie' && foes(s).length === 0) return 'Personne à qui faire de l’ombre.';
  return id === 'echassiere' && beastFoes(s, world, me).length === 0 ? 'Personne en vue.' : null;
}

function arrive(ctx: Ctx, id: BeastId, at?: { x: number; y: number }): void {
  call(ctx, `${BEASTS[id].name} !`, 'good');
  log(ctx, 'info', BEASTS[id].call);
  ctx.events.push({ type: 'roadBeast', beast: id, ...(at ? { at } : {}) });
}

export function callBeast(ctx: Ctx, me: Creature, id: BeastId, targetId?: string): void {
  const s = ctx.s;
  const road = s.road;
  const why = callProblem(s, ctx.world, me, id);
  if (why || !road) fail('not_allowed', why ?? 'Pas ici.');
  if (id === 'ver') {
    const v = beastChars(s).find((x) => x.id === targetId);
    if (!v) fail('invalid_target', 'Sous quel char ?');
    road.called = true;
    arrive(ctx, 'ver', { x: v.x + 2, y: v.y + 1 });
    const aboard = ridersOf(s, v);
    hurtVehicle(ctx, v, rollDice(ctx, 8, 8).total, 'Monsieur Lent');
    v.plan = { kind: 'hold' };
    jolt(ctx, aboard, 20, 'Monsieur Lent', () => true);
    return;
  }
  if (id === 'raie') {
    road.called = true;
    arrive(ctx, 'raie');
    for (const c of foes(s)) {
      c.frightened = Math.max(c.frightened, 2);
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Effrayé 2' });
    }
    road.fuses = [];
    return;
  }
  const c = beastFoes(s, ctx.world, me).find((x) => x.id === targetId);
  if (!c) fail('invalid_target', 'Qui doit-elle emporter ?');
  road.called = true;
  arrive(ctx, 'echassiere', { x: c.pos.x, y: c.pos.y });
  if (c.chief || c.templateId === 'zenith-midi') {
    applyDamage(ctx, c, rollDice(ctx, 8, 8).total, false, 0, 'bludgeoning');
    if (!c.dead && c.hp > 0) setProne(ctx, c, 'Berthe');
    return;
  }
  ctx.events.push({ type: 'fell', creatureId: c.id, from: toPos(c.pos), to: null, away: 'taken' });
  c.leftBehind = true;
  c.mapId = ROADSIDE;
  road.tally = { ...road.tally, thrown: road.tally.thrown + 1 };
  log(ctx, 'turn', `Berthe emporte ${c.name}. On l’entend protester un moment.`);
}
