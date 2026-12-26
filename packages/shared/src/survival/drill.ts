/**
 * Gardes spécialisés (demande de Rémi, 26/12/2026) : un garde ordinaire devient porte-bouclier,
 * hallebardier ou archer, contre de l'or, à partir de la vague 2. On en gagne aussi, déjà formés, par
 * les événements et les cartes de vague. La formation meurt avec le garde.
 *
 * Règles : l'allonge de la hallebarde (Player Core p. 278, 10 ft) ; la parade du porte-bouclier suit
 * la « Guard's Parry » du garde de palais (NPC Core p. 14 : +2 de circonstance à la CA d'un protégé à
 * portée), ouverte ici à tout allié voisin. Les chiffres et les prix sont des choix du jeu.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { Creature, GameState, GuardSpec, Intent, World } from '../state/types.ts';
import type { Reward } from './hero.ts';
import {
  GUARD_PRICE,
  GUARD_TEMPLATE,
  aliveGuards,
  goldReward,
  grantReward,
  haggle,
  maxGuards,
  pick,
  recruitGuard,
} from './shop.ts';

export interface GuardSpecDef {
  name: string;
  /** « un porte-bouclier ». */
  a: string;
  text: string;
  templateId: string;
}

export const GUARD_SPECS: Readonly<Record<GuardSpec, GuardSpecDef>> = {
  bouclier: {
    name: 'Porte-bouclier',
    a: 'un porte-bouclier',
    text: '35 PV, CA 18, sans arbalète. Une fois par round, il pare un coup destiné à un allié voisin (+2 CA). Sans ordre, il reste près de votre héros.',
    templateId: 'garde-bouclier',
  },
  hallebarde: {
    name: 'Hallebardier',
    a: 'un hallebardier',
    text: 'Hallebarde 1d10+4, à 10 ft : il frappe derrière une barricade ou un allié, et punit qui passe à portée. Sans arbalète.',
    templateId: 'garde-hallebarde',
  },
  archer: {
    name: 'Archer',
    a: 'un archer',
    text: 'Arc long 1d8, sans rechargement, à 100 ft. Faible au contact : −2 à 30 ft ou moins, et rien que ses poings.',
    templateId: 'garde-archer',
  },
};

export const GUARD_SPEC_IDS = Object.keys(GUARD_SPECS) as GuardSpec[];

/** Première vague repoussée après laquelle on peut former. */
export const DRILL_FROM = 2;
const DRILL_PRICE = 30;
const DRILL_STEP = 10;

export const isPlainGuard = (c: Creature): boolean =>
  !!c.npcAlly && !c.dead && c.templateId === GUARD_TEMPLATE;

export function specOf(c: Creature): GuardSpec | null {
  return GUARD_SPEC_IDS.find((id) => GUARD_SPECS[id].templateId === c.templateId) ?? null;
}

/** Prix de la prochaine formation (cuivre) : 30 po, puis 10 de plus à chaque fois. */
export function drillPrice(s: GameState): number {
  const base = DRILL_PRICE + DRILL_STEP * (s.survival?.drilled ?? 0);
  return Math.max(1, Math.round(base * haggle(s))) * 100;
}

/** Pourquoi on ne peut pas former ce garde maintenant, ou null. */
export function drillProblem(s: GameState, guardId: string): string | null {
  const run = s.survival;
  if (!run || s.combat || run.phase !== 'prep') return 'On forme les gardes entre les vagues.';
  if (run.wave < DRILL_FROM) return `Après la vague ${DRILL_FROM}.`;
  const c = s.creatures.find((x) => x.id === guardId);
  if (!c?.npcAlly || c.dead) return 'Ce n’est pas un garde.';
  if (!isPlainGuard(c)) return 'Déjà formé.';
  return s.money < drillPrice(s) ? 'Pas assez d’or.' : null;
}

/** Le garde change de métier : son nom, ses armes, et les PV en plus. */
function retrain(world: World, c: Creature, spec: GuardSpec): void {
  const t = world.templates[GUARD_SPECS[spec].templateId];
  if (!t) return;
  const before = maxHpOf(world, c);
  c.templateId = t.id;
  c.name = `${t.name} ${/(\d+)$/.exec(c.name)?.[1] ?? ''}`.trim();
  c.hp = Math.max(1, c.hp + maxHpOf(world, c) - before);
  delete c.unloaded;
}

export function drillGuard(ctx: Ctx, intent: Extract<Intent, { type: 'drillGuard' }>): void {
  const s = ctx.s;
  if (!GUARD_SPECS[intent.spec]) fail('not_allowed', 'Formation inconnue.');
  const why = drillProblem(s, intent.guardId);
  const c = s.creatures.find((x) => x.id === intent.guardId);
  if (why || !c || !s.survival) fail('not_allowed', why ?? 'Garde inconnu.');
  const price = drillPrice(s);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  s.survival.drilled = (s.survival.drilled ?? 0) + 1;
  const name = c.name;
  retrain(ctx.world, c, intent.spec);
  log(ctx, 'info', `${name} devient ${GUARD_SPECS[intent.spec].a} (${price / 100} po).`);
}

// --- Gagnés tout formés : cartes de vague et événements ---------------------------------------

export const specOfReward = (id: string): GuardSpec | null =>
  GUARD_SPEC_IDS.find((x) => id === `recrue-${x}`) ?? null;

/** Une recrue déjà formée trouve-t-elle sa place, ou un garde à former ? */
export function expertFits(s: GameState): boolean {
  return aliveGuards(s) < maxGuards(s) || s.creatures.some(isPlainGuard);
}

export function expertReward(s: GameState, spec: GuardSpec): Reward {
  const def = GUARD_SPECS[spec];
  const full = aliveGuards(s) >= maxGuards(s);
  return {
    kind: 'reinforcement',
    id: `recrue-${spec}`,
    qty: 1,
    label: full
      ? `Formation : ${def.name.toLowerCase()}`
      : `Une recrue : ${def.name.toLowerCase()}`,
    description: `${full ? 'Garnison pleine : un de vos gardes apprend le métier. ' : ''}${def.text}`,
    worth: GUARD_PRICE + DRILL_PRICE * 100,
  };
}

export function anyExpert(ctx: Ctx): GuardSpec {
  return pick(ctx, GUARD_SPEC_IDS) ?? 'archer';
}

/** Donne la recrue formée ; garnison pleine : un garde ordinaire se forme ; sinon, de l'or. */
export function giveExpert(ctx: Ctx, spec: GuardSpec): void {
  const s = ctx.s;
  const def = GUARD_SPECS[spec];
  const c =
    aliveGuards(s) < maxGuards(s) ? recruitGuard(ctx) : s.creatures.find((x) => isPlainGuard(x));
  if (!c) return grantReward(ctx, goldReward('reinforcement', 40), 'Garnison pleine');
  const name = c.name;
  retrain(ctx.world, c, spec);
  log(ctx, 'info', `${name} est ${def.a} : ${templateOf(ctx.world, c).summary}.`);
}
