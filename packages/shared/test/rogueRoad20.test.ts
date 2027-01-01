/** Demandes du 01/01/2027, lot 4 : l'histoire d'Ysolde, en trois temps. */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  RIDER_TALES,
  ahead,
  courtable,
  createRoadState,
  kitSpec,
  legOf,
  questStop,
  questWon,
  riderNode,
  riderOptions,
  sceneDue,
  travelProblem,
  trueName,
} from '../src/index.ts';
import type { GameState, KitId } from '../src/index.ts';
import { apply, arenaWorld } from './helpers/combat.ts';

const world = arenaWorld(5, 5);
const save = (name: string, s: GameState): void => {
  if (process.env.ETATS) writeFileSync(`/tmp/et/${name}.json`, JSON.stringify(s));
};
/** À la première halte après un combat, Ysolde à bord. */
function afterWin(
  kit: KitId,
  crew = ['ysolde', kit === 'garance' ? 'lucien' : 'valere'],
): GameState {
  let s = createRoadState(world, { seed: 5 });
  s = apply(s, { type: 'configureHero', spec: kitSpec(kit), prepared: [] }, world);
  s = apply(s, { type: 'roadCrew', companions: crew }, world);
  s = structuredClone(apply(s, { type: 'roadDepart' }, world));
  if (s.road?.trip) s.road.trip.wins = 1;
  // Avec Garance, c'est Lucien qui se confie d'abord : Ysolde attend la fin de l'acte I. On s'y place.
  if (kit === 'garance' && s.road?.trip) s.road.trip.act = 2;
  // N'importe quelle affaire à la halte suffit à la faire venir.
  return apply(s, { type: 'select', characterIds: [] }, world);
}
const poke = (s: GameState): GameState =>
  apply(s, { type: 'roadHalt', act: { do: 'linger', what: 'rest' } } as never, world);
const say = (s: GameState, option: string): GameState =>
  apply(s, { type: 'roadRider', option }, world);

/** Force la scène, comme le ferait la prochaine affaire à la halte. */
function called(s: GameState): GameState {
  const out = structuredClone(s);
  for (const c of out.creatures) if (c.companion) c.hp -= 1;
  return poke(out);
}

describe('textes', () => {
  it('chaque réponse mène quelque part, et chaque conversation finit', () => {
    for (const [id, tale] of Object.entries(RIDER_TALES))
      for (const [k, scene] of Object.entries(tale.scenes)) {
        const starts = k === tale.steps[2] ? [tale.night.friend, tale.night.heart] : ['debut'];
        const seen = new Set<string>(starts);
        for (const n of seen) {
          const node = scene.nodes[n];
          expect(node, `${id} ${k} ${n}`).toBeTruthy();
          expect(node?.options.length, `${id} ${k} ${n}`).toBeGreaterThan(0);
          // Toujours une réponse pour tout le monde.
          expect(
            node?.options.some((o) => !o.heart && !o.kit) || n === 'heure',
            `${id} ${k} ${n}`,
          ).toBe(true);
          for (const o of node?.options ?? []) if (o.to) seen.add(o.to);
        }
        expect([...seen].sort()).toEqual(Object.keys(scene.nodes).sort());
      }
  });
});

describe('Ysolde', () => {
  it('vient d’elle-même après le premier combat, et la route attend', () => {
    const s = called(afterWin('tropiqueur'));
    expect(s.road?.rider).toMatchObject({ id: 'ysolde', scene: 'veillee', node: 'debut' });
    save('y-veillee', s);
    const to = s.road?.trip ? ahead(s.road.trip)[0] : undefined;
    expect(travelProblem(s, to?.id ?? 0)).toMatch(/parle/);
  });

  it('une romance seulement entre un homme et une femme ; un mot pour Tropiqueur', () => {
    const him = called(afterWin('tropiqueur'));
    const her = called(afterWin('garance'));
    expect(courtable(him, 'ysolde')).toBe(true);
    expect(courtable(her, 'ysolde')).toBe(false);
    expect(riderOptions(him).map((o) => o.id)).toContain('bougie');
    expect(riderOptions(her).some((o) => o.heart || o.kit)).toBe(false);
  });

  it('les trois temps : la confidence, le cercueil, la nuit', () => {
    let s = called(afterWin('tropiqueur'));
    for (const o of [
      'bougie',
      'page',
      'metier',
      'sang',
      'main',
      'partir',
      'prendre',
      'gagne',
      'bien',
    ])
      s = say(s, o);
    expect(s.road?.rider?.done).toBe(true);
    s = say(s, 'clore');
    expect(s.road?.rider).toBeUndefined();
    const trip = s.road?.trip;
    const stop = questStop(trip);
    expect(trip && stop).toBeTruthy();
    if (!trip || !stop) return;
    expect(stop).toMatchObject({ kind: 'chasse', pursuit: 'mortemain' });
    expect(stop.leg).toBeGreaterThan(legOf(trip));
    expect(trueName(trip, stop)).toBe('Le cercueil d’Ysolde');
    save('y-carte', s);
    // On y est allé, et l'on a gagné.
    s = structuredClone(s);
    if (s.road?.trip) s.road.trip.at = stop.id;
    questWon(s);
    s = called(s);
    expect(s.road?.rider?.scene).toBe('cercueil');
    save('y-cercueil', s);
    for (const o of ['exacte', 'taire', 'boite', 'garder']) s = say(s, o);
    expect(s.road?.flags).toContain('ysolde-lit');
    s = say(say(s, 'fin'), 'clore');
    expect(sceneDue(s)).toBeNull();
    s = structuredClone(s);
    s.road?.trip?.path.push(1, 2, 3);
    s = called(s);
    expect(s.road?.rider).toMatchObject({ scene: 'nuit', node: 'coeur' });
    save('y-nuit', s);
    for (const o of ['bras', 'suite', 'veux', 'prendre', 'matin', 'fin']) s = say(s, o);
    expect(s.road?.flags).toContain('ysolde-coeur');
    s = say(s, 'clore');
    expect(called(s).road?.rider).toBeUndefined();
  });

  it('avec Garance, une amitié, et pas un mot de trop', () => {
    let s = called(afterWin('garance'));
    for (const o of ['ecris', 'bien', 'partir', 'prendre', 'verrons', 'clore']) s = say(s, o);
    s = structuredClone(s);
    if (s.road) s.road.flags = [...(s.road.flags ?? []), 'ysolde-prise', 'ysolde-2'];
    s.road?.trip?.path.push(1, 2, 3);
    s = called(s);
    expect(s.road?.rider?.node).toBe('amie');
    expect(riderNode(s)?.lines.length).toBeGreaterThan(0);
    for (const o of ['boire', 'rire', 'fin']) s = say(s, o);
    expect(s.road?.flags).toContain('ysolde-amie');
  });

  it('sans elle à bord, c’est un autre qui parle', () => {
    expect(called(afterWin('tropiqueur', ['zelie', 'valere'])).road?.rider?.id).toBe('valere');
  });
});
