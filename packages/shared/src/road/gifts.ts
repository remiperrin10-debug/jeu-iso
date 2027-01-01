/**
 * Rogue Riders : ce que laissent les histoires des Riders (data/rider*.ts), au début de chaque combat.
 * La liste est dans data/riderGifts.ts.
 */
import type { Ctx } from '../combat/core.ts';
import { log } from '../combat/core.ts';
import { addEffect } from '../combat/effects.ts';
import { RIDER_GIFTS } from '../data/riderGifts.ts';
import type { Gift } from '../data/riderGifts.ts';
import type { Creature, GameState } from '../state/types.ts';
import { foesOnRoad } from './pursuit.ts';
import { fearless } from '../survival/relics.ts';

const held = (s: GameState): [string, Gift][] =>
  Object.entries(RIDER_GIFTS).filter(
    ([flag, g]) =>
      !!s.road?.flags?.includes(flag) &&
      // Le cadeau d'un Rider qui n'est plus là ne sert plus.
      s.creatures.some((c) => c.companion === g.rider && !c.dead),
  );

/** Aux vôtres, avant l'abordage. */
export function giveGifts(ctx: Ctx): void {
  const s = ctx.s;
  const hero = s.survival?.heroId;
  for (const [flag, g] of held(s))
    for (const c of s.creatures) {
      if (c.side !== 'party' || c.dead || c.structure || g.who === 'foes') continue;
      const rider = c.companion === g.rider;
      const captain = c.id === hero;
      const ok =
        g.who === 'team'
          ? captain || !!c.companion
          : (rider && g.who !== 'captain') || (captain && g.who !== 'rider');
      if (!ok) continue;
      // Ysolde : le lit et le cœur s'ajoutent un peu.
      const more =
        flag === 'ysolde-coeur' && rider && s.road?.flags?.includes('ysolde-lit') ? 8 : 0;
      if (g.temp) c.tempHp = Math.max(c.tempHp, g.temp + more);
      if (g.spur)
        addEffect(ctx, c, {
          kind: 'charge',
          value: 1,
          label: g.spur,
          sourceId: c.id,
          endsRound: 3,
        });
    }
}

/** À ceux d'en face, quand ils sont là. */
export function strikeGifts(ctx: Ctx): void {
  const s = ctx.s;
  const flags = held(s).map(([flag]) => flag);
  const foes = (): Creature[] =>
    foesOnRoad(s)
      .filter((c) => !c.dead && c.hp > 0)
      .sort((a, b) => b.hp - a.hp);
  if (flags.includes('maelys-grace')) {
    const o = foes()[0];
    if (o) {
      o.hp = Math.max(1, o.hp - 10);
      ctx.events.push({ type: 'conditionChanged', creatureId: o.id, text: '−10 PV' });
      log(
        ctx,
        'damage',
        `Une flèche, venue de très loin : ${o.name} perd 10 PV. Le Manqué tient parole.`,
      );
    }
  }
  if (flags.includes('valere-legende')) {
    const all = foes()
      .filter((o) => !fearless(s, o))
      .slice(0, 2);
    for (const o of all) o.frightened = Math.max(o.frightened, 1);
    if (all.length)
      log(
        ctx,
        'info',
        `L’Invaincu est mort, et il est là : ${all.map((o) => o.name).join(', ')} effrayés 1.`,
      );
  }
  if (flags.includes('zelie-amie')) {
    const all = foes().slice(-2);
    for (const o of all)
      addEffect(ctx, o, {
        kind: 'dazzled',
        value: 1,
        label: 'Ébloui',
        sourceId: o.id,
        endsRound: 2,
      });
    if (all.length)
      log(
        ctx,
        'info',
        `La bombe de Zélie : beaucoup de bruit, beaucoup de fumée. ${all.map((o) => o.name).join(', ')} éblouis.`,
      );
  }
}
