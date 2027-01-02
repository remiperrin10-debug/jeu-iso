/**
 * Rogue Riders : quand ils sont en train de perdre, certains s'enfuient et d'autres se rendent
 * (demande de Rémi, 02/01/2027).
 *
 * La moitié hors de combat, les trois quarts, leur chef tombé : à chaque fois, chacun fait un jet de
 * Volonté. Un animal peut fuir, pas se rendre ; un humain peut les deux ; un mort-vivant, une plante
 * ou une gelée, ni l'un ni l'autre. Les fanatiques de Midi (les Mèches, leur Crieur) restent.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, saveParts, templateOf } from '../combat/core.ts';
import { ELITES } from '../data/elites.ts';
import { CRIER_ID, MIDI_ID, TORCH_ID } from '../data/roadFoes.ts';
import { FACTIONS, isRefugee } from '../data/scenes.ts';
import type { FactionId } from '../data/scenes.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState } from '../state/types.ts';
import { call, fleeAway, shout } from './falls.ts';
import { chariotsOf, driverOf, onConvoy, ridersOf, ROAD_MAP, vehicleAt } from './layout.ts';
import { moveGold } from './prizes.ts';
import { remember } from './scene.ts';
import { pursuitOf } from './stages.ts';
import type { MercyId, RoadVehicle } from './types.ts';

const FOES = 'poursuite';
/** En dessous, ce n'est pas une troupe : on se bat jusqu'au bout. */
const TROOP = 4;
/** DD de Volonté au premier doute, puis à chaque nouveau malheur. */
export const MORALE_DC = 15;
const WORSE = 2;
/** Leurs chefs : quand l'un tombe, les autres doutent. */
const LEADERS = /^(zenith-crieur|puits-contremaitre|detele-capitaine|montalbe-aine|gracie-manque)/;
const FANATICS = [TORCH_ID, CRIER_ID, MIDI_ID];

/** Ce que cette créature peut faire quand tout va mal. */
export function nerveOf(ctx: Pick<Ctx, 'world'>, c: Creature): { flee: boolean; yields: boolean } {
  const no = { flee: false, yields: false };
  if (c.chief || c.mount || c.structure || c.summon || isRefugee(c)) return no;
  if (FANATICS.some((id) => c.templateId.startsWith(id))) return no;
  if (Object.values(ELITES).some((e) => e.name === c.name)) return no;
  const traits = templateOf(ctx.world, c).traits ?? [];
  if (['undead', 'construct', 'plant', 'ooze', 'mindless'].some((t) => traits.includes(t)))
    return no;
  if (traits.includes('humanoid')) return { flee: true, yields: true };
  return { flee: traits.includes('animal') || traits.includes('beast'), yields: false };
}

/** La faction d'un ennemi, d'après son espèce. */
export function factionOf(templateId: string): FactionId | undefined {
  if (templateId.startsWith('zenith')) return 'cavaliers';
  if (templateId.startsWith('puits')) return 'compagnie';
  if (templateId.startsWith('ferraille')) return 'ferrailleurs';
  if (templateId.startsWith('detele')) return 'deteles';
  return templateId.startsWith('eteint') ? 'eteints' : undefined;
}

/** On n'a fait aucun quartier à ceux-là : ils ne se rendront plus. */
const quarterFlag = (f: FactionId): string => `sans-quartier-${f}`;

/** Encore dans le combat : ni à terre, ni parti, ni rendu, ni en fuite. */
export const fighting = (c: Creature): boolean =>
  c.side === 'enemy' &&
  c.group === FOES &&
  !c.mount &&
  !c.dead &&
  !c.leftBehind &&
  c.hp > 0 &&
  !c.broken;

/** Combien de raisons ils ont de douter, maintenant. */
function troubles(s: GameState): number {
  const all = s.creatures.filter(
    (c) => c.side === 'enemy' && c.group === FOES && !c.mount && !c.structure && !c.summon,
  );
  if (all.length < TROOP) return 0;
  const out = all.filter((c) => !fighting(c)).length;
  const lost = all.some(
    (c) =>
      !fighting(c) &&
      (LEADERS.test(c.templateId) || Object.values(ELITES).some((e) => e.name === c.name)),
  );
  return Number(out * 2 >= all.length) + Number(out * 4 >= all.length * 3) + Number(lost);
}

/** Après chaque action : ceux qui craquent, et ceux qui viennent d'atteindre le bord. */
export function moraleWatch(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  if (!road || !s.combat || s.combat.outcome || road.yielded) return;
  const p = pursuitOf(s);
  // La nuit ne doute pas ; et le convoi d'avant n'a plus peur de rien.
  if (!road.walk && (p.dark || p.convoy)) return;
  const why = troubles(s);
  if (why > 0) {
    const fled: string[] = [];
    const gave: Creature[] = [];
    for (const c of s.creatures.filter(fighting)) {
      if ((c.nerve ?? 0) >= why || !canAct(c)) continue;
      // Sur la proie, on ne lâche pas la caisse.
      if (c.mapId === ROAD_MAP && vehicleAt(s, c.pos)?.prey) continue;
      c.nerve = why;
      const { flee, yields } = nerveOf(ctx, c);
      if (!flee && !yields) continue;
      const will = saveParts(ctx.world, c, 'will').reduce((a, x) => a + x.value, 0);
      const level = Math.max(0, (s.survival?.level ?? 3) - 3);
      const dc = MORALE_DC + level + WORSE * (why - 1) + c.frightened;
      if (ctx.dice.die(20) + will >= dc) continue;
      const f = factionOf(c.templateId);
      const mercy = !f || !road.flags?.includes(quarterFlag(f));
      if (yields && mercy && cornered(s, c)) {
        c.broken = 'yield';
        gave.push(c);
      } else {
        c.broken = 'flee';
        fled.push(c.name);
      }
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: c.id,
        text: c.broken === 'yield' ? 'Se rend !' : 'Fuit !',
      });
      road.fuses = road.fuses.filter((x) => x.creatureId !== c.id);
    }
    if (gave[0]) shout(ctx, gave[0], gave.length > 1 ? 'On se rend !' : 'Je me rends !');
    if (fled.length > 0)
      call(ctx, `${list(fled)} ${fled.length > 1 ? 'prennent' : 'prend'} la fuite !`, 'good');
    if (gave.length > 0)
      call(
        ctx,
        `${list(gave.map((c) => c.name))} ${gave.length > 1 ? 'jettent leurs armes' : 'jette ses armes'}.`,
        'good',
      );
  }
  retreat(ctx);
  slipAway(ctx);
}

const list = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : (names[0] ?? '');

/** Sans issue (à votre bord, ou déjà bien blessé), on se rend plutôt que de courir. */
function cornered(s: GameState, c: Creature): boolean {
  if (c.mapId === ROAD_MAP && !s.road?.scene) return onConvoy(c.pos);
  return s.creatures.some(
    (x) =>
      x.side === 'party' &&
      canAct(x) &&
      x.mapId === c.mapId &&
      Math.max(Math.abs(x.pos.x - c.pos.x), Math.abs(x.pos.y - c.pos.y)) <= 2,
  );
}

/** Un char dont le conducteur, ou tous les combattants, ont craqué abandonne la poursuite. */
function retreat(ctx: Ctx): void {
  const s = ctx.s;
  if (s.road?.scene || s.road?.walk || !s.combat) return;
  for (const v of chariotsOf(s)) {
    if (v.leaving !== undefined || v.fled || v.kind === 'fourgon') continue;
    const crew = ridersOf(s, v).filter((c) => c.side === 'enemy' && !c.mount);
    const driver = driverOf(s, v);
    if (!driver || !crew.some((c) => c.broken === 'flee')) continue;
    const others = crew.filter((c) => c.id !== driver.id);
    if (driver.broken !== 'flee' && others.some((c) => !c.broken)) continue;
    v.fled = true;
    v.leaving = s.combat.round + 1;
    delete v.hooked;
    delete v.plan;
    const ours = ridersOf(s, v).filter((c) => c.side === 'party');
    call(
      ctx,
      `${v.name} fait demi-tour : il quitte la poursuite à la fin de ce round.${
        ours.length > 0 ? ` ${list(ours.map((c) => c.name))} doit sauter, ou partir avec !` : ''
      }`,
      ours.length > 0 ? 'bad' : 'good',
    );
  }
}

const borders = new WeakMap<MapIndex, { x0: number; y0: number; x1: number; y1: number }>();
/** Au bord de la carte : là où l'on disparaît. */
export function atBorder(index: MapIndex, p: { x: number; y: number }): boolean {
  let b = borders.get(index);
  if (!b) {
    const open = index.def.cells.filter((c) => c.walkable);
    b = {
      x0: Math.min(...open.map((c) => c.x)),
      y0: Math.min(...open.map((c) => c.y)),
      x1: Math.max(...open.map((c) => c.x)),
      y1: Math.max(...open.map((c) => c.y)),
    };
    borders.set(index, b);
  }
  return p.x <= b.x0 || p.y <= b.y0 || p.x >= b.x1 || p.y >= b.y1;
}

/** À pied : qui fuit et touche le bord de la carte disparaît. */
function slipAway(ctx: Ctx): void {
  const s = ctx.s;
  if (!s.road?.scene && !s.road?.walk) return;
  for (const c of [...s.creatures]) {
    if (c.broken !== 'flee' || c.dead || c.leftBehind) continue;
    const index = ctx.world.maps[c.mapId];
    if (!index || !atBorder(index, c.pos)) continue;
    fleeAway(ctx, c);
    if (s.combat?.activeId === c.id) s.combat.actionsLeft = 0;
  }
}

/** Le combat est gagné : les fuyards filent, et l'on garde les noms de ceux qui se sont rendus. */
export function gatherBroken(ctx: Ctx): { fled: number; gave: number } {
  const s = ctx.s;
  const road = s.road;
  const broken = s.creatures.filter((c) => c.side === 'enemy' && c.broken && !c.dead);
  const fled = broken.filter((c) => c.broken === 'flee');
  for (const c of fled) if (!c.leftBehind) fleeAway(ctx, c);
  const gave = broken.filter((c) => c.broken === 'yield' && !c.leftBehind);
  if (road?.trip && gave.length > 0)
    road.mercy = { who: gave.map((c) => ({ name: c.name, templateId: c.templateId })) };
  return { fled: fled.length, gave: gave.length };
}

// ---------------------------------------------------------------------------------------------
// Ceux qui se sont rendus : un seul choix pour le groupe
// ---------------------------------------------------------------------------------------------

/** Ce que chacun a sur lui, en po, selon l'acte. */
const POCKETS = { 1: 6, 2: 10, 3: 15 } as const;
/** Ce qu'on paie pour le revoir, à la halte suivante. */
const RANSOM = { 1: 18, 2: 28, 3: 40 } as const;

const actNow = (s: GameState): 1 | 2 | 3 => s.road?.trip?.act ?? 1;
export const robGold = (s: GameState): number =>
  POCKETS[actNow(s)] * (s.road?.mercy?.who.length ?? 0);
export const ransomGold = (s: GameState): number => RANSOM[actNow(s)];

/** Places pour des prisonniers : une, deux de plus dans une Cage. */
export const cellsFor = (s: GameState): number =>
  1 + (s.road?.vehicles.some((v) => v.kind === 'cage' && v.hp > 0) ? 2 : 0);
export const cellsLeft = (s: GameState): number =>
  Math.max(0, cellsFor(s) - (s.road?.captives?.length ?? 0));

/** La faction de ceux qui se sont rendus (la plus nombreuse). */
export function mercyFaction(s: GameState): FactionId | undefined {
  const n = new Map<FactionId, number>();
  for (const x of s.road?.mercy?.who ?? []) {
    const f = factionOf(x.templateId);
    if (f) n.set(f, (n.get(f) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export function mercyProblem(s: GameState, choice: MercyId): string | null {
  if (!s.road?.mercy) return 'Personne ne s’est rendu.';
  if (choice === 'take' && cellsLeft(s) < 1) return 'Plus de place pour un prisonnier.';
  return null;
}

export function showMercy(ctx: Ctx, choice: MercyId): void {
  const s = ctx.s;
  const road = s.road;
  const why = mercyProblem(s, choice);
  if (why || !road?.mercy) fail('not_allowed', why ?? 'Personne ne s’est rendu.');
  const who = road.mercy.who;
  const f = mercyFaction(s);
  const many = who.length > 1;
  const gold = robGold(s);
  const names = list(who.map((x) => x.name));
  delete road.mercy;
  const tell = (text: string): void => {
    log(ctx, 'turn', text);
    road.gains = [...(road.gains ?? []), text];
  };
  switch (choice) {
    case 'kill':
      if (f) {
        remember(ctx, f, -2);
        road.flags = [...new Set([...(road.flags ?? []), quarterFlag(f)])];
      }
      return tell(
        `${names} : achevé${many ? 's' : ''}.${f ? ` ${cap(FACTIONS[f].the)} le sauront, et ne se rendront plus.` : ''}`,
      );
    case 'free':
      if (f) remember(ctx, f, 1);
      return tell(`${names} ${many ? 'repartent' : 'repart'} à pied, sans se retourner.`);
    case 'rob':
      moveGold(ctx, gold);
      if (f) remember(ctx, f, -1);
      return tell(
        `${names} : les poches vides, ${many ? 'ils repartent' : 'il repart'}. +${gold} po.`,
      );
    case 'take': {
      const kept = who.slice(0, cellsLeft(s));
      road.captives = [...(road.captives ?? []), ...kept];
      return tell(
        `Prisonnier${kept.length > 1 ? 's' : ''} à bord : ${list(kept.map((x) => x.name))}.${
          kept.length < who.length ? ' Les autres repartent, faute de place.' : ''
        }`,
      );
    }
  }
}
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** À une halte : on rend un prisonnier aux siens, contre rançon. */
export function ransom(ctx: Ctx, index: number): void {
  const road = ctx.s.road;
  const x = road?.captives?.[index];
  if (!road || !x) fail('not_allowed', 'Pas de prisonnier.');
  const gold = ransomGold(ctx.s);
  road.captives = (road.captives ?? []).filter((_, i) => i !== index);
  moveGold(ctx, gold);
  log(ctx, 'info', `${x.name} rentre chez les siens : ${gold} po de rançon.`);
}

/** Cases de ce char où l'un des vôtres est encore (avertissements). */
export const oursAboard = (s: GameState, v: RoadVehicle): Creature[] =>
  s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.dead &&
      !c.structure &&
      c.mapId === ROAD_MAP &&
      vehicleAt(s, c.pos) === v,
  );
