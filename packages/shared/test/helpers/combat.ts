import type { Creature, Ctx, GameState, Intent, Pos, Roller, World } from '../../src/index.ts';
import {
  destinations,
  outingDue,
  applyIntent,
  buildTestMaps,
  createDraft,
  createWorld,
  eventById,
  finalizeDraft,
  newCreature,
  patchRect,
  seedState,
} from '../../src/index.ts';
import type { CellPatch } from '../../src/maps/builder.ts';

/** Lanceur de dés scripté : renvoie les valeurs dans l'ordre (dé par dé). */
export function scripted(values: number[]): Roller {
  const queue = [...values];
  const next = (sides: number): number => {
    const v = queue.shift();
    if (v === undefined) throw new Error('Plus de valeurs de dé scriptées.');
    if (v < 1 || v > sides) throw new Error(`Valeur ${v} impossible sur un d${sides}.`);
    return v;
  };
  return {
    get state() {
      return queue.length;
    },
    die: next,
    dice: (count, sides) => Array.from({ length: count }, () => next(sides)),
  };
}

/** Monde avec une petite carte ouverte (« arene ») en plus des cartes de test. */
export function arenaWorld(
  w = 10,
  h = 10,
  edit?: (patch: (x0: number, y0: number, x1: number, y1: number, p: CellPatch) => void) => void,
): World {
  const d = createDraft('arene', w, h);
  edit?.((x0, y0, x1, y1, p) => patchRect(d, x0, y0, x1, y1, p));
  return createWorld([...buildTestMaps(), finalizeDraft(d)]);
}

export interface Placement {
  id: string;
  templateId: string;
  pos: Pos;
}

/** État de combat sur l'arène, avec les créatures placées et l'ordre donné. */
export function combatState(world: World, placements: Placement[], mapId = 'arene'): GameState {
  const creatures: Creature[] = placements.map((p) => {
    const t = world.templates[p.templateId];
    if (!t) throw new Error(`profil ${p.templateId}`);
    return newCreature(t, p.id, p.id, mapId, p.pos, t.side === 'enemy' ? 'g' : '');
  });
  const first = placements[0]?.id ?? '';
  return {
    rev: 0,
    mapId,
    creatures,
    selectedIds: [],
    rng: seedState(7),
    seed: 7,
    log: [],
    zones: [],
    money: 0,
    npcs: [],
    containers: [],
    quests: {},
    flags: [],
    story: null,
    dialogue: null,
    askReactions: false,
    pendingReaction: null,
    combat: {
      group: 'g',
      round: 1,
      order: placements.map((p) => p.id),
      initiative: Object.fromEntries(placements.map((p, i) => [p.id, 30 - i])),
      activeId: first,
      actionsLeft: 3,
      attacksThisTurn: 0,
      targetsAttackedThisTurn: [],
      diagonalParity: 0,
      reactionAvailable: Object.fromEntries(placements.map((p) => [p.id, true])),
      precisionUsedThisRound: {},
      demoralizeImmune: {},
      outcome: null,
      flourishUsed: false,
      acted: placements.slice(0, 1).map((p) => p.id),
      minion: null,
      lastStrike: null,
      initiativeSkill: Object.fromEntries(placements.map((p) => [p.id, 'perception' as const])),
    },
  };
}

export function ctxOf(world: World, state: GameState, dice: Roller): Ctx {
  return { s: JSON.parse(JSON.stringify(state)) as GameState, world, dice, events: [] };
}

export function creature(s: GameState, id: string): Creature {
  const c = s.creatures.find((x) => x.id === id);
  if (!c) throw new Error(`créature ${id}`);
  return c;
}

export const P = (x: number, y: number, layer: 0 | 1 = 0): Pos => ({ x, y, layer });

export function apply(state: GameState, intent: Intent, world: World): GameState {
  const r = applyIntent(state, intent, world);
  if (!r.ok) throw new Error(`intention refusée : ${r.reason} — ${r.message}`);
  return r.state;
}

/** Rogue Riders : combat gagné, on ouvre chaque cadeau et on prend la bourse (le dernier choix). */
export function takePrize(state: GameState, world: World, index?: number): GameState {
  if (!state.road?.market?.gifts?.length && !state.road?.hire) return state;
  let s = structuredClone(state);
  s.combat = null;
  // Le Rider qui attend ne monte pas : les essais gardent leur équipe.
  delete s.road?.hire;
  // Un trophée ou une prise passe avant la halte.
  const step = s.road?.step;
  if (s.road) s.road.step = 'halt';
  for (;;) {
    const n = s.road?.market?.gifts?.[0]?.options.length;
    if (!n) break;
    const act = { do: 'gift' as const, gift: 0, index: index ?? n - 1 };
    s = apply(s, { type: 'roadHalt', act }, world);
  }
  if (s.road && step) s.road.step = step;
  return s;
}

/** Survie : répond à tout ce qui attend, au plus simple (dernier choix : gratuit et sans jet). */
export function settleAll(state: GameState, world: World): GameState {
  let s = state;
  for (;;) {
    const event = eventById(s.survival?.eventId ?? '');
    if (event) s = apply(s, { type: 'chooseEvent', index: event.choices.length - 1 }, world);
    else if (s.survival?.pactOffer?.length)
      s = apply(s, { type: 'choosePact', index: null }, world);
    else return s;
  }
}

/** Survie : une sortie (vers `place`, ou la première destination), sans rien y prendre. */
export function goOut(state: GameState, world: World, place?: number): GameState {
  let s = settleAll(state, world);
  const r = s.survival?.region;
  if (r && outingDue(s))
    s = apply(s, { type: 'travel', place: place ?? destinations(r)[0] ?? -1 }, world);
  return settleAll(s, world);
}

/** Survie : refuse les pactes, sort si c'est dû, puis lance la vague. */
export function launchWave(state: GameState, world: World): GameState {
  let s = state;
  if (s.survival?.relicOffer?.length) s = apply(s, { type: 'chooseRelic', index: 0 }, world);
  s = goOut(s, world);
  return apply(s, { type: 'nextWave' }, world);
}
