/**
 * Survie, étape E : le défi du jour. Une carte, des réglages et un pacte tirés de la date (heure de
 * Paris), les mêmes pour tous. Les tirages qui font la run (menaces, engins, boss, événements,
 * récompenses, composition des vagues et côtés d'arrivée) viennent aussi de la date, pas des dés de
 * la partie : deux joueurs rencontrent donc les mêmes choix. Les jets de combat restent propres à
 * chaque partie. Essais illimités ; le meilleur compte au classement du jour.
 */
import type { Ctx } from '../combat/core.ts';
import { SURVIVAL_MAPS, SURVIVAL_MAP_IDS } from '../maps/survivalMaps.ts';
import type { SurvivalMapId } from '../maps/survivalMaps.ts';
import { createRoller } from '../rules/dice.ts';
import type { SurvivalSettings } from '../state/types.ts';
import { PACTS } from './threats.ts';

export interface DailyChallenge {
  /** « 2026-12-22 ». */
  date: string;
  mapId: SurvivalMapId;
  settings: SurvivalSettings;
  pactId: string;
}

/** Date du jour à Paris. */
export function dailyDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isDailyDate(x: unknown): x is string {
  return typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
}

/** Graine d'un texte (FNV-1a). */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function dailyChallenge(date: string): DailyChallenge {
  const dice = createRoller(hash(`defi ${date}`));
  const from = <T>(list: readonly T[]): T => list[dice.die(list.length) - 1] as T;
  const mapId = from(SURVIVAL_MAP_IDS);
  const outdoor = SURVIVAL_MAPS[mapId].outdoor;
  const settings: SurvivalSettings = {
    light: outdoor && dice.die(2) === 1 ? 'day' : 'night',
    fog: outdoor && dice.die(4) === 1,
    ruined: dice.die(4) === 1,
    // Depuis le 26/12/2026 : les règles du mode Challenger, au premier palier.
    challenger: true,
    tier: 1,
  };
  const pactId = from(
    PACTS.filter(
      (p) =>
        !(p.id === 'nuit' && settings.light === 'day') &&
        !(p.id === 'brume' && (!outdoor || settings.fog)),
    ),
  ).id;
  return { date, mapId, settings, pactId };
}

/** Exécute `fn` avec les dés du défi (tirages de la run), ou ceux de la partie hors défi. */
export function withRunDice<T>(ctx: Ctx, key: string, fn: () => T): T {
  const date = ctx.s.survival?.daily;
  if (!date) return fn();
  const own = ctx.dice;
  ctx.dice = createRoller(hash(`${date} ${key}`));
  try {
    return fn();
  } finally {
    ctx.dice = own;
  }
}
