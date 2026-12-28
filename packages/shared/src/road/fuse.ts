/**
 * Rogue Riders : les Mèches. Une fanatique s'allume (tout son tour), en désignant sa case ; à son tour
 * suivant, elle saute et explose. Mais elle ne meurt que si l'un des siens la regarde : sans témoin,
 * elle hésite et perd son tour.
 */
import { isBlinded, isDazzled } from '../combat/flags.ts';
import type { Ctx } from '../combat/core.ts';
import {
  adjustDamage,
  applyDamage,
  die,
  fail,
  log,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
} from '../combat/core.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { toPos } from '../grid/mapIndex.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { sees } from '../vision/view.ts';
import { CRIER_ID } from '../data/roadFoes.ts';
import { braced, riskyLeap } from './board.ts';
import { clearsTheGap, hurtVehicle, shout, swept } from './falls.ts';
import { ROAD_MAP, chariotsOf, isWagon, vehicleAt } from './layout.ts';
import type { Fuse } from './types.ts';

/** Portée du saut d'une Mèche allumée, et rayon de l'explosion, en pieds. */
export const FUSE_LEAP = 40;
export const FUSE_RADIUS = 10;
/** Distance à laquelle un compagnon compte comme témoin (le Crieur : aussi loin qu'il voit). */
export const WITNESS_FEET = 60;

export const fuseOf = (s: GameState, id: string): Fuse | undefined =>
  s.road?.fuses.find((f) => f.creatureId === id);

/** Cases (x, y) prises dans l'explosion. */
export function blastCells(at: { x: number; y: number }): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const r = FUSE_RADIUS / 5;
  for (let y = at.y - r; y <= at.y + r; y++)
    for (let x = at.x - r; x <= at.x + r; x++)
      if (distanceFeet({ ...at, layer: 0 }, { x, y, layer: 0 }) <= FUSE_RADIUS) out.push({ x, y });
  return out;
}

/** Cases annoncées par toutes les Mèches allumées. */
export const fuseCells = (s: GameState): { x: number; y: number }[] =>
  (s.road?.fuses ?? []).flatMap((f) => blastCells(f.at));

/**
 * Un témoin : l'un des siens, debout, qui la voit. Aveuglé, ébloui ou effrayé, il détourne les yeux.
 */
export function witnessesOf(s: GameState, world: World, torch: Creature): Creature[] {
  return s.creatures.filter(
    (c) =>
      c.side === torch.side &&
      c.id !== torch.id &&
      c.mapId === torch.mapId &&
      canAct(c) &&
      !isBlinded(c) &&
      !isDazzled(c) &&
      c.frightened === 0 &&
      (c.templateId === CRIER_ID || distanceFeet(c.pos, torch.pos) <= WITNESS_FEET) &&
      sees(s, world, c, torch) > 0,
  );
}

/** Degré 4 : un miroir à la proue de chaque char, tourné vers l'équipage. Il ne cligne pas. */
export const mirrored = (s: GameState): boolean =>
  (s.road?.degree ?? 0) >= 4 &&
  chariotsOf(s).some((v) => v.leaving === undefined && v.kind !== 'fourgon');

export function lightFuse(ctx: Ctx, c: Creature, at: { x: number; y: number }): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || !s.combat || !templateOf(ctx.world, c).abilities.martyr)
    fail('not_allowed', `${c.name} n’a rien à allumer.`);
  if (fuseOf(s, c.id)) fail('not_allowed', `${c.name} brûle déjà.`);
  if (distanceFeet(c.pos, { ...at, layer: 0 }) > FUSE_LEAP) fail('out_of_range', 'Trop loin.');
  road.fuses = [...road.fuses, { creatureId: c.id, at: { x: at.x, y: at.y } }];
  s.combat.actionsLeft = 0;
  shout(ctx, c, 'Soyez témoins !');
  log(
    ctx,
    'turn',
    `${c.name} s’allume : à son prochain tour, elle saute sur la zone rouge et explose, si l’un des siens la regarde.`,
  );
}

export function snuff(s: GameState, id: string): void {
  if (s.road) s.road.fuses = s.road.fuses.filter((f) => f.creatureId !== id);
}

/** Le grand saut, ou l'hésitation. */
export function blaze(ctx: Ctx, c: Creature): void {
  const s = ctx.s;
  const road = s.road;
  const fuse = fuseOf(s, c.id);
  const martyr = templateOf(ctx.world, c).abilities.martyr;
  if (!road || !s.combat || !fuse || !martyr) fail('not_allowed', `${c.name} n’est pas allumée.`);
  const witnesses = witnessesOf(s, ctx.world, c);
  const doubts = road.doubt > 0;
  const far = distanceFeet(c.pos, { ...fuse.at, layer: 0 }) > FUSE_LEAP;
  s.combat.actionsLeft = 0;
  snuff(s, c.id);
  const alone = witnesses.length === 0 && !mirrored(s);
  if (alone || doubts || far) {
    if (doubts && !alone && !far) road.doubt -= 1;
    if (!far) {
      c.frightened = Math.max(c.frightened, 2);
      ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Hésite, effrayée 2' });
      road.tally = { ...road.tally, unseen: [...road.tally.unseen, c.name] };
    }
    shout(ctx, c, far ? 'Plus près ! Plus près !' : 'Est-ce que… quelqu’un regarde ?');
    log(
      ctx,
      'turn',
      far
        ? `${c.name} est trop loin pour sauter : sa braise s’éteint.`
        : alone
          ? `${c.name} cherche un regard et n’en trouve pas : elle hésite et perd son tour.`
          : `${c.name} repense à ce qu’on lui a dit : elle hésite et perd son tour.`,
    );
    return;
  }
  shout(ctx, c, 'TÉMOINS !');
  // Le convoi louvoie : elle peut manquer son saut, et la route la prend.
  if (riskyLeap(s, c.pos, fuse.at) && !clearsTheGap(ctx, c)) {
    log(ctx, 'turn', `${c.name} saute au moment où le convoi se dérobe.`);
    swept(ctx, c);
    return;
  }
  road.tally = { ...road.tally, seen: [...road.tally.seen, c.name] };
  const cells = blastCells(fuse.at);
  const from = toPos(c.pos);
  const landing = { x: fuse.at.x, y: fuse.at.y, layer: 0 as const };
  ctx.events.push({
    type: 'moved',
    characterId: c.id,
    path: [from, landing],
    costFeet: 0,
    strides: 1,
  });
  c.pos = landing;
  const roll = rollDice(ctx, martyr.count, martyr.sides);
  log(ctx, 'damage', `${c.name} saute et explose : ${roll.text} = ${roll.total} de feu.`);
  ctx.events.push({
    type: 'bossZone',
    creatureId: c.id,
    name: 'Soyez témoins !',
    damage: 'fire',
    cells: cells.map((k) => ({ ...k, layer: 0 as const })),
  });
  const wagon = vehicleAt(s, fuse.at);
  // Elle meurt la première : personne ne lui rend son coup.
  c.hp = 0;
  c.tempHp = 0;
  die(ctx, c);
  c.fallen = true;
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  const hit = s.creatures.filter(
    (x) =>
      x.id !== c.id &&
      !x.dead &&
      x.mapId === ROAD_MAP &&
      cells.some((k) => k.x === x.pos.x && k.y === x.pos.y),
  );
  for (const x of hit) {
    if (x.dead || !s.creatures.includes(x)) continue;
    if (x.structure) {
      applyDamage(ctx, x, roll.total, false, 0, 'fire');
      continue;
    }
    const degree = rollCheck(
      ctx,
      x,
      [...saveParts(ctx.world, x, 'reflex'), ...braced(s, x)],
      martyr.dc,
      {
        label: 'Réflexes contre l’explosion',
        sourceId: c.id,
      },
    );
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, x, adjustDamage(ctx, x, amount, 'fire'), degree === 'critFailure');
  }
  ctx.quietDamage = quiet ?? false;
  if (wagon && isWagon(wagon)) hurtVehicle(ctx, wagon, roll.total, 'L’explosion', true);
  road.zeal = s.combat.round + 1;
  const teller = witnesses.find((w) => w.templateId === CRIER_ID) ?? witnesses[0];
  shout(ctx, teller, 'Vue !');
  log(ctx, 'info', 'Les Cavaliers l’ont vue : +1 à l’attaque jusqu’à la fin du prochain round.');
}
