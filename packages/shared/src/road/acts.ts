/** Rogue Riders, lot 7 : la fin d'un acte, l'entracte, et le bout de la Route. */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { degreeDef } from '../data/degrees.ts';
import { roadEventById } from '../data/roadEvents.ts';
import { HERO_ROADS } from '../data/roadHeroes.ts';
import { drawLevelTraits } from '../survival/heroRun.ts';
import { TRADES, openStalls } from './stalls.ts';
import { ACTS, actOf, drawTrip, startLead, stopAt } from './journey.ts';
import type { ActId } from './journey.ts';
import { wagonsOf } from './layout.ts';
import { crewOf } from './worn.ts';

export const isTrophy = (id: string): boolean => id.startsWith('trophee-');
export const FINALE = 'fin';
export const isFinale = (id: string): boolean => id === FINALE;

/** Ce que l'entracte rend aux wagons et à Grand-Mère. */
export const REST_WAGON = 30;
export const REST_BEAST = 35;

/** Le boss est derrière. Son chef est tombé : un trophée. Au troisième acte : la fin. */
export function closeAct(ctx: Ctx, trophy: boolean): void {
  const road = ctx.s.road;
  if (!road?.trip) return;
  const act = actOf(road.trip);
  delete road.site;
  if (act < 3 && !trophy) return nextAct(ctx, false);
  road.event = { id: act < 3 ? `trophee-${act}` : FINALE };
  road.step = 'event';
  const e = roadEventById(road.event.id);
  if (e) log(ctx, 'turn', `${e.name}. ${e.text}`);
}

/** L'entracte : on dort pour de bon, on répare, trois étals attendent, et la carte est neuve. */
export function nextAct(ctx: Ctx, won: boolean): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road?.trip || !run) return;
  const old = road.trip;
  const act = Math.min(3, actOf(old) + 1) as ActId;
  const been = old.path.flatMap((id) => {
    const x = stopAt(old, id);
    return [x?.pursuit, x?.foot, x?.elite].filter((v) => v !== undefined);
  });
  road.seen = [...(road.seen ?? []), ...been];
  const next = drawTrip(ctx.dice, act, road.seen);
  road.trip = { ...next, wins: old.wins, lead: startLead(road.degree) };
  road.aided = [];
  const worn = crewOf(s).some((c) => c.worn);
  const { stalls } = stopAt(old, old.at) ?? {};
  for (const c of s.creatures) {
    if (c.dead || c.side !== 'party') continue;
    const max = maxHpOf(ctx.world, c);
    if (c.id === run.heartId) c.hp = Math.min(max, c.hp + REST_BEAST);
    else if (!c.structure || c.id === run.emberId) {
      c.hp = max;
      c.wounded = 0;
    }
  }
  for (const w of wagonsOf(s)) w.hp = Math.min(w.hpMax, w.hp + REST_WAGON);
  road.step = 'halt';
  road.site = { kind: 'entracte' };
  road.gains = [
    ...(road.gains ?? []),
    'Une vraie nuit : tout le monde retrouve ses PV',
    ...(worn ? ['Les affaiblis le restent : il leur faut un soigneur'] : []),
    `Grand-Mère : jusqu’à ${REST_BEAST} PV rendus ; chaque wagon : jusqu’à ${REST_WAGON}`,
  ];
  openStalls(ctx, stalls ?? TRADES, {
    why: won ? 'Leur chef est tombé' : 'La route est à vous',
    size: won ? 'rich' : 'small',
  });
  // On n'entre pas dans un acte trop jeune, même quand on a évité les combats.
  const level = run.level ?? 3;
  if (!run.pendingLevel && level < act + 2) {
    run.pendingLevel = level + 1;
    drawLevelTraits(ctx);
  }
  log(ctx, 'turn', `Acte ${'I'.repeat(act)}, ${ACTS[act].name}. ${ACTS[act].intro}`);
}

/** Le dernier choix est fait. */
export function endRoad(ctx: Ctx): void {
  const s = ctx.s;
  const road = s.road;
  const run = s.survival;
  if (!road || !run) return;
  const told = road.tales?.find((t) => t.id === FINALE);
  const option = roadEventById(FINALE)?.options.find((o) => o.name === told?.choice);
  delete road.event;
  road.step = 'over';
  run.phase = 'won';
  run.victory = true;
  const kit = run.hero?.kit;
  road.report = {
    result: 'passed',
    act: 3,
    text: told?.text ?? '',
    midi: degreeDef(road.degree)?.won ?? 'Vous y êtes. Alors ? Il regardait, ou pas ?',
    ending: {
      name: option?.end ?? 'Le bout de la Route',
      text: told?.text ?? '',
      hero: kit ? HERO_ROADS[kit].last : 'On rentre. C’est par où, au fait ?',
    },
  };
  log(ctx, 'turn', `Fin : ${road.report.ending?.name}.`);
  ctx.events.push({ type: 'waveEnded', wave: run.wave, result: 'won' });
}
