/**
 * Se souvenir (Recall Knowledge, Player Core p. 231) : 1 action de concentration, un jet de savoir
 * contre un DD qui dépend du niveau de la créature (GM Core p. 52). Le jeu pose toujours la même
 * question : « à quoi résiste-t-elle, que craint-elle ? » Sans réponse, l'aperçu des dégâts et la
 * fiche ne disent rien des résistances, faiblesses et immunités.
 *
 * Hypothèses du jeu : ce qu'un héros apprend, tout le groupe le sait, pour toute la partie et pour
 * toutes les créatures de cette sorte. Après un échec, ce héros ne retente pas (savoir épuisé, GM
 * Core p. 54), un autre le peut. Un boss compte comme peu courant (DD +2).
 *
 * Le jet est secret dans la règle, et un échec critique donne une fausse réponse. Le jeu ne le fait
 * qu'en mode Challenger : dé caché, et faiblesse inventée qui a l'air vraie jusqu'à ce qu'on
 * l'essaie. Ailleurs, le jet est montré et un échec critique ne dit rien.
 */
import { rawSkill } from '../data/wornOut.ts';
import { d20For } from './heroPowers2.ts';
import { bossById } from '../data/bosses.ts';
import { DAMAGE_TYPE_LABELS } from '../data/spells.ts';
import type { CreatureTemplate, Skills } from '../data/templates.ts';
import { canAct } from '../rules/geometry.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { detectionOf } from '../vision/detection.ts';
import type { Ctx, ModifierPart } from './core.ts';
import {
  consumeGuidance,
  fail,
  getCreature,
  log,
  loreKey,
  rollCheck,
  skillCheckParts,
  templateOf,
} from './core.ts';
import type { Degree } from '../rules/checks.ts';
import { degreeOf } from '../rules/checks.ts';
import { isChallenger } from '../survival/relics.ts';

export type LoreSkill = 'arcana' | 'crafting' | 'nature' | 'occultism' | 'religion' | 'society';

export const LORE_LABELS: Readonly<Record<LoreSkill, string>> = {
  arcana: 'Arcanes',
  crafting: 'Artisanat',
  nature: 'Nature',
  occultism: 'Occultisme',
  religion: 'Religion',
  society: 'Société',
};

/** Compétences qui renseignent sur une créature, selon sa nature (GM Core, identification). */
const SKILLS_BY_TRAIT: Readonly<Record<string, readonly LoreSkill[]>> = {
  undead: ['religion'],
  construct: ['arcana', 'crafting'],
  elemental: ['arcana', 'nature'],
  beast: ['arcana', 'nature'],
  animal: ['nature'],
  humanoid: ['society'],
  object: ['crafting'],
};

/** DD selon le niveau 0 à 10 (GM Core p. 52) ; 13 au niveau −1 (fiches des Archives of Nethys). */
const LEVEL_DC = [14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27];

/** Le groupe connaît-il les défenses de cette créature ? (toujours, pour un allié) */
export function defensesKnown(s: GameState, c: Creature): boolean {
  return c.side === 'party' || !!s.lore?.known.includes(loreKey(c));
}

const IMMUNITY_LABELS: Readonly<Record<string, string>> = {
  ...DAMAGE_TYPE_LABELS,
  death: 'mort',
  disease: 'maladie',
  healing: 'guérison',
  nonlethal: 'attaques non létales',
  paralyzed: 'paralysie',
  sleep: 'sommeil',
  unconscious: 'inconscience',
};

const byValue = (r: Readonly<Record<string, number>>): string => {
  const groups = new Map<number, string[]>();
  for (const [type, n] of Object.entries(r))
    groups.set(n, [...(groups.get(n) ?? []), DAMAGE_TYPE_LABELS[type] ?? type]);
  return [...groups]
    .sort((a, b) => b[0] - a[0])
    .map(([n, types]) => `${n} (${types.join(', ')})`)
    .join(' ; ');
};

/** Défenses particulières d'un profil, une ligne par sorte ; vide s'il n'en a pas. */
export function defenseLines(t: CreatureTemplate): string[] {
  const res = Object.keys(t.resistances ?? {}).length > 0;
  const weak = Object.keys(t.weaknesses ?? {}).length > 0;
  return [
    weak ? `Faiblesses : ${byValue(t.weaknesses ?? {})}` : '',
    res ? `Résistances : ${byValue(t.resistances ?? {})}` : '',
    t.hardness ? `Solidité ${t.hardness}, retranchée de chaque coup` : '',
    t.immunities?.length
      ? `Immunités : ${t.immunities.map((i) => IMMUNITY_LABELS[i] ?? i).join(', ')}`
      : '',
  ].filter(Boolean);
}

/** Ce que le groupe croit savoir de cette créature (parfois faux, en Challenger). */
export function believedLines(s: GameState, world: World, c: Creature): string[] {
  const wrong = s.lore?.wrong?.[loreKey(c)];
  return wrong
    ? [`Faiblesses : ${byValue({ [wrong.type]: wrong.value })}`]
    : defenseLines(templateOf(world, c));
}

/** Types plausibles pour une fausse faiblesse. */
const FALSE_WEAKNESSES = ['fire', 'cold', 'electricity', 'acid', 'force'];

/** Savoirs qui renseignent sur ce profil (Société à défaut). */
export function loreSkillsOf(t: CreatureTemplate): LoreSkill[] {
  const out = [...new Set((t.traits ?? []).flatMap((trait) => SKILLS_BY_TRAIT[trait] ?? []))];
  return out.length > 0 ? out : ['society'];
}

/** DD pour se souvenir de cette créature. */
export function recallDc(world: World, c: Creature): number {
  const level = Math.min(templateOf(world, c).level, LEVEL_DC.length - 1);
  return (level < 0 ? 13 : (LEVEL_DC[level] ?? 27)) + (bossById(c.templateId) ? 2 : 0);
}

export interface RecallEvaluation {
  possible: boolean;
  reason?: string;
  skill: LoreSkill;
  parts: ModifierPart[];
  dc: number;
}

/** Meilleur savoir du héros sur cette créature, et le DD. */
export function evaluateRecall(
  s: GameState,
  world: World,
  c: Creature,
  target: Creature,
): RecallEvaluation {
  const t = templateOf(world, c);
  // Non entraîné : l'attribut seul, sans le niveau.
  const valueOf = (k: LoreSkill): number =>
    t.skills?.[k as keyof Skills] ??
    (k === 'nature' || k === 'religion' ? rawSkill(t, 'wis') : rawSkill(t, 'int'));
  const skill = loreSkillsOf(templateOf(world, target)).reduce((a, b) =>
    valueOf(b) > valueOf(a) ? b : a,
  );
  const dc = recallDc(world, target);
  const parts = skillCheckParts(s, c, { label: LORE_LABELS[skill], value: valueOf(skill) });
  const no = (reason: string): RecallEvaluation => ({ possible: false, reason, skill, parts, dc });
  if (target.dead) return no(`${target.name} est mort.`);
  if (target.side === c.side) return no('On connaît déjà ses alliés.');
  if (defensesKnown(s, target)) return no(`Vous savez déjà à quoi résiste ${target.name}.`);
  if (s.lore?.failed[c.id]?.includes(loreKey(target)))
    return no(`${c.name} n’en sait pas plus. Un autre héros peut essayer.`);
  if (c.raging) return no('Pas d’action de concentration pendant la rage.');
  const aware = detectionOf(s, world, c, target);
  if (aware !== 'observed' && aware !== 'concealed') return no(`${c.name} ne la voit pas.`);
  return { possible: true, skill, parts, dc };
}

/** Se souvenir (1 action, concentration). */
export function recallKnowledge(ctx: Ctx, intent: Extract<Intent, { type: 'recall' }>): void {
  const s = ctx.s;
  const combat = s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  const target = getCreature(s, intent.targetId);
  const ev = evaluateRecall(s, ctx.world, c, target);
  if (!ev.possible) fail('not_allowed', ev.reason ?? 'Impossible.');
  combat.actionsLeft -= 1;
  const secret = isChallenger(s);
  let degree: Degree;
  if (secret) {
    consumeGuidance(ctx, c, ev.parts);
    const natural = d20For(ctx, c, 'act');
    const total = natural + ev.parts.reduce((a, p) => a + p.value, 0);
    degree = degreeOf(total, ev.dc, natural);
    log(ctx, 'roll', `${c.name} — Se souvenir : ${target.name} : jet secret contre DD ${ev.dc}.`);
  } else degree = rollCheck(ctx, c, ev.parts, ev.dc, { label: `Se souvenir : ${target.name}` });
  const lore = s.lore ?? { known: [], failed: {} };
  if (degree === 'critFailure' && secret) {
    const t = templateOf(ctx.world, target);
    const pool = FALSE_WEAKNESSES.filter((k) => !t.weaknesses?.[k]);
    const type = pool[ctx.dice.die(pool.length) - 1] ?? 'fire';
    s.lore = {
      known: [...lore.known, loreKey(target)],
      failed: { ...lore.failed, [c.id]: [...(lore.failed[c.id] ?? []), loreKey(target)] },
      wrong: { ...lore.wrong, [loreKey(target)]: { type, value: t.level >= 4 ? 5 : 3 } },
    };
    tellLore(ctx, c, target);
    return;
  }
  if (degree === 'failure' || degree === 'critFailure') {
    s.lore = {
      ...lore,
      failed: { ...lore.failed, [c.id]: [...(lore.failed[c.id] ?? []), loreKey(target)] },
    };
    ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: 'Aucun souvenir' });
    log(ctx, 'info', `${c.name} ne se souvient de rien d’utile sur ${target.name}.`);
    return;
  }
  const learn = [target];
  // Réussite critique : une question de plus, sur une autre créature en vue de la même science.
  if (degree === 'critSuccess') {
    const other = s.creatures.find((x) => {
      if (x.side !== 'enemy' || x.mapId !== c.mapId || loreKey(x) === loreKey(target)) return false;
      const e = evaluateRecall(s, ctx.world, c, x);
      return e.possible && e.skill === ev.skill;
    });
    if (other) learn.push(other);
  }
  s.lore = { ...lore, known: [...lore.known, ...learn.map(loreKey)] };
  for (const x of learn) tellLore(ctx, c, x);
}

/** Dit ce dont le héros se souvient, vrai ou faux : rien ne distingue les deux. */
function tellLore(ctx: Ctx, c: Creature, x: Creature): void {
  const lines = believedLines(ctx.s, ctx.world, x);
  ctx.events.push({ type: 'conditionChanged', creatureId: x.id, text: 'Défenses connues' });
  log(
    ctx,
    'info',
    `${c.name} se souvient (${x.name}) : ${lines.length > 0 ? lines.join('. ') : 'aucune résistance, faiblesse ni immunité'}.`,
  );
}
