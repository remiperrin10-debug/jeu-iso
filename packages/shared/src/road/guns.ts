/**
 * Rogue Riders, lot 8 : l'artillerie. Avant l'abordage, qui a une baliste tire de loin, un coup par
 * engin ; puis leurs mangonneaux répondent. En combat, un char à mangonneau reste au large et
 * annonce, un round d'avance, où tombera son pot à braise.
 */
import { ridersWatch } from './riders.ts';
import type { Ctx } from '../combat/core.ts';
import {
  adjustDamage,
  applyDamage,
  defenseParts,
  fail,
  log,
  rollCheck,
  rollDice,
  saveParts,
  sum,
} from '../combat/core.ts';
import { basicSaveFactor } from '../combat/spells.ts';
import { DEGREE_LABELS, degreeChances, degreeOf } from '../rules/checks.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameEvent, GameState, World } from '../state/types.ts';
import { hurtVehicle, loseVehicle } from './falls.ts';
import { hasCard } from './owned.ts';
import { firebolt } from '../combat/siege.ts';
import {
  ROAD_MAP,
  chariotsOf,
  driverOf,
  isWagon,
  onOurs,
  ridersOf,
  vehicleAt,
  wagonsOf,
} from './layout.ts';
import type { Manoeuvre, RoadVehicle, SalvoAim } from './types.ts';

type At = { x: number; y: number };

const veteran = (s: GameState): boolean => (s.survival?.level ?? 3) >= 5;
/** Pot à braise : dés et DD, selon votre niveau. */
export const potDice = (s: GameState): number => (veteran(s) ? 4 : 3);
export const potDc = (s: GameState): number => (veteran(s) ? 20 : 18);

/** Les neuf cases sous le pot. */
export const potCells = (at: At): At[] =>
  [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: at.x + dx, y: at.y + dy })));

/** Quelqu'un pour servir le mangonneau, en plus du conducteur. */
export const gunnerOf = (s: GameState, v: RoadVehicle): Creature | undefined =>
  ridersOf(s, v).find((c) => c.side === 'enemy' && c.id !== v.driverId && canAct(c));

export const gunReady = (s: GameState, v: RoadVehicle): boolean =>
  v.gun === 'ready' && v.leaving === undefined && !!gunnerOf(s, v);

/** L'endroit où un pot ferait le plus de mal aux vôtres. */
export function bestShot(s: GameState): At | null {
  const ours = s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.dead &&
      !c.structure &&
      c.hp > 0 &&
      c.mapId === ROAD_MAP &&
      onOurs(s, c.pos),
  );
  const worth = (p: At): number =>
    ours.reduce(
      (n, c) =>
        Math.max(Math.abs(c.pos.x - p.x), Math.abs(c.pos.y - p.y)) <= 1
          ? n + (c.npcAlly ? 1 : 2)
          : n,
      0,
    );
  const best = ours
    .map((c) => ({ at: { x: c.pos.x, y: c.pos.y }, n: worth(c.pos) }))
    .sort((a, b) => b.n - a.n || a.at.x - b.at.x || a.at.y - b.at.y)[0];
  return best?.at ?? null;
}

/** Ce que fait un char à mangonneau : tirer, recharger ; hors d'usage, il aborde comme un lourd. */
export function planGun(s: GameState, v: RoadVehicle): Manoeuvre | null {
  if (v.kind !== 'batterie' || !gunReady(s, v)) return null;
  if (v.shot === s.combat?.round) return { kind: 'load' };
  const at = bestShot(s);
  return at ? { kind: 'fire', at } : { kind: 'load' };
}

/** Le pot tombe : Réflexes de base pour tous, et le plancher en dessous. */
export function fireGun(ctx: Ctx, v: RoadVehicle, at: At): void {
  const s = ctx.s;
  if (!gunReady(s, v)) return;
  v.shot = s.combat?.round ?? 0;
  const cells = potCells(at);
  ctx.events.push({ type: 'potShot', vehicleId: v.id, at: { ...at } });
  ctx.events.push({
    type: 'bossZone',
    creatureId: gunnerOf(s, v)?.id ?? '',
    name: 'Pot à braise',
    damage: 'fire',
    cells: cells.map((k) => ({ ...k, layer: 0 as const })),
  });
  const roll = rollDice(ctx, potDice(s), 6);
  const hit = s.creatures.filter(
    (c) =>
      !c.dead &&
      !c.structure &&
      c.mapId === ROAD_MAP &&
      cells.some((k) => k.x === c.pos.x && k.y === c.pos.y),
  );
  log(
    ctx,
    'damage',
    `${v.name} tire. Le pot à braise éclate : ${roll.text} = ${roll.total}${hit.length ? '' : ', personne n’est touché'}.`,
  );
  const quiet = ctx.quietDamage;
  ctx.quietDamage = true;
  for (const c of hit) {
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'reflex'), potDc(s), {
      label: 'Réflexes contre le pot à braise',
    });
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount > 0)
      applyDamage(ctx, c, adjustDamage(ctx, c, amount, 'fire'), degree === 'critFailure');
  }
  ctx.quietDamage = quiet ?? false;
  const under = vehicleAt(s, at);
  if (under && (isWagon(under) || under.own))
    hurtVehicle(ctx, under, roll.total, 'Le pot à braise', true);
}

// ---------------------------------------------------------------------------------------------
// La salve
// ---------------------------------------------------------------------------------------------

/** Vos balistes en état. */
export const ourGuns = (s: GameState): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.structure === 'ballista' &&
      c.side === 'party' &&
      !c.dead &&
      c.mapId === ROAD_MAP &&
      c.hp > 0,
  );
export const theirGuns = (s: GameState): RoadVehicle[] =>
  chariotsOf(s).filter((v) => gunReady(s, v));

/** Une salve n'a lieu que si quelqu'un a de quoi tirer. */
export const salvoDue = (s: GameState): boolean =>
  chariotsOf(s).length > 0 && ourGuns(s).length + theirGuns(s).length > 0;

export const SALVO_AIMS: Readonly<Record<SalvoAim, { name: string; text: string }>> = {
  hull: {
    name: 'La caisse',
    text: '4d8 au char. À 0 PV, il se disloque avec tout son équipage.',
  },
  driver: { name: 'Le conducteur', text: '2d8 + 2. Sans lui, le char quitte la route.' },
  crew: { name: 'Le pont', text: '2d8 à chacun des autres, à bord.' },
  gun: { name: 'Le mangonneau', text: 'Brisé : il ne répondra pas, et ne tirera plus.' },
};

/** Un cavalier n'a ni caisse ni pont. */
const MOUNTED_AIMS: Partial<
  Record<RoadVehicle['kind'], Partial<Record<SalvoAim, { name: string; text: string }>>>
> = {
  cheval: {
    driver: { name: 'Le cavalier', text: '2d8 + 2. Sans lui, le cheval s’en va.' },
    hull: { name: 'Le cheval', text: '4d8. Abattu, son cavalier saute, ou tombe sur la route.' },
  },
  sidecar: {
    driver: { name: 'Le pilote', text: '2d8 + 2. L’archer prendra sa place.' },
    hull: { name: 'La moto', text: '4d8. À 0 PV, elle se disloque avec tout son équipage.' },
    crew: { name: 'L’archer', text: '2d8.' },
  },
};
export const aimWords = (v: RoadVehicle, aim: SalvoAim): { name: string; text: string } =>
  MOUNTED_AIMS[v.kind]?.[aim] ?? SALVO_AIMS[aim];

export function openSalvo(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  const at = bestShot(s);
  // Chacun vise ailleurs : le meilleur coup, puis les wagons de la queue.
  const spare = [...wagonsOf(s)].reverse();
  road.salvo = {
    left: ourGuns(s).flatMap((c) => (hasCard(s, 'salve') ? [c.id, c.id] : [c.id])),
    threats: theirGuns(s).flatMap((v, i) => {
      const w = spare[i - 1];
      const p = i === 0 || !w ? at : { x: w.x + 3, y: w.y + 1 };
      return p ? [{ id: v.id, at: p }] : [];
    }),
    notes: [],
  };
  road.step = 'salvo';
  ctx.events.push({ type: 'inSight' });
  log(ctx, 'turn', 'Ils sont encore loin. C’est le moment de tirer.');
}

export interface SalvoOdds {
  bonus: number;
  dc: number;
  pct: number;
}

/** Pourquoi viser cela est impossible, ou null. */
export function salvoProblem(s: GameState, v: RoadVehicle, aim: SalvoAim): string | null {
  if (aim === 'driver' && !driverOf(s, v))
    return v.driverId ? 'Plus de conducteur.' : 'Personne aux rênes : ils sont attelés.';
  if (aim === 'gun' && v.gun !== 'ready')
    return v.gun === 'broken' ? 'Déjà brisé.' : 'Pas de mangonneau à bord.';
  if (aim === 'crew' && !crewOn(s, v).length) return 'Plus personne sur le pont.';
  return null;
}

const crewOn = (s: GameState, v: RoadVehicle): Creature[] =>
  ridersOf(s, v).filter((c) => c.id !== v.driverId && !c.mount);

/** Bonus de baliste (8 + niveau du héros), contre un DD selon ce que l'on vise. */
export function salvoOdds(s: GameState, world: World, v: RoadVehicle, aim: SalvoAim): SalvoOdds {
  const level = s.survival?.level ?? 3;
  const bonus = 8 + level + (hasCard(s, 'sifflet') ? 1 : 0);
  const driver = driverOf(s, v);
  const dc =
    aim === 'hull'
      ? 14 + level
      : aim === 'driver' && driver
        ? sum(defenseParts(world, driver, 'none', [])) + level - 1
        : aim === 'gun'
          ? 17 + level
          : 16 + level;
  const odds = degreeChances(bonus, dc);
  return { bonus, dc, pct: Math.round((odds.success + odds.critSuccess) * 100) };
}

export function salvoShot(ctx: Ctx, shot: { gun: string; vehicleId: string; aim: SalvoAim }): void {
  const s = ctx.s;
  const salvo = s.road?.salvo;
  const v = chariotsOf(s).find((x) => x.id === shot.vehicleId);
  if (!salvo || s.road?.step !== 'salvo') fail('not_allowed', 'Ce n’est pas le moment.');
  if (!salvo.left.includes(shot.gun)) fail('not_allowed', 'Cette baliste a déjà tiré.');
  if (!v) fail('invalid_target', 'Ce char n’est plus là.');
  const why = salvoProblem(s, v, shot.aim);
  if (why) fail('not_allowed', why);
  const used = salvo.left.indexOf(shot.gun);
  salvo.left = salvo.left.filter((_, i) => i !== used);
  const { bonus, dc } = salvoOdds(s, ctx.world, v, shot.aim);
  const natural = ctx.dice.die(20);
  const degree = degreeOf(natural + bonus, dc, natural);
  const crit = degree === 'critSuccess';
  const ok = crit || degree === 'success';
  const roll = `Baliste : ${natural} + ${bonus} = ${natural + bonus} contre DD ${dc}, ${DEGREE_LABELS[degree].toLowerCase()}`;
  // Le trait part d'abord : ce qu'il fait suit.
  const seen: Extract<GameEvent, { type: 'salvoShot' }> = {
    type: 'salvoShot',
    ...shot,
    ok,
    text: `Le trait passe au-dessus de ${v.name}.`,
  };
  ctx.events.push(seen);
  const text = ok ? land(ctx, v, shot.aim, crit) : seen.text;
  seen.text = text;
  salvo.notes = [...salvo.notes, { ok, roll, text }];
  log(ctx, 'roll', `${roll}. ${text}`);
}

function land(ctx: Ctx, v: RoadVehicle, aim: SalvoAim, crit: boolean): string {
  const s = ctx.s;
  const times = crit ? 2 : 1;
  const more = hasCard(s, 'carreaux') ? 1 : 0;
  if (aim === 'gun') {
    v.gun = 'broken';
    return `Le mangonneau de ${v.name} vole en éclats. Il ne tirera pas.`;
  }
  if (aim === 'hull') {
    const n = rollDice(ctx, 4 + more, 8).total * times;
    const horse = s.creatures.find((c) => c.id === v.mountId);
    if (horse) {
      // Pas de caisse : le trait est pour le cheval.
      hurtVehicle(ctx, v, n, 'Le trait de baliste');
      if (!horse.dead) return `${horse.name} encaisse (${horse.hp} PV restants).`;
      ridersWatch(ctx);
      return `${horse.name} s’effondre.`;
    }
    const before = v.hp;
    hurtVehicle(ctx, v, n, 'Le trait de baliste');
    if (v.hp > 0) return `${v.name} perd ${before - v.hp} PV (${v.hp}/${v.hpMax}).`;
    const aboard = ridersOf(s, v).length;
    loseVehicle(ctx, v, 'se disloque avant de vous atteindre');
    return `${v.name} se disloque, avec ses ${aboard} occupants.`;
  }
  if (aim === 'driver') {
    const driver = driverOf(s, v);
    if (!driver) return 'Personne aux rênes.';
    const n = (rollDice(ctx, 2 + more, 8).total + 2) * times;
    applyDamage(ctx, driver, adjustDamage(ctx, driver, n, 'piercing'), crit);
    if (!driver.dead) firebolt(ctx, driver);
    return driver.dead || driver.hp <= 0
      ? `${driver.name} tombe : plus personne ne tient les rênes de ${v.name}.`
      : `${driver.name} : ${n} dégâts, il tient encore.`;
  }
  const n = rollDice(ctx, 2 + more, 8).total * times;
  const hit = crewOn(s, v);
  for (const c of hit) {
    applyDamage(ctx, c, adjustDamage(ctx, c, n, 'piercing'), false);
    if (!c.dead) firebolt(ctx, c);
  }
  const down = hit.filter((c) => c.dead || c.hp <= 0).length;
  return `${n} dégâts à chacun sur le pont de ${v.name}${down ? `, ${down} à terre` : ''}.`;
}

/** Fin de la salve : ceux qui le peuvent encore répondent. */
export function theyAnswer(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  for (const t of road?.salvo?.threats ?? []) {
    const v = chariotsOf(s).find((x) => x.id === t.id);
    if (v) fireGun(ctx, v, t.at);
    // Au premier round, il tire de nouveau.
    if (v) delete v.shot;
  }
  delete road?.salvo;
}

/** Ce que tire l'ordinateur (simulations) : un mangonneau d'abord, puis le conducteur le mieux entouré. */
export function salvoChoice(
  s: GameState,
): { gun: string; vehicleId: string; aim: SalvoAim } | null {
  const gun = s.road?.salvo?.left[0];
  if (!gun) return null;
  const list = chariotsOf(s);
  const loud = list.find((v) => gunReady(s, v));
  if (loud) return { gun, vehicleId: loud.id, aim: 'gun' };
  const led = list
    .filter((v) => driverOf(s, v))
    .sort((a, b) => ridersOf(s, b).length - ridersOf(s, a).length)[0];
  if (led) return { gun, vehicleId: led.id, aim: 'driver' };
  const other = list[0];
  return other ? { gun, vehicleId: other.id, aim: 'hull' } : null;
}

/** Qui va tirer, et où cela tombera. */
export const potTargets = (s: GameState): { from: RoadVehicle; at: At }[] => {
  const list = chariotsOf(s).filter((v) => gunReady(s, v));
  return [
    ...(s.road?.salvo?.threats ?? []).flatMap((t) => {
      const from = list.find((v) => v.id === t.id);
      return from ? [{ from, at: t.at }] : [];
    }),
    ...list.flatMap((v) => (v.plan?.kind === 'fire' ? [{ from: v, at: v.plan.at }] : [])),
  ];
};
/** Zones rouges : là où des pots vont tomber. */
export const potZones = (s: GameState): At[] => potTargets(s).flatMap(({ at }) => potCells(at));
