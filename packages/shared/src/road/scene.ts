/**
 * Rogue Road, lot 4 : les rencontres à l'arrêt. Le convoi garé sert de fort ; on tient, on travaille
 * à la main, on ramène des gens, ou l'on prend et l'on repart. Règles inventées pour le jeu, avec les
 * jets d'Athlétisme de Pathfinder.
 */
import { enroll } from '../combat/bosses.ts';
import type { Ctx } from '../combat/core.ts';
import { die, fail, log, rollCheck, rollDice } from '../combat/core.ts';
import { FACTIONS, SCENES, isRefugee } from '../data/scenes.ts';
import type { FactionId, Scene, SceneChoice, SceneWave } from '../data/scenes.ts';
import { REFUGEE_ID, THIEF_ID, WRECKER_ID } from '../data/siteFoes.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import { eventBonus } from '../survival/shop.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call, hurtVehicle } from './falls.ts';
import { groundOf } from './ground.ts';
import type { Ground } from './ground.ts';
import { DECK, ROADSIDE, ROAD_MAP, convoyEnd, onConvoy, vehicleAt, wagonsOf } from './layout.ts';
import { gripe, rides } from './passengers.ts';
import type { RoadScene, RoadState } from './types.ts';
import { roadMoved } from './vehicles.ts';

const FOE_GROUP = 'poursuite';
const SHOOTERS: readonly string[] = ['puits-arbaletrier', 'detele-frondeur'];
/** Dégager, tourner le treuil : Athlétisme. */
export const WORK_DC = 16;
/** Ce qu'un Détrousseur emporte d'un coup. */
export const STEAL_WORKS = 2;
/** Un campement endormi voit venir de là. */
const ALARM_FEET = 40;
/** Sans que rien n'ait bougé, une ronde finit par passer. */
const ALARM_ROUND = 4;

export const sceneOf = (s: Pick<GameState, 'road'>): Scene | undefined =>
  s.road?.scene ? SCENES[s.road.scene.id] : undefined;
export const isParked = (s: Pick<GameState, 'road'>): boolean => !!s.road?.scene;
export const repOf = (s: Pick<GameState, 'road'>, f: FactionId): number => s.road?.rep?.[f] ?? 0;

/** Sur le plancher du convoi (le sol derrière la queue n'en fait pas partie). */
export const onDeck = (s: GameState, p: { x: number; y: number }): boolean =>
  onConvoy(p) && ((p.x >= 2 && p.x <= 6) || !!vehicleAt(s, p));

export const groundNow = (s: GameState): Ground | undefined =>
  s.road?.scene ? groundOf(s.road.scene.id, convoyEnd(s)) : undefined;

const keyOf = (p: { x: number; y: number }): string => `${p.x},${p.y}`;
const near = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;

// ---------------------------------------------------------------------------------------------
// Avant : ce qu'on voit, et ce qu'on choisit
// ---------------------------------------------------------------------------------------------

export function openScene(ctx: Ctx, road: RoadState, id: Scene['id']): void {
  road.scene = { id, done: 0, gone: [] };
  road.step = 'approach';
  roadMoved(ctx);
  const scene = SCENES[id];
  log(ctx, 'turn', scene.story[0] ?? 'Le convoi s’arrête.');
}

export function choiceCost(c: SceneChoice): {
  works: number;
  fuel: number;
  lead: number;
  gold: number;
} {
  return {
    gold: c.cost?.gold ?? 0,
    works: c.cost?.works ?? 0,
    fuel: c.cost?.fuel ?? 0,
    lead: c.cost?.lead ?? 0,
  };
}

export function choiceProblem(s: GameState, c: SceneChoice): string | null {
  const scene = sceneOf(s);
  const road = s.road;
  if (!scene || road?.step !== 'approach') return 'Ce n’est pas le moment.';
  const faction = FACTIONS[scene.faction];
  const signed =
    scene.id === 'barrage' && (rides(s, 'percepteur') || !!road.flags?.includes('douane-plans'));
  if (c.friend && !signed && repOf(s, scene.faction) < 1)
    return `Il faudrait que ${faction.the} ${faction.likes}.`;
  const cost = choiceCost(c);
  if ((s.survival?.works?.points ?? 0) < cost.works) return `Il faut ${cost.works} pièces.`;
  if (s.money < cost.gold * 100) return `Il faut ${cost.gold} po.`;
  if (road.fuel < cost.fuel) return `Il faut ${cost.fuel} braise.`;
  if (cost.lead > 0 && (road.trip?.lead ?? 0) <= cost.lead) return 'La nuit est trop proche.';
  return null;
}

export const REP_MAX = 3;

/** Une faction retient ce que l'on a fait. */
export function remember(ctx: Ctx, f: FactionId, by: number): void {
  const road = ctx.s.road;
  if (!road || by === 0) return;
  const now = Math.max(-REP_MAX, Math.min(REP_MAX, repOf(ctx.s, f) + by));
  road.rep = { ...road.rep, [f]: now };
  const { the, recalls } = FACTIONS[f];
  log(
    ctx,
    'info',
    `${the.charAt(0).toUpperCase()}${the.slice(1)} ${recalls}, ${by > 0 ? 'en bien' : 'en mal'}.`,
  );
}

/** Ennemis de plus au premier rang : une faction fâchée, ou une parole de trop. */
export const grudgeFoes = (s: GameState): number => {
  const scene = sceneOf(s);
  if (!scene) return 0;
  return (
    Math.min(2, Math.max(0, -repOf(s, scene.faction))) +
    (s.road?.scene?.extra ?? 0) +
    (s.road?.trouble ? 1 : 0)
  );
};

// ---------------------------------------------------------------------------------------------
// Le combat
// ---------------------------------------------------------------------------------------------

/** Cases où ce groupe peut surgir, les plus proches d'abord. */
function landing(ctx: Ctx, at: Pos, high: boolean): Cell[] {
  const s = ctx.s;
  const index = ctx.world.maps[ROAD_MAP];
  if (!index) return [];
  const z = high ? DECK : 0;
  const free = (c: Cell): boolean =>
    c.walkable &&
    c.z === z &&
    c.y !== 7 &&
    c.y !== 12 &&
    !onConvoy(c) &&
    !s.creatures.some(
      (o) => !o.dead && o.mapId === ROAD_MAP && near(o.pos, c) && samePos(o.pos, c),
    );
  const start = index.def.cells
    .filter((c) => c.walkable && c.z === z && !onConvoy(c))
    .sort(
      (a, b) =>
        Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y) || a.x - b.x,
    )[0];
  return start ? cellsByDistance(index, toPos(start), free) : [];
}
const samePos = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  a.x === b.x && a.y === b.y;

function arrive(ctx: Ctx, wave: SceneWave, i: number, more: number): Creature[] {
  const s = ctx.s;
  const road = s.road;
  const scene = sceneOf(s);
  const ground = groundNow(s);
  if (!road?.scene || !scene || !ground) return [];
  road.arrived = [...road.arrived, `v${i}`];
  const [x, y] = ground.zones[wave.at];
  const high = wave.at === 'ledgeN' || wave.at === 'ledgeS';
  const elite = (s.survival?.level ?? 3) >= 5;
  const crew = [...wave.crew, ...wave.crew.slice(0, more)];
  const out: Creature[] = [];
  crew.forEach((id, k) => {
    const t = (elite ? ctx.world.templates[`${id}-elite`] : undefined) ?? ctx.world.templates[id];
    const spot = landing(ctx, { x, y, layer: 0 }, high)[0];
    if (!t || !spot) return;
    const n = s.creatures.filter((c) => c.templateId === t.id).length + 1;
    const c = newCreature(
      t,
      `arret-${i}-${k + 1}`,
      t.level >= 4 && !elite ? t.name : `${t.name} ${n}`,
      ROAD_MAP,
      toPos(spot),
      FOE_GROUP,
    );
    c.side = 'enemy';
    // Un tireur reste à distance ; les autres se partagent les héros et Grand-Mère.
    c.role = k % 2 || wave.at === 'post' || SHOOTERS.includes(id) ? 'hunter' : 'breaker';
    if (id === THIEF_ID) c.job = 'thief';
    if (id === WRECKER_ID && scene.goal !== 'rescue') c.job = 'wrecker';
    if (scene.asleep && road.scene?.alarm === undefined) c.job = 'holder';
    if (road.vows?.includes('effroi')) c.frightened = 2;
    s.creatures.push(c);
    out.push(c);
    if (s.combat) enroll(ctx, c);
  });
  if (out.length > 0) {
    ctx.events.push({ type: 'climbed', creatureIds: out.map((c) => c.id) });
    log(ctx, 'turn', `Arrivent : ${out.map((c) => c.name).join(', ')}.`);
  }
  return out;
}

const waveRound = (sc: RoadScene, scene: Scene, w: SceneWave): number =>
  scene.asleep && w.round > 1 ? (sc.alarm ?? 90) + w.round - 2 : w.round;

const waiting = (s: GameState): { w: SceneWave; i: number; round: number }[] => {
  const scene = sceneOf(s);
  const sc = s.road?.scene;
  if (!scene || !sc) return [];
  return scene.waves
    .map((w, i) => ({ w, i, round: waveRound(sc, scene, w) }))
    .filter((o) => !s.road?.arrived.includes(`v${o.i}`));
};

/** Le combat continue-t-il sans personne en face ? */
export function sceneGoesOn(s: GameState): boolean {
  const scene = sceneOf(s);
  return !!scene && (scene.goal === 'slay' || scene.goal === 'hold') && waiting(s).length > 0;
}

/** Tout le monde en place : les gens à ramener, et la première vague. */
export function setScene(ctx: Ctx): Creature[] {
  const s = ctx.s;
  const scene = sceneOf(s);
  const ground = groundNow(s);
  if (!scene || !ground) return [];
  roadMoved(ctx);
  ground.folk.forEach((p, i) => {
    const t = ctx.world.templates[REFUGEE_ID];
    if (!t) return;
    const c = newCreature(
      t,
      `rescape-${i + 1}`,
      ['La charronne', 'Le vieux', 'La petite'][i] ?? t.name,
      ROAD_MAP,
      p,
      'fortin',
    );
    c.pinned = true;
    c.frail = true;
    s.creatures.push(c);
  });
  return waiting(s)
    .filter((o) => o.round <= 1)
    .flatMap((o, k) => arrive(ctx, o.w, o.i, k === 0 ? grudgeFoes(s) : 0));
}

/** Ce qui s'annonce pour ce round. */
export function sceneBeat(s: GameState, round: number): string | null {
  const scene = sceneOf(s);
  if (!scene) return null;
  if (scene.goal === 'hold' && round > scene.need) return 'Les roues sont dégagées : on repart.';
  return waiting(s).find((o) => o.round === round)?.w.notice ?? null;
}

/** Début d'un round. */
export function sceneRound(ctx: Ctx, round: number): void {
  const s = ctx.s;
  const road = s.road;
  const scene = sceneOf(s);
  if (!road?.scene || !scene) return;
  if (scene.goal === 'hold' && round > scene.need) {
    road.passed = true;
    return;
  }
  if (scene.asleep && road.scene.alarm === undefined && round >= ALARM_ROUND)
    raiseAlarm(ctx, 'Une ronde passe, et s’arrête. Ils ont vu le convoi.');
  const foes = s.creatures.some(
    (c) => c.side === 'enemy' && c.group === FOE_GROUP && !c.dead && !c.leftBehind,
  );
  const due = waiting(s).filter((o) => o.round <= round);
  const next = due.length === 0 && !foes && sceneGoesOn(s) ? waiting(s).slice(0, 1) : due;
  for (const o of next) arrive(ctx, o.w, o.i, 0);
  const soon = sceneBeat(s, round + 1);
  if (soon) call(ctx, `Au prochain round — ${soon}`, 'route');
}

function raiseAlarm(ctx: Ctx, why: string): void {
  const s = ctx.s;
  const sc = s.road?.scene;
  if (!sc || sc.alarm !== undefined) return;
  sc.alarm = s.combat?.round ?? 1;
  for (const c of s.creatures) if (c.job === 'holder') delete c.job;
  call(ctx, `L’alerte est donnée. ${why}`, 'bad');
}

/** Après chaque action : ce qu'on a rendu, qui est à bord, qui a vu quoi. */
export function sceneWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const sc = road?.scene;
  const scene = sceneOf(s);
  if (!road || !sc || !scene || !s.combat || s.combat.outcome) return;
  for (const c of s.creatures) {
    if (!c.carries || (!c.dead && c.hp > 0)) continue;
    giveBack(ctx, c);
  }
  if (sc.alarm === undefined && scene.asleep) {
    const guards = s.creatures.filter((c) => c.job === 'holder');
    const hurt = guards.find(
      (c) => c.dead || c.hp < (ctx.world.templates[c.templateId]?.hpMax ?? 0),
    );
    const seen = guards.some(
      (g) =>
        !g.dead &&
        s.creatures.some(
          (c) =>
            c.side === 'party' &&
            !c.dead &&
            !c.structure &&
            !onDeck(s, c.pos) &&
            distanceFeet(g.pos, c.pos) <= ALARM_FEET,
        ),
    );
    if (hurt) raiseAlarm(ctx, 'Un cri, un choc : tout le campement se lève.');
    else if (seen) raiseAlarm(ctx, 'Quelqu’un a levé la tête au mauvais moment.');
  }
  if (scene.goal === 'rescue') {
    for (const c of s.creatures) {
      if (!isRefugee(c) || c.dead || c.pinned || c.saved || !onDeck(s, c.pos)) continue;
      c.saved = true;
      sc.done += 1;
      call(ctx, `${c.name} est à bord.`, 'good');
    }
    const out = s.creatures.filter((c) => isRefugee(c) && !c.dead && !c.saved);
    if (!sc.open && out.length === 0)
      open(
        ctx,
        sc,
        sc.done > 0
          ? 'Tout le monde est là : on peut repartir.'
          : 'Plus personne à sauver : on peut repartir.',
      );
    else if (!sc.open && sc.done > 0) sc.open = true;
  }
  if (!sc.open && scene.goal === 'work' && sc.done >= scene.need)
    open(
      ctx,
      sc,
      sc.id === 'barrage'
        ? 'La barrière est levée : on peut repartir.'
        : 'Le passage est libre : on peut repartir.',
    );
}

function open(ctx: Ctx, sc: RoadScene, text: string): void {
  sc.open = true;
  call(ctx, text, 'good');
}

function giveBack(ctx: Ctx, c: Creature): void {
  const { road, survival } = ctx.s;
  if (!c.carries || !road || !survival?.works) return;
  survival.works = { ...survival.works, points: survival.works.points + c.carries.works };
  road.fuel += c.carries.fuel;
  log(ctx, 'info', `${c.name} lâche ce qu’il emportait : vous le récupérez.`);
  delete c.carries;
}

// ---------------------------------------------------------------------------------------------
// Ce que l'on fait sur place
// ---------------------------------------------------------------------------------------------

export type SiteAct = 'work' | 'free' | 'grab' | 'steal' | 'sabotage' | 'flee';
export const SITE_COST: Readonly<Record<SiteAct, number>> = {
  work: 2,
  free: 1,
  grab: 1,
  steal: 2,
  sabotage: 2,
  flee: 1,
};

/** L'objectif à portée de main (caisse ou treuil), s'il y en a un. */
export function spotInReach(s: GameState, c: Creature): Pos | undefined {
  const gone = new Set(s.road?.scene?.gone);
  if (onDeck(s, c.pos)) return undefined;
  return groundNow(s)?.spots.find((p) => near(p, c.pos) && !gone.has(keyOf(p)));
}
export const pinnedInReach = (s: GameState, c: Creature): Creature | undefined =>
  s.creatures.find((x) => x.pinned && !x.dead && near(x.pos, c.pos));

/** Le wagon debout que l'on peut toucher d'ici. */
export const wagonInReach = (s: GameState, p: { x: number; y: number }) =>
  wagonsOf(s).find(
    (w) =>
      w.hp > 0 &&
      p.y >= 7 &&
      p.y <= 12 &&
      p.x >= w.x &&
      p.x < w.x + 7 &&
      (vehicleAt(s, p) === w || vehicleAt(s, { x: p.x, y: p.y === 7 ? 8 : 11 }) === w),
  );

export function siteProblem(s: GameState, c: Creature, act: SiteAct): string | null {
  const scene = sceneOf(s);
  const sc = s.road?.scene;
  if (!scene || !sc || s.road?.step !== 'chase') return 'Rien à faire ici.';
  switch (act) {
    case 'work':
      if (scene.goal !== 'work') return 'Rien à faire ici.';
      if (sc.open) return 'C’est fait.';
      return spotInReach(s, c) ? null : `Il faut être ${scene.work?.at ?? 'sur place'}.`;
    case 'grab':
      if (scene.goal !== 'loot') return 'Rien à prendre ici.';
      return spotInReach(s, c) ? null : `Il faut être ${scene.work?.at ?? 'sur place'}.`;
    case 'free':
      return pinnedInReach(s, c) ? null : 'Personne à dégager à portée.';
    case 'steal':
      return onDeck(s, c.pos) && vehicleAt(s, c.pos) ? null : 'Il faut être sur un wagon.';
    case 'sabotage':
      return wagonInReach(s, c.pos) ? null : 'Aucun wagon à portée.';
    case 'flee':
      return c.pos.y === 0 || c.pos.y === 19 || c.pos.x >= 56 ? null : 'Trop loin du bord.';
  }
}

export function siteAct(ctx: Ctx, c: Creature, act: SiteAct): void {
  const s = ctx.s;
  const road = s.road;
  const sc = road?.scene;
  const scene = sceneOf(s);
  const works = s.survival?.works;
  if (!road || !sc || !scene) return;
  switch (act) {
    case 'work': {
      const degree = rollCheck(
        ctx,
        c,
        [{ label: 'Athlétisme', value: eventBonus(ctx.world, c, 'athletics') }],
        WORK_DC,
        { label: scene.work?.act ?? 'Travailler' },
      );
      const by = degree === 'critSuccess' ? 2 : degree === 'success' ? 1 : 0;
      sc.done = Math.min(scene.need, sc.done + by);
      log(
        ctx,
        'info',
        by ? `${scene.work?.act ?? 'Travail'} : ${sc.done}/${scene.need}.` : 'Rien ne bouge.',
      );
      return;
    }
    case 'free': {
      const who = pinnedInReach(s, c);
      if (!who) return;
      delete who.pinned;
      call(ctx, `${who.name} est libre, et court vers le convoi.`, 'good');
      return;
    }
    case 'grab': {
      const p = spotInReach(s, c);
      if (!p) return;
      sc.gone = [...sc.gone, keyOf(p)];
      sc.done += 1;
      sc.open = true;
      roadMoved(ctx);
      call(
        ctx,
        `Une caisse de prise (${sc.done}/${scene.need}). On peut repartir quand on veut.`,
        'good',
      );
      raiseAlarm(ctx, 'Une caisse qui bouge, cela s’entend.');
      return;
    }
    case 'steal': {
      const n = Math.min(STEAL_WORKS, works?.points ?? 0);
      const f = n === 0 ? Math.min(1, road.fuel) : 0;
      if (works && s.survival) s.survival.works = { ...works, points: works.points - n };
      road.fuel -= f;
      c.carries = { works: n, fuel: f };
      if (n + f > 0)
        call(
          ctx,
          `On vous vole ! ${c.name} : ${n ? `${n} pièce${n > 1 ? 's' : ''}` : '1 braise'}`,
          'bad',
        );
      else log(ctx, 'info', `${c.name} fouille, et ne trouve rien.`);
      return;
    }
    case 'sabotage': {
      const w = wagonInReach(s, c.pos);
      if (w) hurtVehicle(ctx, w, rollDice(ctx, 2, 8).total + 3, `Les pinces de ${c.name}`);
      return;
    }
    case 'flee': {
      const from = toPos(c.pos);
      if (c.carries && c.carries.works + c.carries.fuel > 0)
        call(ctx, `${c.name} disparaît avec ce qu’il a pris.`, 'bad');
      else log(ctx, 'info', `${c.name} disparaît.`);
      ctx.events.push({ type: 'fell', creatureId: c.id, from, to: null, away: 'fled' });
      delete c.carries;
      c.leftBehind = true;
      c.mapId = ROADSIDE;
      if (s.combat) s.combat.actionsLeft = 0;
      return;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Repartir
// ---------------------------------------------------------------------------------------------

/** Ceux qui resteraient en arrière si l'on repartait maintenant. */
export const strandedOf = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      c.mapId === ROAD_MAP &&
      !c.dead &&
      !c.structure &&
      !c.summon &&
      !onDeck(s, c.pos),
  );

export function rollProblem(s: GameState): string | null {
  const sc = s.road?.scene;
  const scene = sceneOf(s);
  if (!sc || !scene || !s.combat) return 'Le convoi roule déjà.';
  if (scene.goal === 'hold') return `Les roues sont prises jusqu’à la fin du round ${scene.need}.`;
  if (scene.goal === 'slay') return 'L’essieu n’est pas prêt : il faut les chasser.';
  if (!sc.open)
    return scene.goal === 'work'
      ? 'Le passage est encore fermé.'
      : scene.goal === 'loot'
        ? 'Repartir les mains vides ?'
        : 'Personne n’est encore à bord.';
  const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
  if (!hero || !onDeck(s, hero.pos)) return `${hero?.name ?? 'Votre héros'} n’est pas à bord.`;
  return null;
}

/** On repart : un garde qui n'est pas à bord est perdu ; une recrue nous rattrape, affaiblie. */
export function rollAway(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const why = rollProblem(s);
  if (why || !road) fail('not_allowed', why ?? 'Pas de route.');
  const left = strandedOf(s);
  for (const c of left) {
    log(ctx, 'damage', `${c.name} reste en arrière. Le convoi ne s’arrête pas.`);
    road.tally = { ...road.tally, lost: [...road.tally.lost, c.name] };
    c.tempHp = 0;
    c.hp = 0;
    die(ctx, c);
    c.fallen = true;
  }
  if (left.length > 0) {
    remember(ctx, 'deteles', -1);
    gripe(ctx, 'abandon');
  }
  road.passed = true;
}

/** Ce que l'on rapporte en plus du butin, ligne par ligne. */
export function sceneSpoils(s: GameState): { works: number; fuel: number; why: string }[] {
  const sc = s.road?.scene;
  const scene = sceneOf(s);
  if (!sc || !scene?.each) return [];
  // Tous les ennemis vaincus : on a le temps de tout ramasser.
  const calm = !s.road?.passed;
  const living = s.creatures.filter((c) => isRefugee(c) && !c.dead).length;
  const n = scene.goal === 'rescue' ? (calm ? living : sc.done) : calm ? scene.need : sc.done;
  return n > 0
    ? [
        {
          works: scene.each.works * n,
          fuel: scene.each.fuel * n,
          why:
            scene.goal === 'rescue'
              ? `${n} rescapé${n > 1 ? 's' : ''}`
              : `${n} caisse${n > 1 ? 's' : ''}`,
        },
      ]
    : [];
}

export const canWalk = (c: Creature): boolean => canAct(c) && !c.pinned;
