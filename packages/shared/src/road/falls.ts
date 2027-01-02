/**
 * Rogue Riders : tomber sur la route, perdre un char ou un wagon.
 *
 * Agripper le bord (Player Core : Réflexes) d'abord. Raté : un héros ou une recrue peut dépenser un
 * point d'héroïsme pour se rattraper à l'arrière du convoi, à terre ; sinon il manque le reste du
 * combat. Un garde est perdu pour la partie, un ennemi est éliminé.
 */
import { atSpeed } from './speed.ts';
import type { Ctx, ModifierPart } from '../combat/core.ts';
import {
  adjustDamage,
  applyDamage,
  decide,
  die,
  flies,
  log,
  occupant,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
  templateOf,
} from '../combat/core.ts';
import { canAct, distanceFeet } from '../rules/geometry.ts';
import { GRAB_EDGE_DC } from '../combat/chasm.ts';
import { heroPointsEligible, heroPointsOf } from '../combat/heroPoints.ts';
import { MIDI_ID } from '../data/roadFoes.ts';
import { WAGONS } from '../data/wagons.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import type { Creature } from '../state/types.ts';
import { boardSkill, braced, weaveDc } from './board.ts';
import {
  ROADSIDE,
  ROAD_MAP,
  chariotsOf,
  isWagon,
  onConvoy,
  ridersOf,
  vehicleAt,
  wagonAtSlot,
  wagonsOf,
  working,
} from './layout.ts';
import { closeRanks, moduleOn } from './foeConvoy.ts';
import { dismissHorse, hurtHorse } from './riders.ts';
import { hasCard, hasFind } from './owned.ts';
import { gripe } from './passengers.ts';
import type { RoadVehicle, WagonKind } from './types.ts';
import { roadMoved } from './vehicles.ts';

/** Solidité des véhicules (structure en bois, GM Core p. 252, arrondie pour des chars légers). */
export const VEHICLE_HARDNESS = 5;
export function solidity(s: Ctx['s'], v: RoadVehicle): number {
  if (!isWagon(v)) return VEHICLE_HARDNESS;
  return (
    VEHICLE_HARDNESS +
    (v.kind === 'plateau' && v.up === 'b' ? 5 : 0) +
    (hasCard(s, 'toles') ? 3 : 0) +
    (working(s, 'forge')?.up === 'b' ? 3 : 0)
  );
}

/** Case libre la plus en arrière du convoi. */
function rearCell(ctx: Ctx, who: Creature): Pos | undefined {
  const index = ctx.world.maps[ROAD_MAP];
  if (!index) return undefined;
  const cells = index.def.cells
    .filter(
      (c) =>
        c.walkable &&
        onConvoy(c) &&
        !!vehicleAt(ctx.s, c) &&
        vehicleAt(ctx.s, c)?.leaving === undefined &&
        !occupant(ctx.s, ROAD_MAP, c, who.id) &&
        !(ctx.s.traps ?? []).some((t) => t.pos.x === c.x && t.pos.y === c.y),
    )
    .sort((a, b) => b.x - a.x || Math.abs(a.y - 9.5) - Math.abs(b.y - 9.5));
  return cells[0] ? toPos(cells[0]) : undefined;
}

/** Monseigneur ne tombe pas : un char le cueille, et il s'en va. On le reverra. */
export function retire(ctx: Ctx, midi: Creature, words: string): void {
  const road = ctx.s.road;
  if (!road || road.midiGone) return;
  road.midiGone = true;
  shout(ctx, midi, words);
  log(ctx, 'turn', `${midi.name} se retire : un char le cueille au passage.`);
  ctx.events.push({
    type: 'fell',
    creatureId: midi.id,
    from: toPos(midi.pos),
    to: null,
    away: 'fled',
  });
  midi.leftBehind = true;
  midi.mapId = ROADSIDE;
}

/** Il s'en va pour de bon, vivant. */
export function fleeAway(ctx: Ctx, c: Creature): void {
  ctx.events.push({ type: 'fell', creatureId: c.id, from: toPos(c.pos), to: null, away: 'fled' });
  log(ctx, 'turn', `${c.name} s’enfuit.`);
  delete c.carries;
  c.leftBehind = true;
  c.mapId = ROADSIDE;
}

/** `c` a quitté le convoi (ou son char) : ce qu'il devient. */
export function swept(ctx: Ctx, c: Creature): void {
  const road = ctx.s.road;
  if (!road || c.dead) return;
  if (c.mount) return dismissHorse(ctx, c);
  if (c.templateId === MIDI_ID && !road.unmasked)
    return retire(ctx, c, 'Voilà qui est mérité. À midi, mon enfant.');
  const from = toPos(c.pos);
  if (c.side === 'enemy' || !heroPointsEligible(c)) {
    ctx.events.push({ type: 'fell', creatureId: c.id, from, to: null });
    log(ctx, 'damage', `${c.name} tombe sur la route et disparaît dans la poussière.`);
    c.tempHp = 0;
    if (c.side === 'enemy') road.tally = { ...road.tally, thrown: road.tally.thrown + 1 };
    else road.tally = { ...road.tally, lost: [...road.tally.lost, c.name] };
    c.hp = 0;
    die(ctx, c);
    c.fallen = true;
    if (c.side === 'enemy') roadTakes(ctx, c, from);
    return;
  }
  // Le chat des Brandon, une fois par combat.
  const cat = hasFind(ctx.s, 'chat') && !road.catUsed ? rearCell(ctx, c) : undefined;
  if (cat) {
    road.catUsed = true;
    c.pos = cat;
    ctx.events.push({ type: 'fell', creatureId: c.id, from, to: cat });
    call(ctx, `${c.name} est repêché à l’arrière. Le chat des Brandon n’a pas bougé.`, 'good');
    setProne(ctx, c, 'se hisse à bord');
    return;
  }
  // Inconscient ou endormi, on ne se rattrape à rien : pas de point d'héroïsme à dépenser.
  const awake = !c.unconscious && !c.asleep;
  const points = !awake || moduleOn(ctx.s, 'doom') ? 0 : heroPointsOf(c);
  const spot = points > 0 ? rearCell(ctx, c) : undefined;
  const saved =
    !!spot &&
    decide(ctx, {
      creatureId: c.id,
      reaction: 'heroPoint',
      title: `Point d’héroïsme (${points} restant${points > 1 ? 's' : ''})`,
      text: `${c.name} tombe sur la route. Dépenser un point pour se rattraper à l’arrière du convoi, à terre ? Sinon, il manquera le reste du combat.`,
      defaultYes: true,
    });
  if (saved && spot) {
    c.heroPoints = points - 1;
    c.pos = spot;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Point d’héroïsme' });
    ctx.events.push({ type: 'fell', creatureId: c.id, from, to: spot });
    log(
      ctx,
      'reaction',
      `${c.name} dépense un point d’héroïsme : une chaîne, une main, il se hisse à l’arrière.`,
    );
    setProne(ctx, c, 'se hisse à bord');
    return;
  }
  ctx.events.push({ type: 'fell', creatureId: c.id, from, to: null });
  log(ctx, 'damage', `${c.name} tombe sur la route : il manquera le reste du combat.`);
  road.tally = { ...road.tally, lost: [...road.tally.lost, c.name] };
  c.leftBehind = true;
  c.mapId = ROADSIDE;
  c.prone = false;
  c.restraint = null;
}

/** Cartes « Planches savonnées » et « Pied de convoyeur ». */
const footing = (s: Ctx['s'], c: Creature): ModifierPart[] => [
  ...(c.side === 'enemy' && hasCard(s, 'savon')
    ? [{ label: 'planches savonnées', value: -3 }]
    : []),
  ...(c.side === 'party' && hasCard(s, 'pied') ? [{ label: 'pied de convoyeur', value: 4 }] : []),
];

/** Un ennemi vient de tomber sur la route : ce que vos cartes en font. */
function roadTakes(ctx: Ctx, c: Creature, from: Pos): void {
  const s = ctx.s;
  const others = (feet: number): Creature[] =>
    s.creatures.filter(
      (x) =>
        x.side === 'enemy' &&
        x.id !== c.id &&
        !x.dead &&
        !x.structure &&
        x.mapId === ROAD_MAP &&
        distanceFeet(x.pos, from) <= feet,
    );
  if (hasCard(s, 'prend')) {
    const scared = others(30).filter((x) => x.frightened < 1);
    for (const x of scared) {
      x.frightened = 1;
      ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Effrayé 1' });
    }
    if (scared.length > 0)
      log(ctx, 'info', `La route l’a pris : ${scared.map((x) => x.name).join(', ')} effrayés 1.`);
  }
  if (hasCard(s, 'brule')) {
    const near = others(10);
    if (near.length === 0) return;
    const roll = rollDice(ctx, 2, 6);
    log(ctx, 'damage', `La Route brûle : ${roll.text} = ${roll.total} de feu.`);
    const quiet = ctx.quietDamage;
    ctx.quietDamage = true;
    for (const x of near) applyDamage(ctx, x, adjustDamage(ctx, x, roll.total, 'fire'), false);
    ctx.quietDamage = quiet ?? false;
  }
}

/** `c` bascule d'un plancher ; `edge` : la dernière case sûre, où il peut se retenir. */
export function fallOffRoad(ctx: Ctx, c: Creature, edge: Pos): void {
  if (flies(ctx.world, c)) {
    log(ctx, 'info', `${c.name} bat des ailes et ne tombe pas.`);
    return;
  }
  if (ctx.s.road?.scene) return drop(ctx, c, edge);
  const canGrab = !c.unconscious && !c.asleep;
  const degree = canGrab
    ? rollCheck(
        ctx,
        c,
        [...saveParts(ctx.world, c, 'reflex', 0, true), ...braced(ctx.s, c), ...footing(ctx.s, c)],
        atSpeed(ctx.s, GRAB_EDGE_DC),
        {
          label: 'Se rattraper au bord',
        },
      )
    : 'failure';
  if ((degree === 'success' || degree === 'critSuccess') && !occupant(ctx.s, c.mapId, edge, c.id)) {
    c.pos = toPos(edge);
    const steady = !!templateOf(ctx.world, c).abilities.steadyBalance;
    if (degree === 'success' && !steady) setProne(ctx, c, 'se rattrape au bord');
    else log(ctx, 'info', `${c.name} se rattrape au bord.`);
    return;
  }
  swept(ctx, c);
}

/** Convoi à l'arrêt : on tombe de 10 ft, pas sous les roues (Player Core p. 421). */
function drop(ctx: Ctx, c: Creature, edge: Pos): void {
  const index = ctx.world.maps[ROAD_MAP];
  const spot = index?.def.cells
    .filter(
      (k) =>
        k.walkable &&
        k.z === 0 &&
        Math.max(Math.abs(k.x - edge.x), Math.abs(k.y - edge.y)) <= 2 &&
        !occupant(ctx.s, ROAD_MAP, k, c.id),
    )
    .sort(
      (a, b) => Math.hypot(a.x - edge.x, a.y - edge.y) - Math.hypot(b.x - edge.x, b.y - edge.y),
    )[0];
  if (!spot) return;
  const from = toPos(c.pos);
  c.pos = toPos(spot);
  ctx.events.push({ type: 'fell', creatureId: c.id, from, to: c.pos });
  log(ctx, 'damage', `${c.name} tombe du convoi (10 ft).`);
  applyDamage(ctx, c, 5, false, 0, 'bludgeoning');
  if (!c.dead && c.hp > 0) setProne(ctx, c, 'chute');
}

/** Sauter pendant que le convoi zigzague : false s'il n'arrive pas en face. */
export function clearsTheGap(ctx: Ctx, c: Creature): boolean {
  const { label, bonus } = boardSkill(ctx.world, c);
  const degree = rollCheck(
    ctx,
    c,
    [{ label, value: bonus }, ...footing(ctx.s, c).filter((p) => p.value > 0)],
    weaveDc(ctx.s),
    {
      label: 'Sauter, le convoi zigzague',
    },
  );
  return degree === 'success' || degree === 'critSuccess';
}

/** Un véhicule quitte la route, avec tout ce qui est resté dessus. */
export function loseVehicle(ctx: Ctx, v: RoadVehicle, why: string): void {
  const s = ctx.s;
  const road = s.road;
  if (!road) return;
  const aboard = ridersOf(s, v);
  // Un char accroché part avec le wagon qu'il tenait.
  if (isWagon(v))
    for (const o of chariotsOf(s))
      if (o.hooked && wagonAtSlot(s, o.slot ?? 0) === v)
        loseVehicle(ctx, o, 'est emporté avec le wagon qu’il tenait');
  log(ctx, 'turn', `${v.name} ${why}.`);
  const wreck = v.hp <= 0 || /écrase|disloque|explose/.test(why);
  ctx.events.push({
    type: 'vehicleLost',
    vehicleId: v.id,
    name: v.name,
    ...(wreck ? { wreck } : {}),
  });
  if (isWagon(v)) {
    road.tally = { ...road.tally, wagons: [...road.tally.wagons, v.name] };
    gripe(ctx, 'wagon');
  }
  if (v.own && v.kind === 'cheval') road.steedDown = true;
  else if (v.own) delete road.buggy;
  else if (!isWagon(v)) road.tally = { ...road.tally, chariots: road.tally.chariots + 1 };
  s.traps = (s.traps ?? []).filter((t) => vehicleAt(s, t.pos) !== v);
  s.zones = s.zones.filter((z) => !z.cells.some((k) => vehicleAt(s, k) === v));
  road.fuses = road.fuses.filter((f) => vehicleAt(s, f.at) !== v);
  // Les ouvrages partent avec le wagon.
  const works = new Set(aboard.filter((c) => c.structure).map((c) => c.id));
  s.creatures = s.creatures.filter((c) => !works.has(c.id));
  road.vehicles = road.vehicles.filter((x) => x.id !== v.id);
  roadMoved(ctx);
  for (const c of aboard) {
    if (c.structure || (c.chief && jumpsClear(ctx, c))) continue;
    // Le char a fait demi-tour : ceux d'en face s'en vont, ils ne tombent pas.
    if (v.fled && c.side === 'enemy' && !c.mount) fleeAway(ctx, c);
    else swept(ctx, c);
  }
  if (v.kind === 'fourgon') closeRanks(ctx, v);
}

/** Un chef ne finit pas sous les roues : il saute sur le fourgon voisin, ou à votre bord. */
function jumpsClear(ctx: Ctx, chief: Creature): boolean {
  const s = ctx.s;
  const index = ctx.world.maps[ROAD_MAP];
  if (!canAct(chief) || !index) return false;
  const free = (keep: (p: { x: number; y: number }) => boolean): Pos | undefined => {
    const c = index.def.cells
      .filter((k) => k.walkable && keep(k) && !occupant(s, ROAD_MAP, k, chief.id))
      .sort(
        (a, b) =>
          Math.hypot(a.x - chief.pos.x, a.y - chief.pos.y) -
          Math.hypot(b.x - chief.pos.x, b.y - chief.pos.y),
      )[0];
    return c && toPos(c);
  };
  const to =
    free((p) => {
      const on = vehicleAt(s, p);
      return !!on && on.kind === 'fourgon' && on.leaving === undefined;
    }) ?? free((p) => onConvoy(p) && !!vehicleAt(s, p));
  if (!to) return false;
  const from = toPos(chief.pos);
  chief.pos = to;
  ctx.events.push({ type: 'pushed', creatureId: chief.id, path: [from, to] });
  call(
    ctx,
    `${chief.name.split(',')[0]} saute ${onConvoy(to) ? 'à votre bord' : 'sur le fourgon voisin'} !`,
    'bad',
  );
  return true;
}

/** Dégâts à un véhicule. Un wagon brisé tient tant que d'autres le suivent ; la queue se décroche. */
export function hurtVehicle(ctx: Ctx, v: RoadVehicle, raw: number, by: string, fire = false): void {
  if (hurtHorse(ctx, v, raw, by)) return;
  const burns = fire && isWagon(v) && !!WAGONS[v.kind as WagonKind].burns;
  const amount = burns ? raw * 2 : raw;
  const hard = solidity(ctx.s, v);
  const road = ctx.s.road;
  if (!road) return;
  const after = Math.max(0, amount - hard);
  if (after <= 0) {
    log(ctx, 'damage', `${by} : ${v.name} encaisse (Solidité ${hard}).`);
    return;
  }
  const dealt = Math.min(v.hp, after);
  v.hp -= dealt;
  ctx.events.push({ type: 'vehicleHit', vehicleId: v.id, amount: after, by });
  log(
    ctx,
    'damage',
    `${by} : ${v.name} ${burns ? 's’embrase et ' : ''}perd ${after} PV (${v.hp}/${v.hpMax}).`,
  );
  if (v.hp > 0) return;
  if (!isWagon(v)) {
    if (v.leaving === undefined) {
      v.leaving = (ctx.s.combat?.round ?? 0) + 1;
      if (v.own)
        call(ctx, `${v.name} se disloque : tout le monde saute avant la fin du round !`, 'bad');
      else call(ctx, `${v.name} se disloque : il quitte la route à la fin du round.`, 'good');
    }
    return;
  }
  const tail = wagonsOf(ctx.s).at(-1);
  if (!tail) return;
  // Brisé au milieu du convoi : ses attelages tiennent, et le reste du choc passe à la queue.
  if (tail.id !== v.id) {
    if (after > dealt) hurtVehicle(ctx, tail, after - dealt, `Les attelages de ${v.name}`);
    return;
  }
  if (road.scene) {
    call(ctx, `${v.name} est brisé.`, 'bad');
    return;
  }
  if (v.leaving !== undefined || road.step !== 'chase') return;
  v.leaving = (ctx.s.combat?.round ?? 0) + 2;
  call(
    ctx,
    `${v.name} se décroche ! Tout le monde vers l’avant avant la fin du prochain round.`,
    'bad',
  );
}

/** Annonce de la route, à l'écran et au journal. */
export function call(ctx: Ctx, text: string, tone: 'route' | 'good' | 'bad'): void {
  ctx.events.push({ type: 'roadCall', text, tone });
  log(ctx, 'turn', text);
}

export function shout(ctx: Ctx, c: Creature | undefined, text: string): void {
  if (!c) return;
  ctx.events.push({ type: 'shout', creatureId: c.id, text });
  log(ctx, 'info', `${c.name} : « ${text} »`);
}

/** Tous ceux de ces cases : Réflexes, ou à terre ; au bord sur un échec critique, ils basculent. */
export function jolt(
  ctx: Ctx,
  who: readonly Creature[],
  dc: number,
  label: string,
  edgeFalls: (c: Creature) => boolean = () => false,
): void {
  for (const c of [...who]) {
    if (c.dead || c.structure || c.mapId !== ROAD_MAP || !ctx.s.creatures.includes(c)) continue;
    if (templateOf(ctx.world, c).engine || c.mount) continue;
    // Tour au parapet : rien ne s'y passe. Plateau aux rambardes : on s'y tient mieux.
    const on = vehicleAt(ctx.s, c.pos);
    if (on?.kind === 'tour' && on.up === 'b') continue;
    const rail = on?.kind === 'plateau' && on.up === 'a' && c.side === 'party';
    const degree = rollCheck(
      ctx,
      c,
      [
        ...saveParts(ctx.world, c, 'reflex', 0, true),
        ...(rail ? [{ label: 'rambardes', value: 2 }] : braced(ctx.s, c)),
      ],
      atSpeed(ctx.s, dc),
      { label },
    );
    if (degree === 'critFailure' && edgeFalls(c) && !rail) fallOffRoad(ctx, c, toPos(c.pos));
    else if (degree === 'failure' || degree === 'critFailure')
      setProne(ctx, c, label.toLowerCase());
  }
}

/** Fin du combat : ceux que la poussière avait pris rattrapent le convoi. */
export function catchUp(ctx: Ctx): void {
  for (const c of ctx.s.creatures) {
    if (!c.leftBehind || c.side !== 'party') continue;
    const spot = rearCell(ctx, c);
    if (!spot) continue;
    delete c.leftBehind;
    c.mapId = ROAD_MAP;
    c.pos = spot;
  }
}
