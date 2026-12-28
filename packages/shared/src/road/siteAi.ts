/**
 * Rogue Riders, lot 4 : ce que l'ordinateur décide quand le convoi est à l'arrêt. Voler et s'enfuir,
 * démonter un wagon, garder un campement, courir à l'abri. Le reste est l'IA ordinaire.
 */
import { weaponById } from '../data/items.ts';
import { templateOf } from '../combat/core.ts';
import { immobilizedByEffect } from '../combat/effects.ts';
import { attacksOf } from '../inventory/hands.ts';
import { toPos } from '../grid/mapIndex.ts';
import { distanceFeet, inMeleeReach } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { planBeast, walkOff } from './ai.ts';
import { isLoosed } from './convoy.ts';
import { ROAD_MAP, vehicleAt } from './layout.ts';
import {
  SITE_COST,
  groundNow,
  onDeck,
  rollProblem,
  sceneOf,
  siteProblem,
  strandedOf,
  wagonInReach,
} from './scene.ts';
import type { SiteAct } from './scene.ts';
import { isRefugee } from '../data/scenes.ts';

type Plan = Intent & { note?: string };

export function planSite(s: GameState, world: World, me: Creature): Plan | null {
  const left = s.combat?.actionsLeft ?? 0;
  const end = (note?: string): Plan => ({
    type: 'endTurn',
    creatureId: me.id,
    ...(note ? { note } : {}),
  });
  const act = (kind: SiteAct, note: string): Plan | null =>
    left >= SITE_COST[kind] && !siteProblem(s, me, kind)
      ? { type: 'siteAct', creatureId: me.id, act: kind, note }
      : null;
  if (isRefugee(me)) {
    if (me.pinned || onDeck(s, me.pos)) return end();
    if (me.prone) return null;
    const run = walkOff(s, world, me, (p) => onDeck(s, p));
    return run ? { ...run, note: `${me.name} court vers le convoi.` } : end();
  }
  if (isLoosed(me)) return planBeast(s, world, me);
  if (me.job === 'holder') return end(`${me.name} n’a rien vu.`);
  if (me.prone || me.restraint || immobilizedByEffect(me)) return null;
  const foes = s.creatures.filter(
    (c) =>
      c.mapId === ROAD_MAP &&
      c.side !== me.side &&
      !c.dead &&
      c.hp > 0 &&
      !c.structure &&
      !c.pinned,
  );
  const held = foes.some((x) => inMeleeReach(world, me, x));
  if (me.side !== 'enemy') return me.npcAlly ? null : errand(s, world, me, held, act);

  if (me.job === 'thief') {
    if (me.carries) {
      const out = act('flee', `${me.name} s’enfuit.`);
      if (out) return out;
      const run = walkOff(s, world, me, (p) => p.y === 0 || p.y === 19 || p.x >= 56);
      if (run) return { ...run, note: `${me.name} court avec son butin.` };
    } else {
      const grab = act('steal', `${me.name} fouille le wagon.`);
      if (grab) return grab;
      // Sur un wagon, sans assez d'actions : il attend son prochain tour.
      if (onDeck(s, me.pos) && vehicleAt(s, me.pos)) return held ? null : end();
      const run = walkOff(s, world, me, (p) => onDeck(s, p) && !!vehicleAt(s, p));
      if (run) return { ...run, note: `${me.name} file vers les wagons.` };
    }
  }
  if (me.job === 'wrecker') {
    const saw = act('sabotage', `${me.name} s’attaque au wagon.`);
    if (saw) return saw;
    if (!held && !wagonInReach(s, me.pos)) {
      const run = walkOff(s, world, me, (p) => !!wagonInReach(s, p));
      if (run) return { ...run, note: `${me.name} court vers un wagon.` };
    }
  }
  const breath = templateOf(world, me).abilities.breath;
  if (breath && left >= 2 && (me.breathReadyRound ?? 0) <= (s.combat?.round ?? 0)) {
    const prey = foes
      .filter((x) => distanceFeet(me.pos, x.pos) <= breath.range)
      .sort((a, b) => distanceFeet(me.pos, b.pos) - distanceFeet(me.pos, a.pos))
      .find((x) =>
        s.creatures.every(
          (c) => c.side !== me.side || c.dead || c.id === me.id || distanceFeet(c.pos, x.pos) > 10,
        ),
      );
    if (prey)
      return {
        type: 'breath',
        creatureId: me.id,
        point: toPos(prey.pos),
        note: `${me.name} lance sa ${breath.name.toLowerCase()}.`,
      };
  }
  return null;
}

/** Un personnage joué par l'ordinateur (simulations) : l'objectif, puis on remonte à bord. */
function errand(
  s: GameState,
  world: World,
  me: Creature,
  held: boolean,
  act: (kind: SiteAct, note: string) => Plan | null,
): Plan | null {
  const scene = sceneOf(s);
  const sc = s.road?.scene;
  if (!scene || !sc || scene.goal === 'hold' || scene.goal === 'slay') return null;
  const done =
    !!sc.open &&
    (scene.goal !== 'loot' || sc.done >= 2) &&
    (scene.goal !== 'rescue' || sc.done >= 2);
  if (done) {
    if (!rollProblem(s) && strandedOf(s).length === 0)
      return { type: 'rollAway', creatureId: me.id };
    if (onDeck(s, me.pos)) return null;
    const back = walkOff(s, world, me, (p) => onDeck(s, p));
    return back ? { ...back, note: `${me.name} remonte à bord.` } : null;
  }
  const now =
    act('free', `${me.name} dégage quelqu’un.`) ??
    act('grab', `${me.name} prend une caisse.`) ??
    act('work', `${me.name} se met au travail.`);
  if (now) return now;
  if (held || me.id === s.survival?.heroId) return null;
  // Les tireurs couvrent, les autres y vont.
  if (!attacksOf(world, me).some((a) => weaponById(a.weaponId).kind === 'melee')) return null;
  const gone = new Set(sc.gone);
  const goals =
    scene.goal === 'rescue'
      ? s.creatures.filter((c) => c.pinned && !c.dead).map((c) => c.pos)
      : (groundNow(s)?.spots ?? []).filter((p) => !gone.has(`${p.x},${p.y}`));
  const run = walkOff(
    s,
    world,
    me,
    (p) =>
      goals.some((g) => Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)) <= 1) && !onDeck(s, p),
  );
  return run ? { ...run, note: `${me.name} va à l’objectif.` } : null;
}
