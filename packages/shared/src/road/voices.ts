/** Rogue Road, lot 7 : choisit ce qui se dit à cette halte (data/voices.ts), sans jamais se répéter. */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { pilotOfTemplate } from '../data/roadPilots.ts';
import { SPEAKERS, VOICES } from '../data/voices.ts';
import type { Speaker, VoiceCue } from '../data/voices.ts';
import type { GameState } from '../state/types.ts';

export const voiceById = (id: string | undefined) => VOICES.find((v) => v.id === id);

/** Qui parle, en clair. */
export function speakerName(s: GameState, who: Speaker): string {
  if (who === 'heros') return s.survival?.hero?.name ?? 'Vous';
  if (who === 'pilote') return pilotOfTemplate(s.road?.pilot).name;
  return SPEAKERS[who];
}

/** Ce qui vient de se passer, du plus marquant au plus banal. */
function cuesOf(ctx: Ctx): VoiceCue[] {
  const s = ctx.s;
  const road = s.road;
  if (!road) return [];
  const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
  return [
    ...(beast && beast.hp < maxHpOf(ctx.world, beast) * 0.4 ? (['beast'] as const) : []),
    ...((s.survival?.works?.points ?? 9) + road.fuel <= 2 ? (['poor'] as const) : []),
  ];
}

/** Fait parler : l'un de ces sujets, sinon l'état du convoi, sinon rien de particulier. */
export function speak(ctx: Ctx, cues: readonly VoiceCue[]): void {
  const road = ctx.s.road;
  if (!road) return;
  delete road.voice;
  const said = new Set(road.said ?? []);
  for (const cue of [...cues, ...cuesOf(ctx), 'idle' as const]) {
    const all = VOICES.filter(
      (v) => v.cue === cue && !said.has(v.id) && (!v.degree || v.degree === road.degree),
    );
    // Ce qui appartient à ce degré passe d'abord : c'est l'histoire qui avance.
    const own = all.filter((v) => v.degree);
    const list = own.length > 0 ? own : all;
    const v = list[ctx.dice.die(Math.max(1, list.length)) - 1];
    if (!v) continue;
    road.voice = v.id;
    road.said = [...said, v.id];
    for (const [who, text] of v.lines) log(ctx, 'info', `${speakerName(ctx.s, who)} : « ${text} »`);
    return;
  }
}
