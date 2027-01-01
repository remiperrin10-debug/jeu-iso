/**
 * Rogue Riders, lot 2 : le convoi se compose. Ranger les wagons, en ajouter, les décrocher, les
 * piéger, et se servir de la Forge, de la Citerne et de la Cage en plein combat.
 */
import { hasCard } from './owned.ts';
import { PLANKS_HP } from './prizes.ts';
import { enroll } from '../combat/bosses.ts';
import type { Ctx } from '../combat/core.ts';
import {
  applyDamage,
  fail,
  log,
  occupant,
  rollCheck,
  rollDice,
  saveParts,
} from '../combat/core.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { UPGRADE_COST, WAGONS } from '../data/wagons.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { distanceFeet } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { braced } from './board.ts';
import { call, hurtVehicle } from './falls.ts';
import { fuseOf, snuff } from './fuse.ts';
import {
  ROAD_MAP,
  chariotsOf,
  convoyLayout,
  onConvoy,
  ridersOf,
  vehicleAt,
  vehicleCells,
  wagonAtSlot,
  wagonsOf,
  working,
} from './layout.ts';
import type { RoadVehicle, WagonKind } from './types.ts';
import { roadMoved } from './vehicles.ts';

export const BEAST_IDS = ['bete-sables', 'bete-mere'] as const;
export const isLoosed = (c: Pick<Creature, 'templateId'>): boolean =>
  (BEAST_IDS as readonly string[]).includes(c.templateId);

export function newWagon(kind: WagonKind): RoadVehicle {
  const def = WAGONS[kind];
  return { id: kind, kind, name: def.name, x: 0, y: 8, hp: def.hp, hpMax: def.hp };
}

/** Range les wagons dans cet ordre, avec ceux et ce qu'ils portent. */
export function arrange(ctx: Ctx, ids: readonly string[]): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  const old = wagonsOf(s);
  const list = ids.flatMap((id) => road.vehicles.find((v) => v.id === id) ?? []);
  const { xs, slots } = convoyLayout(list.map((v) => v.kind as WagonKind));
  const moved = new Map(list.map((v, i) => [v.id, (xs[i] ?? 0) - v.x]));
  // Une place neuve n'a encore rien à son bord.
  const at = (p: { x: number; y: number }): number => {
    const v = vehicleAt({ road: { ...road, vehicles: old.filter((w) => w.x > 0) } }, p);
    return v ? (moved.get(v.id) ?? 0) : 0;
  };
  const shift = (p: Pos): Pos => ({ ...p, x: p.x + at(p) });
  for (const c of s.creatures) {
    if (c.mapId !== ROAD_MAP) continue;
    if (c.post) c.post = shift(c.post);
    c.pos = shift(c.pos);
  }
  s.traps = (s.traps ?? []).map((t) => ({ ...t, pos: shift(t.pos) }));
  list.forEach((v, i) => (v.x = xs[i] ?? 0));
  road.vehicles = [...list, ...road.vehicles.filter((v) => !(v.kind in WAGONS))];
  road.slots = slots;
  roadMoved(ctx);
}

/** Case libre d'un wagon, la plus proche de `from`. */
export function freeOn(ctx: Ctx, v: RoadVehicle, from?: Pos, high = false): Pos | undefined {
  const s = ctx.s;
  const index = ctx.world.maps[ROAD_MAP];
  const near = from ?? { x: v.x + 3, y: v.y + 1, layer: 0 };
  return vehicleCells(v)
    .map((c) => index?.cellAtPos({ x: c.x, y: c.y, layer: 0 }))
    .filter((c) => !!c && c.walkable && (!high || (c.z > 2 && !c.stairs)))
    .flatMap((c) => (c ? [c] : []))
    .filter(
      (c) =>
        !occupant(s, ROAD_MAP, c) &&
        !s.creatures.some(
          (x) => !x.dead && x.mapId === ROAD_MAP && x.pos.x === c.x && x.pos.y === c.y,
        ) &&
        !(s.traps ?? []).some((t) => t.pos.x === c.x && t.pos.y === c.y),
    )
    .sort((a, b) => distanceFeet(near, a) - distanceFeet(near, b))
    .map(toPos)[0];
}

/** Une baliste sur la plate-forme de la Tour. */
export function armTower(ctx: Ctx, id: string): void {
  const s = ctx.s;
  const tower = s.road?.vehicles.find((v) => v.kind === 'tour');
  const t = ctx.world.templates['baliste'];
  const spot = tower
    ? freeOn(ctx, tower, { x: tower.x + 4, y: tower.y + 1, layer: 0 }, true)
    : undefined;
  if (!t || !spot || s.creatures.some((c) => c.id === id && !c.dead)) return;
  s.creatures = s.creatures.filter((c) => c.id !== id);
  s.creatures.push(newCreature(t, id, 'Baliste', ROAD_MAP, spot, 'fortin'));
}

/** Un lance-flammes sur ce wagon, au bord, là où les chars viennent. */
export function mountFlamer(ctx: Ctx, v: RoadVehicle): void {
  const s = ctx.s;
  const t = ctx.world.templates['lance-flammes'];
  const id = `lance-flammes-${v.id}`;
  const spot = freeOn(ctx, v, { x: v.x + 4, y: v.y + 3, layer: 0 });
  if (!t || !spot) fail('not_allowed', 'Plus de place sur ce wagon.');
  s.creatures = s.creatures.filter((c) => c.id !== id);
  s.creatures.push(newCreature(t, id, 'Lance-flammes', ROAD_MAP, spot, 'fortin'));
}

/** L'engin de la Catapulte, au milieu de son wagon. */
export function mountCatapult(ctx: Ctx): void {
  const s = ctx.s;
  const v = s.road?.vehicles.find((w) => w.kind === 'catapulte');
  const t = ctx.world.templates['catapulte-wagon'];
  const spot = v ? freeOn(ctx, v, { x: v.x + 4, y: v.y + 1, layer: 0 }) : undefined;
  if (!t || !spot) return;
  s.creatures = s.creatures.filter((c) => c.id !== 'catapulte');
  s.creatures.push(newCreature(t, 'catapulte', 'Catapulte', ROAD_MAP, spot, 'fortin'));
}

export function addWagon(ctx: Ctx, kind: WagonKind): void {
  const road = ctx.s.road;
  if (!road) return;
  const order = wagonsOf(ctx.s).map((w) => w.id);
  const fresh = newWagon(kind);
  if (hasCard(ctx.s, 'planches')) {
    fresh.hpMax += PLANKS_HP;
    fresh.hp += PLANKS_HP;
  }
  road.vehicles = [...road.vehicles, fresh];
  arrange(ctx, [...order, kind]);
  if (kind === 'tour') armTower(ctx, 'baliste-tour');
  if (kind === 'catapulte') {
    mountCatapult(ctx);
    // Une munition dans la cuillère ; les suivantes se paient.
    road.shells = Math.max(1, road.shells ?? 0);
  }
}

/** Pourquoi on ne peut pas améliorer ce wagon ainsi, ou null. */
export function upgradeProblem(s: GameState, id: string): string | null {
  const v = s.road?.vehicles.find((x) => x.id === id);
  if (!v || !(v.kind in WAGONS)) return 'Wagon inconnu.';
  if (v.up) return 'Déjà amélioré : l’autre choix est perdu.';
  if ((s.survival?.works?.points ?? 0) < UPGRADE_COST) return 'Pas assez de ferraille.';
  return null;
}

export function upgrade(ctx: Ctx, id: string, pick: 'a' | 'b'): void {
  const v = ctx.s.road?.vehicles.find((x) => x.id === id);
  if (!v) return;
  v.up = pick;
  const def = WAGONS[v.kind as WagonKind];
  if (v.kind === 'plateau' && pick === 'b') {
    v.hpMax += 40;
    v.hp += 40;
  }
  if (v.kind === 'tour' && pick === 'a') armTower(ctx, 'baliste-tour-2');
  log(ctx, 'info', `${v.name} : ${def[pick].name}.`);
}

// ---------------------------------------------------------------------------------------------
// Décrocher
// ---------------------------------------------------------------------------------------------

/** Le wagon dont l'attelage est à portée de main (il se décroche, avec tout ce qui le suit). */
export function couplingInReach(s: GameState, c: Creature): RoadVehicle | undefined {
  if (c.mapId !== ROAD_MAP || !onConvoy(c.pos) || s.road?.step !== 'chase' || s.road.scene)
    return undefined;
  return wagonsOf(s).find((w) => !w.cut && (c.pos.x === w.x || c.pos.x === w.x - 1));
}

/** Ce que l'on perd en décrochant ce wagon : wagons, passagers et ouvrages d'à présent. */
export function cutLoss(
  s: GameState,
  w: RoadVehicle,
): { wagons: string[]; ours: string[]; foes: string[]; hooked: string[] } {
  const gone = wagonsOf(s).filter((v) => v.x >= w.x);
  const aboard = gone.flatMap((v) => ridersOf(s, v)).filter((c) => !c.dead);
  return {
    wagons: gone.map((v) => v.name),
    ours: aboard.filter((c) => c.side === 'party').map((c) => c.name),
    foes: aboard.filter((c) => c.side === 'enemy').map((c) => c.name),
    hooked: chariotsOf(s)
      .filter((v) => v.hooked && gone.includes(wagonAtSlot(s, v.slot ?? 0) ?? v))
      .map((v) => v.name),
  };
}

/** Piéger le wagon qu'on décroche, en ferraille (avant le 01/01/2027 : 1 braise). */
export const RIG_WORKS = 2;

export function uncouple(ctx: Ctx, c: Creature, w: RoadVehicle, rig: boolean): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || !s.combat) return;
  const gone = wagonsOf(s).filter((v) => v.x >= w.x);
  for (const v of gone) {
    v.cut = true;
    v.leaving = s.combat.round + 1;
  }
  if (rig) {
    const works = s.survival?.works;
    if (s.survival && works)
      s.survival.works = { ...works, points: Math.max(0, works.points - RIG_WORKS) };
    w.rigged = true;
  }
  const names = gone.map((v) => v.name).join(', ');
  call(
    ctx,
    `${c.name} décroche ${names}${rig ? ', piégé' : ''} : fin de ce round, tout reste derrière !`,
    'bad',
  );
}

/** Le wagon piégé explose au milieu des chars qui le suivent ou le longent. */
export function blowUp(ctx: Ctx, w: RoadVehicle): void {
  const s = ctx.s;
  const slot = (s.road?.slots ?? []).findIndex((x) => x >= w.x);
  call(ctx, `${w.name} explose au milieu des chars !`, 'good');
  ctx.events.push({
    type: 'bossZone',
    creatureId: s.survival?.heroId ?? '',
    name: `${w.name} explose`,
    damage: 'fire',
    cells: vehicleCells(w).map((k) => ({ x: k.x, y: k.y, layer: 0 as const })),
  });
  const roll = rollDice(ctx, 6, 6);
  const near = chariotsOf(s).filter((v) => (v.slot ?? 0) >= Math.max(1, slot - 1));
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const v of near) {
    for (const x of ridersOf(s, v)) {
      if (x.dead || x.structure) continue;
      const degree = rollCheck(
        ctx,
        x,
        [...saveParts(ctx.world, x, 'reflex'), ...braced(s, x)],
        RIG_DC,
        { label: 'Réflexes contre l’explosion' },
      );
      const amount = Math.floor(roll.total * basicSaveFactor(degree));
      if (amount > 0) applyDamage(ctx, x, amount, degree === 'critFailure', 0, 'fire');
    }
    hurtVehicle(ctx, v, roll.total, 'L’explosion', true);
  }
  ctx.quietDamage = quiet ?? false;
}
export const RIG_DC = 18;

// ---------------------------------------------------------------------------------------------
// La Forge, la Citerne, la Cage
// ---------------------------------------------------------------------------------------------

export const FORGE_HP = 15;
export const HOSE_FEET = 60;
export type WorkingWagon = 'forge' | 'citerne' | 'cage';

export const wagonActCost = (s: GameState, kind: WorkingWagon): number =>
  kind === 'cage' || working(s, kind)?.up === 'a' ? 1 : 2;

/** Mèches que la lance peut éteindre d'ici. */
export const litInReach = (s: GameState, c: Creature): Creature[] =>
  s.creatures.filter(
    (x) => !x.dead && !!fuseOf(s, x.id) && distanceFeet(c.pos, x.pos) <= HOSE_FEET,
  );

/** Pourquoi ce personnage ne peut pas s'en servir maintenant, ou null. */
export function wagonActProblem(s: GameState, c: Creature, kind: WorkingWagon): string | null {
  const road = s.road;
  const v = road?.vehicles.find((x) => x.kind === kind);
  if (!road || !v || road.step !== 'chase' || !s.combat) return 'Pas de tel wagon.';
  if (vehicleAt(s, c.pos) !== v) return `Il faut être sur ${v.name.replace(/^La /, 'la ')}.`;
  if (v.hp <= 0) return `${v.name} est brisée.`;
  if (kind === 'forge') {
    if (road.forged === s.combat.round) return 'La Forge a déjà servi ce round-ci.';
    if (!wagonsOf(s).some((w) => w.hp < w.hpMax)) return 'Aucun wagon abîmé.';
  }
  if (kind === 'citerne' && litInReach(s, c).length === 0)
    return `Aucune Mèche allumée à ${HOSE_FEET} ft.`;
  if (kind === 'cage' && road.loosed) return 'La bête est déjà lâchée.';
  const cost = wagonActCost(s, kind);
  return s.combat.actionsLeft < cost ? `Il faut ${cost} action${cost > 1 ? 's' : ''}.` : null;
}

export function wagonAct(ctx: Ctx, c: Creature, kind: WorkingWagon, targetId?: string): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || !s.combat) return;
  if (kind === 'forge') {
    const w = wagonsOf(s).find((x) => x.id === targetId && x.hp < x.hpMax);
    if (!w) fail('invalid_target', 'Quel wagon réparer ?');
    const amount = Math.min(FORGE_HP, w.hpMax - w.hp);
    w.hp += amount;
    road.forged = s.combat.round;
    // Réparé à temps, il ne se décroche plus.
    const held = w.leaving !== undefined && !w.cut;
    if (held) delete w.leaving;
    log(ctx, 'info', `${c.name} répare ${w.name} : +${amount} PV (${w.hp}/${w.hpMax}).`);
    if (held) call(ctx, `${w.name} tient de nouveau !`, 'good');
    return;
  }
  if (kind === 'citerne') {
    const t = litInReach(s, c).find((x) => x.id === targetId);
    if (!t) fail('invalid_target', 'Quelle Mèche éteindre ?');
    snuff(s, t.id);
    t.frightened = Math.max(t.frightened, 1);
    ctx.events.push({ type: 'conditionChanged', creatureId: t.id, text: 'Éteinte' });
    log(ctx, 'info', `${c.name} noie la braise de ${t.name} : elle est éteinte, trempée, vexée.`);
    return;
  }
  const cage = working(s, 'cage');
  const t = ctx.world.templates[cage?.up === 'b' ? BEAST_IDS[1] : BEAST_IDS[0]];
  const spot = cage ? freeOn(ctx, cage, c.pos) : undefined;
  if (!cage || !t || !spot) fail('not_allowed', 'Plus de place pour la bête.');
  road.loosed = true;
  const beast = newCreature(t, 'bete-cage', t.name, ROAD_MAP, spot, 'fortin');
  s.creatures = [...s.creatures.filter((x) => x.id !== beast.id), beast];
  enroll(ctx, beast);
  call(ctx, `${c.name} ouvre la Cage : ${t.name} !`, 'good');
}
