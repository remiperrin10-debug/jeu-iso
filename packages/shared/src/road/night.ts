/**
 * Rogue Riders, lot 3 : la nuit a rattrapé le convoi. Pas de chars : le noir remonte le convoi depuis
 * la queue, à chaque round, et ceux qu'il a déjà pris y marchent. On tient jusqu'à la lueur, en
 * restant dans la lumière, en galopant, ou en abandonnant un wagon à la nuit. Inventions du jeu.
 *
 * Le noir est une zone de Ténèbres (Player Core p. 322) : la vision s'en charge.
 */
import { enroll } from '../combat/bosses.ts';
import type { Ctx } from '../combat/core.ts';
import { applyDamage, log, rollDice } from '../combat/core.ts';
import { HUSK_BEARER, HUSK_BRUTE, HUSK_ID } from '../data/roadFoes.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Cell } from '../grid/types.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { forgetVision } from '../vision/view.ts';
import { call } from './falls.ts';
import {
  CONVOY_BOTTOM,
  CONVOY_TOP,
  convoyEnd,
  ROAD_H,
  ROAD_MAP,
  ROAD_W,
  onConvoy,
} from './layout.ts';
import { pursuitOf } from './stages.ts';

export const NIGHT_ZONE = 'nuit';
/** Cases que le noir gagne chaque round. */
export const NIGHT_STEP = 3;
/** Cases qu'un galop lui reprend. */
export const NIGHT_BACK = 5;
/** Éteints en même temps sur le convoi. */
const CROWD = 9;
const HUSK_GROUP = 'poursuite';

export const isNight = (s: Pick<GameState, 'road'>): boolean => !!pursuitOf(s).dark;

export const inNight = (s: GameState, p: { x: number }): boolean =>
  s.road?.dark !== undefined && p.x >= s.road.dark;

/** Place le noir à partir de cette colonne. */
export function setNight(ctx: Ctx, x: number): void {
  const s = ctx.s;
  if (!s.road) return;
  s.road.dark = Math.max(2, Math.min(convoyEnd(s) + 3, x));
  const cells = [];
  for (let cx = s.road.dark; cx < ROAD_W; cx++)
    for (let y = 0; y < ROAD_H; y++) cells.push({ x: cx, y, layer: 0 as const });
  s.zones = [
    ...s.zones.filter((z) => z.id !== NIGHT_ZONE),
    {
      id: NIGHT_ZONE,
      kind: 'darkness',
      mapId: ROAD_MAP,
      cells,
      dc: 0,
      casterId: '',
      endsRound: 999,
      rank: 10,
    },
  ];
  forgetVision(s);
}

/** Où ils se hissent : un bord du convoi, dans le noir ; sinon, la queue. */
function climbCells(ctx: Ctx): Cell[] {
  const s = ctx.s;
  const index = ctx.world.maps[ROAD_MAP];
  if (!index) return [];
  const end = convoyEnd(s);
  const from = Math.min(s.road?.dark ?? end, end - 2);
  return index.def.cells.filter(
    (c) =>
      c.walkable &&
      onConvoy(c) &&
      c.x >= from &&
      (c.y === CONVOY_TOP || c.y === CONVOY_BOTTOM || c.x === end - 1) &&
      !s.creatures.some(
        (o) => !o.dead && o.mapId === ROAD_MAP && o.pos.x === c.x && o.pos.y === c.y,
      ),
  );
}

/** Combien, et qui, se hisse à ce round. */
export function climbers(s: GameState, round: number): string[] {
  const more = Math.max(0, (s.survival?.level ?? 3) - 3);
  const list = [HUSK_ID, HUSK_ID, ...(round % 2 ? [HUSK_ID] : [])];
  for (let i = 0; i < more; i++) list.push(HUSK_ID);
  if (round === 3 || round === 6) list[0] = HUSK_BRUTE;
  if (round === 4) list[0] = HUSK_BEARER;
  // Les Éteints se souviennent de qui les a bien traités.
  const rep = s.road?.rep?.eteints ?? 0;
  if (rep <= -1) list.push(HUSK_ID);
  if (rep >= 1 || s.road?.flags?.includes('eteints-facteur')) list.pop();
  // Le convoi a zigzagué au round précédent : deux ont lâché prise (trois, ou un, selon l'ordre).
  if (s.road?.weaving === round - 1) {
    const grade = s.road.given?.find((o) => o.round === round - 1 && o.kind === 'weave')?.grade;
    const gone = grade === 'strong' ? 3 : grade === 'weak' ? 1 : 2;
    list.splice(-Math.min(gone, list.length - 1));
  }
  const there = s.creatures.filter((c) => c.side === 'enemy' && !c.dead).length;
  return list.slice(0, Math.max(0, CROWD - there));
}

export function raise(ctx: Ctx, round: number): Creature[] {
  const s = ctx.s;
  const out: Creature[] = [];
  for (const id of climbers(s, round)) {
    const t = ctx.world.templates[id];
    const spots = climbCells(ctx);
    const spot = spots[ctx.dice.die(Math.max(1, spots.length)) - 1];
    if (!t || !spot) continue;
    const n = (s.road?.risen ?? 0) + 1;
    if (s.road) s.road.risen = n;
    const c = newCreature(t, `eteint-${n}`, `${t.name} ${n}`, ROAD_MAP, toPos(spot), HUSK_GROUP);
    c.side = 'enemy';
    c.role = n % 2 ? 'hunter' : 'breaker';
    if (s.road?.vows?.includes('effroi')) c.frightened = 2;
    s.creatures.push(c);
    out.push(c);
    if (s.combat) enroll(ctx, c);
  }
  if (out.length > 0) {
    ctx.events.push({ type: 'climbed', creatureIds: out.map((c) => c.id) });
    log(ctx, 'turn', `Ils se hissent à bord : ${out.map((c) => c.name).join(', ')}.`);
  }
  return out;
}

/** De combien le noir avancera au prochain round. */
export function nightAdvance(s: GameState): number {
  const road = s.road;
  const bearer = s.creatures.some((c) => c.templateId === HUSK_BEARER && !c.dead);
  return NIGHT_STEP + (bearer ? 1 : 0) + (road?.pace === 'bolt' ? 1 : 0);
}

/** Début d'un round de nuit : le noir avance, il mord, ils montent. */
export function nightRound(ctx: Ctx, round: number): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  const bearer = s.creatures.some((c) => c.templateId === HUSK_BEARER && !c.dead);
  setNight(ctx, Math.min(road.dark ?? 99, convoyEnd(s) + 1) - nightAdvance(s));
  call(
    ctx,
    bearer ? 'Le Porteur de noir avance, et le noir avec lui.' : 'Le noir gagne du terrain.',
    'bad',
  );
  const caught = s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.dead &&
      c.mapId === ROAD_MAP &&
      (!c.structure || c.id === s.survival?.heartId) &&
      inNight(s, c.pos),
  );
  if (caught.length > 0) {
    const roll = rollDice(ctx, 1, 6);
    log(ctx, 'damage', `Le noir mord ceux qu’il touche : ${roll.text} de froid.`);
    for (const c of caught)
      if (!c.dead) applyDamage(ctx, c, roll.total + (c.structure ? 6 : 0), false, 0, 'cold');
  }
  raise(ctx, round);
}
