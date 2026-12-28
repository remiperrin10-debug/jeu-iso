/** Rogue Riders, lot 7 : au Miroir, Monseigneur Midi se souvient de tout, et chaque souvenir compte. */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import type { GameState } from '../state/types.ts';
import { wholeTally } from './halt.ts';
import { repOf } from './scene.ts';

export interface Memory {
  id: 'paid' | 'refused' | 'liked' | 'unseen' | 'chariots' | 'seen';
  /** Ce qu'il en dit. */
  says: string;
  effect: string;
  /** Bon pour vous. */
  good: boolean;
}

/** Ce dont il se souvient de vous, et ce que cela change. */
export function midiMemory(s: GameState): Memory[] {
  const road = s.road;
  if (!road) return [];
  const all = wholeTally(road);
  const out: Memory[] = [];
  if (road.paid)
    out.push({
      id: 'paid',
      says: 'Vous m’avez laissé un wagon. J’en ai fait un char. Il est solide, vous l’aviez bien choisi.',
      effect: 'Un char de plus au deuxième round',
      good: false,
    });
  else if (road.flags?.includes('midi-non'))
    out.push({
      id: 'refused',
      says: 'Vous m’avez dit non, poliment. J’y ai pensé toute la semaine.',
      effect: 'Il a 20 PV temporaires',
      good: false,
    });
  if (repOf(s, 'cavaliers') >= 1)
    out.push({
      id: 'liked',
      says: 'Mes gens parlent de vous le soir. En bien. C’est embarrassant.',
      effect: 'Deux Mèches hésiteront au moment de sauter',
      good: true,
    });
  if (all.chariots >= 8)
    out.push({
      id: 'chariots',
      says: `${all.chariots} chars. Je les ai comptés. Il m’en manquait, ce matin.`,
      effect: 'Le char aux ossements ne viendra pas',
      good: true,
    });
  if (all.unseen.length >= 3)
    out.push({
      id: 'unseen',
      says: `${all.unseen.length} des miens sont partis sans qu’on les regarde. C’est à vous que je le dois.`,
      effect: 'Tous ses Cavaliers : +1 à l’attaque pendant trois rounds',
      good: false,
    });
  if (all.seen.length >= 3)
    out.push({
      id: 'seen',
      says: `J’ai dit ${all.seen.length} noms à midi. Je commence à perdre la voix.`,
      effect: 'Il ne prêche pas : pas de Cri de guerre au premier round',
      good: true,
    });
  return out;
}

export function recallMidi(ctx: Ctx): void {
  const road = ctx.s.road;
  if (!road) return;
  for (const m of midiMemory(ctx.s)) {
    log(ctx, 'info', `Monseigneur se souvient : « ${m.says} » ${m.effect}.`);
    if (m.id === 'paid') road.extra = true;
    if (m.id === 'liked') road.doubt += 2;
    if (m.id === 'unseen') road.zeal = 3;
    if (m.id === 'chariots') road.arrived = [...road.arrived, 'char-3'];
  }
}
