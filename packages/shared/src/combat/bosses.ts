/**
 * Survie, étape C : ce que font les boss en plus de leur tour (data/bosses.ts).
 *
 *  - À chaque nouveau round : la zone annoncée au round d'avant frappe, puis, un round sur trois, une
 *    nouvelle zone est annoncée sur le groupe de défenseurs le plus serré. On a donc un round entier
 *    pour en sortir. Jet de sauvegarde de base. Le cœur, les ouvrages et les ennemis ne craignent rien.
 *  - Passé la moitié de ses PV, le boss change de phase, une seule fois ; il ne meurt pas avant.
 */
import { armRoster } from '../data/bestiary.ts';
import { bossById } from '../data/bosses.ts';
import type { BossDef } from '../data/bosses.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { burstRadiusColumns } from '../rules/areas.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { forgetVision } from '../vision/view.ts';
import type { Ctx } from './core.ts';
import {
  adjustDamage,
  applyDamage,
  log,
  occupant,
  rollCheck,
  saveParts,
  templateOf,
} from './core.ts';
import { basicSaveFactor } from './spells.ts';
import { isChallenger } from '../survival/relics.ts';
import { maxHpOf } from './conditions.ts';

export const BOSS_ZONE_RADIUS = 10;
/** Une zone tous les trois rounds, à partir du deuxième. */
const ZONE_EVERY = 3;

/** Le boss de la vague en cours, s'il est encore debout. */
export function livingBoss(s: GameState): { def: BossDef; boss: Creature } | null {
  const b = s.survival?.boss;
  const def = bossById(b?.id);
  const boss = s.creatures.find((c) => c.id === b?.creatureId);
  return def && boss && !boss.dead && boss.hp > 0 && !boss.unconscious ? { def, boss } : null;
}

/** Cases frappées au prochain round : zone d'un boss, rochers de catapulte. */
export function omenCells(s: GameState): { x: number; y: number }[] {
  return [
    // Boss mort ou vague finie : plus rien ne tombera.
    ...(s.combat && livingBoss(s) ? (s.survival?.boss?.omen ?? []) : []),
    ...(s.survival?.siege?.shots ?? []).flatMap((x) => x.cells),
  ];
}

export function inOmen(s: GameState, p: { x: number; y: number }): boolean {
  return omenCells(s).some((c) => c.x === p.x && c.y === p.y);
}

export function bossRound(ctx: Ctx): void {
  const s = ctx.s;
  const state = s.survival?.boss;
  const round = s.combat?.round ?? 0;
  if (!state) return;
  const alive = livingBoss(s);
  const cells = state.omen;
  state.omen = null;
  if (!alive) return;
  const { def, boss } = alive;
  if (cells?.length && def.zone) strikeZone(ctx, def, boss, cells);
  if (def.zone && round % ZONE_EVERY === (isChallenger(s) ? 1 : 2)) announceZone(ctx, def, boss);
  if (def.raises && round % 2 === 0) raiseDead(ctx, boss);
}

/** Challenger : la première zone rouge est annoncée dès l'arrivée du boss. */
export function bossOpening(ctx: Ctx): void {
  const alive = livingBoss(ctx.s);
  if (alive?.def.zone && isChallenger(ctx.s) && ctx.s.combat)
    announceZone(ctx, alive.def, alive.boss);
}

function announceZone(ctx: Ctx, def: BossDef, boss: Creature): void {
  const s = ctx.s;
  const state = s.survival?.boss;
  const zone = def.zone;
  const index = ctx.world.maps[boss.mapId];
  const marks = defenders(s, boss.mapId);
  if (!state || !zone || !index || marks.length === 0) return;
  // Le plus de défenseurs possible ; à égalité, le plus proche du magicien.
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  const crowd = (p: Pos): number => marks.filter((c) => distanceFeet(c.pos, p) <= 5).length;
  const far = (p: Pos): number => (hero ? distanceFeet(hero.pos, p) : 0);
  const target = [...marks].sort(
    (a, b) => crowd(b.pos) - crowd(a.pos) || far(a.pos) - far(b.pos),
  )[0];
  if (!target) return;
  state.omen = burstRadiusColumns(target.pos, BOSS_ZONE_RADIUS).filter((c) =>
    index.cellsAt(c.x, c.y).some((k) => k.walkable),
  );
  ctx.events.push({
    type: 'bossOmen',
    creatureId: boss.id,
    name: zone.name,
    text: zone.warning,
    at: toPos(target.pos),
  });
  log(
    ctx,
    'turn',
    `${zone.warning} ${zone.name} : la zone rouge sera frappée au début du prochain round (${zone.dice.count}d${zone.dice.sides}, DD ${zone.dc}).`,
  );
}

function defenders(s: GameState, mapId: string): Creature[] {
  return s.creatures.filter(
    (c) => c.side === 'party' && !c.structure && !c.dead && c.hp > 0 && c.mapId === mapId,
  );
}

function strikeZone(
  ctx: Ctx,
  def: BossDef,
  boss: Creature,
  cells: readonly { x: number; y: number }[],
): void {
  const zone = def.zone;
  if (!zone) return;
  const hit = defenders(ctx.s, boss.mapId).filter((c) =>
    cells.some((k) => k.x === c.pos.x && k.y === c.pos.y),
  );
  ctx.events.push({
    type: 'bossZone',
    creatureId: boss.id,
    name: zone.name,
    damage: zone.type,
    cells: cells.map((c): Pos => ({ x: c.x, y: c.y, layer: 0 })),
  });
  if (hit.length === 0) {
    log(ctx, 'info', `${zone.name} : personne n’est touché.`);
    return;
  }
  const rolls = ctx.dice.dice(zone.dice.count, zone.dice.sides);
  const total = rolls.reduce((a, b) => a + b, 0);
  log(ctx, 'damage', `${zone.name} : ${zone.dice.count}d${zone.dice.sides} = ${total}.`);
  // Pas un coup au contact : le « Miroir fêlé » ne répond pas.
  ctx.quietDamage = true;
  for (const c of hit) {
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, zone.save), zone.dc, {
      label: zone.name,
      sourceId: boss.id,
    });
    const amount = Math.floor(total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, zone.type), degree === 'critFailure');
  }
  ctx.quietDamage = false;
}

/** Le Fossoyeur : le dernier ennemi tombé se relève, avec la moitié de ses PV. */
function raiseDead(ctx: Ctx, boss: Creature): void {
  const s = ctx.s;
  const state = s.survival?.boss;
  if (!state) return;
  const raised = state.raised ?? [];
  // Une seule fois chacun, sinon la vague pourrait durer sans fin.
  const fallen = s.creatures.filter(
    (c) =>
      c.side === 'enemy' &&
      c.dead &&
      c.group === boss.group &&
      !c.structure &&
      !templateOf(ctx.world, c).engine &&
      !raised.includes(c.id) &&
      !c.fallen,
  );
  const c = fallen[fallen.length - 1];
  if (!c) return;
  const spot = freeNear(ctx, c.pos, c.mapId)[0];
  if (!spot) return;
  c.dead = false;
  c.unconscious = false;
  c.prone = false;
  c.hp = Math.ceil(templateOf(ctx.world, c).hpMax / 2);
  c.pos = spot;
  state.raised = [...raised, c.id];
  enroll(ctx, c);
  ctx.events.push({ type: 'summoned', creatureId: c.id, casterId: boss.id });
  log(ctx, 'turn', `${boss.name} relève ${c.name} !`);
}

function freeNear(ctx: Ctx, from: Pos, mapId: string): Pos[] {
  const index = ctx.world.maps[mapId];
  if (!index) return [];
  return cellsByDistance(
    index,
    from,
    (k) => k.walkable && k.layer === 0 && !occupant(ctx.s, mapId, k),
    () => false,
  ).map(toPos);
}

/** Inscrit un arrivant à la fin de l'ordre d'initiative. */
export function enroll(ctx: Ctx, c: Creature): void {
  const combat = ctx.s.combat;
  if (!combat || combat.order.includes(c.id)) return;
  combat.order.push(c.id);
  combat.initiative[c.id] = 0;
  combat.initiativeSkill[c.id] = 'perception';
  combat.reactionAvailable[c.id] = true;
}

/** Le boss passé sous la moitié de ses PV change de phase, au coup même, une seule fois. */
export function bossPhase(ctx: Ctx): void {
  const s = ctx.s;
  const state = s.survival?.boss;
  const alive = livingBoss(s);
  if (!state || !alive || state.enraged) return;
  const { def, boss } = alive;
  if (boss.hp > maxHpOf(ctx.world, boss) / 2) return;
  state.enraged = true;
  const p = def.phase;
  ctx.events.push({ type: 'bossPhase', creatureId: boss.id, name: p.name, text: p.text });
  log(ctx, 'turn', `${boss.name} — ${p.name} ${p.text}`);
  if (p.douse && s.survival) {
    s.survival.doused = true;
    forgetVision(s);
  }
  const mine = p.everyone
    ? s.creatures.filter((c) => c.side === 'enemy' && !c.dead && c.group === boss.group)
    : [boss];
  for (const c of mine) {
    if (p.tempHp) c.tempHp = Math.max(c.tempHp, p.tempHp);
    if (p.speed) c.speedFeet += p.speed;
  }
  armRoster(p.calls ?? []).forEach((templateId, i) => {
    const t = ctx.world.templates[templateId];
    // Dehors si possible : des renforts n'apparaissent pas à côté du cœur.
    const spots = freeNear(ctx, boss.pos, boss.mapId);
    const spot = spots.find((k) => !survivalMapOf(s).walls(k)) ?? spots[0];
    const near = survivalMapOf(s).walls(boss.pos) ? spot : spots[0];
    if (!t || !near) return;
    const c = newCreature(
      t,
      `${boss.id}-appel-${i + 1}`,
      `${t.name} (appelé ${i + 1})`,
      boss.mapId,
      near,
      boss.group,
    );
    c.side = 'enemy';
    c.facing = boss.facing;
    s.creatures.push(c);
    enroll(ctx, c);
    ctx.events.push({ type: 'summoned', creatureId: c.id, casterId: boss.id });
  });
}
