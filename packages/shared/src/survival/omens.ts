/**
 * Ismérie, la Menteuse exaucée (26/12/2026, survival/heroes2.ts) : ses prédictions, et les lois
 * qu'elles écrivent. Une par vague : juste, elle donne un bonus jusqu'à la fin de la run ; fausse,
 * son revers. Invention du jeu.
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { remakeHero } from '../combat/heroPowers.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { Creature, GameState, Intent, SurvivalState } from '../state/types.ts';
import { withRunDice } from './daily.ts';
import { hasKit, hasTrait, hasVariant } from './heroes.ts';
import { LAWS, lawById, lawValue } from './laws.ts';
import type { LawDef, LawId } from './laws.ts';

const tallyOf = (run: SurvivalState): NonNullable<SurvivalState['tally']> =>
  run.tally ?? { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

const guardsOf = (s: GameState): number =>
  s.creatures.filter((c) => c.npcAlly && !c.dead && c.side === 'party').length;

const roundOf = (s: GameState, run: SurvivalState): number =>
  Math.max(tallyOf(run).rounds, s.combat?.round ?? 0);

export interface OmenDef {
  id: string;
  /** Ses mots. */
  text: string;
  /** Le fait, sans ambiguïté. */
  fact: string;
  law: LawId;
  /** Vraie à la fin de la vague. */
  kept: (s: GameState, run: SurvivalState) => boolean;
  /** Ne peut plus se réaliser. */
  broken?: (s: GameState, run: SurvivalState) => boolean;
  /** Une fois vraie, elle le reste. */
  sealed?: boolean;
  fits?: (s: GameState) => boolean;
}

/** Une prédiction du type « il n'arrivera rien » : perdue dès que cela arrive. */
const never = (
  bad: (s: GameState, run: SurvivalState) => boolean,
): Pick<OmenDef, 'kept' | 'broken'> => ({ kept: (s, run) => !bad(s, run), broken: bad });

export const OMEN_ROUNDS_FAST = 5;
export const OMEN_ROUNDS_LONG = 8;
export const OMEN_WOUND = 20;
export const OMEN_HEART = 25;
export const OMEN_KILLS = 4;

export const OMENS: readonly OmenDef[] = [
  {
    id: 'coeur-intact',
    text: 'Le cœur ne sentira rien.',
    fact: 'Le cœur ne perd aucun PV.',
    law: 'coeur',
    ...never((_s, run) => tallyOf(run).heartLost > 0),
  },
  {
    id: 'coeur-saigne',
    text: 'Le cœur va saigner. Pas longtemps.',
    fact: `Le cœur perd au moins ${OMEN_HEART} PV, et tient.`,
    law: 'fleau',
    kept: (_s, run) => tallyOf(run).heartLost >= OMEN_HEART,
    sealed: true,
  },
  {
    id: 'tous-vivants',
    text: 'Ce soir, vous serez tous à table.',
    fact: 'Aucun garde ne meurt.',
    law: 'rang',
    ...never((_s, run) => tallyOf(run).guardsLost > 0),
    fits: (s) => guardsOf(s) >= 2,
  },
  {
    id: 'une-chaise-vide',
    text: 'Il restera une chaise vide. Ne me demandez pas laquelle.',
    fact: 'Au moins un garde meurt.',
    law: 'compagnie',
    kept: (_s, run) => tallyOf(run).guardsLost > 0,
    sealed: true,
    fits: (s) => guardsOf(s) >= 1,
  },
  {
    id: 'vite',
    text: 'La soupe sera encore chaude.',
    fact: `La vague est finie en ${OMEN_ROUNDS_FAST} rounds au plus.`,
    law: 'jambes',
    ...never((s, run) => roundOf(s, run) > OMEN_ROUNDS_FAST),
  },
  {
    id: 'longtemps',
    text: 'Asseyez-vous. Ce sera long.',
    fact: `On se bat encore au round ${OMEN_ROUNDS_LONG}.`,
    law: 'chair',
    kept: (s, run) => roundOf(s, run) >= OMEN_ROUNDS_LONG,
    sealed: true,
  },
  {
    id: 'intouchable',
    text: 'Personne ne me touchera.',
    fact: 'Ismérie ne perd aucun PV.',
    law: 'peau',
    ...never((_s, run) => (tallyOf(run).heroHurt ?? 0) > 0),
  },
  {
    id: 'blessee',
    text: 'Je vais avoir mal. Je l’ai lu.',
    fact: `Ismérie perd au moins ${OMEN_WOUND} PV.`,
    law: 'volonte',
    kept: (_s, run) => (tallyOf(run).heroHurt ?? 0) >= OMEN_WOUND,
    sealed: true,
  },
  {
    id: 'bourreau',
    text: 'J’en brûlerai quatre moi-même.',
    fact: `Ismérie abat elle-même ${OMEN_KILLS} ennemis.`,
    law: 'feu',
    kept: (_s, run) => tallyOf(run).mageKills >= OMEN_KILLS,
    sealed: true,
  },
  {
    id: 'mains-propres',
    text: 'Je n’aurai rien sur la conscience.',
    fact: 'Ismérie n’abat aucun ennemi.',
    law: 'bourse',
    ...never((_s, run) => tallyOf(run).mageKills > 0),
  },
  {
    id: 'pierre-debout',
    text: 'Pas une pierre ne tombera.',
    fact: 'Aucun ouvrage n’est détruit.',
    law: 'pieces',
    ...never((_s, run) => (tallyOf(run).broken ?? 0) > 0),
    fits: (s) => s.creatures.some((c) => c.structure && c.structure !== 'heart' && !c.dead),
  },
  {
    id: 'ruine',
    text: 'J’ai vu des planches. Beaucoup de petites planches.',
    fact: 'Au moins un ouvrage est détruit.',
    law: 'verbe',
    kept: (_s, run) => (tallyOf(run).broken ?? 0) > 0,
    sealed: true,
    fits: (s) => s.creatures.some((c) => c.structure && c.structure !== 'heart' && !c.dead),
  },
];

export const omenById = (id: string | null | undefined): OmenDef | undefined =>
  OMENS.find((o) => o.id === id);

/** Où en est la prédiction pendant la vague. */
export function omenStatus(s: GameState): 'open' | 'kept' | 'broken' | null {
  const run = s.survival;
  const o = omenById(run?.omen?.chosen);
  if (!run || !o || !hasKit(s, 'ismerie')) return null;
  if (o.broken?.(s, run)) return 'broken';
  return o.sealed && o.kept(s, run) ? 'kept' : 'open';
}

/** Dégâts que ses lois, et « Elle l'avait dit », ajoutent à ses sorts. */
export function omenDamage(s: GameState): number {
  if (!hasKit(s, 'ismerie')) return 0;
  const status = hasTrait(s, 'transe') && s.combat ? omenStatus(s) : null;
  return lawValue(s.survival?.hero, 'feu') + (status && status !== 'broken' ? 2 : 0);
}

/** Tirer les prédictions de la prochaine vague. */
export function offerOmen(ctx: Ctx, anew = false): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.hero || !hasKit(s, 'ismerie') || (run.omen && !anew)) return;
  const written = (id: LawId): number => (run.hero?.laws ?? []).filter((l) => l.id === id).length;
  const before = anew ? (run.omen?.offer ?? []) : [];
  let left = OMENS.filter(
    (o) =>
      (o.fits?.(s) ?? true) &&
      written(o.law) < (lawById(o.law)?.most ?? 0) &&
      !before.includes(o.id),
  );
  const offer: string[] = [];
  withRunDice(ctx, `prédiction ${run.wave}${anew ? ' bis' : ''}`, () => {
    while (offer.length < (hasTrait(s, 'vision') ? 4 : 3) && left.length > 0) {
      const o = left[ctx.dice.die(left.length) - 1];
      if (!o) break;
      left = left.filter((x) => x !== o);
      offer.push(o.id);
    }
  });
  run.omen = { offer, chosen: null, ...(anew ? { redrawn: true } : {}) };
}

/** Faut-il encore choisir une prédiction avant la vague ? */
export const omenDue = (s: GameState): boolean => {
  const o = s.survival?.omen;
  return hasKit(s, 'ismerie') && !!o && !o.chosen && !o.silent && o.offer.length > 0;
};

/** Relecture : les prédictions peuvent-elles encore changer ? */
export const omenRedraw = (s: GameState): boolean =>
  omenDue(s) && hasTrait(s, 'relecture') && !s.survival?.omen?.redrawn;

export function chooseOmen(ctx: Ctx, intent: Extract<Intent, { type: 'chooseOmen' }>): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.omen || s.combat || run.phase !== 'prep' || !hasKit(s, 'ismerie'))
    fail('not_allowed', 'Une prédiction se choisit avant la vague.');
  if (intent.redraw) {
    if (!omenRedraw(s)) fail('not_allowed', 'Elle a déjà relu.');
    offerOmen(ctx, true);
    return;
  }
  if (intent.silent) {
    if (!hasVariant(s, 'ismerie', 'b')) fail('not_allowed', 'Elle ne sait pas se taire.');
    run.omen = { ...run.omen, chosen: null, silent: true };
    log(ctx, 'info', 'Ismérie ne dit rien. Tout le monde l’a remarqué.');
    return;
  }
  const o = omenById(run.omen.offer[intent.index ?? -1]);
  if (!o) fail('invalid_target', 'Choisissez une de ses prédictions.');
  run.omen = { ...run.omen, chosen: o.id };
  delete run.omen.silent;
  log(ctx, 'turn', `Ismérie prédit : « ${o.text} » (${o.fact})`);
}

/** Le profil d'Ismérie suit ses lois ; les PV gagnés s'ajoutent, les PV perdus se perdent. */
function rewritten(ctx: Ctx): void {
  const hero = heroOf(ctx.s);
  if (!hero) return;
  const before = maxHpOf(ctx.world, hero);
  remakeHero(ctx);
  const max = maxHpOf(ctx.world, hero);
  hero.hp = Math.max(1, Math.min(max, hero.hp + Math.max(0, max - before)));
  hero.speedFeet = templateOf(ctx.world, hero).speedFeet;
}

function write(ctx: Ctx, law: LawDef, good: boolean): string {
  const run = ctx.s.survival;
  if (run?.hero) run.hero = { ...run.hero, laws: [...(run.hero.laws ?? []), { id: law.id, good }] };
  const twice = hasVariant(ctx.s, 'ismerie', 'a') ? ', deux fois' : '';
  return `${law.name} : ${good ? law.good : law.bad}${twice}.`;
}

/** Une loi au hasard, parmi celles qu'on peut encore écrire. */
function openLaw(ctx: Ctx): LawDef | undefined {
  const laws = ctx.s.survival?.hero?.laws ?? [];
  const free = LAWS.filter((l) => laws.filter((x) => x.id === l.id).length < l.most);
  return free[ctx.dice.die(Math.max(1, free.length)) - 1];
}

/** Un événement écrit une loi juste ; ce qu'elle donne, ou null. */
export function freeLaw(ctx: Ctx): string | null {
  const law = hasKit(ctx.s, 'ismerie') ? openLaw(ctx) : undefined;
  if (!law) return null;
  const line = write(ctx, law, true);
  rewritten(ctx);
  return line;
}

/** Fin de vague : la prédiction devient une loi, ou son revers. */
export function settleOmen(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.omen || !run.hero || !hasKit(s, 'ismerie')) return;
  const o = omenById(run.omen.chosen);
  delete run.omen;
  delete run.omenNote;
  delete run.omenRight;
  const law = o ? lawById(o.law) : undefined;
  if (!o || !law) return;
  const right = o.kept(s, run);
  const lines: string[] = [];
  if (right) {
    lines.push(write(ctx, law, true));
    if (hasTrait(s, 'double-sens')) {
      const other = openLaw(ctx);
      if (other) lines.push(write(ctx, other, true));
    }
    s.money += 1500;
    ctx.events.push({ type: 'moneyChanged', delta: 1500 });
    lines.push('Langue d’argent : +15 po.');
    run.omenRight = true;
  } else if (hasTrait(s, 'parjure') && !run.perjured) {
    run.perjured = true;
    lines.push('Parjure : personne ne s’en souvient. Cette fois.');
  } else {
    delete run.perjured;
    lines.push(write(ctx, law, false));
    if (hasVariant(s, 'ismerie', 'b')) {
      run.hero = { ...run.hero, lies: (run.hero.lies ?? 0) + 1 };
      lines.push('Et 6 PV de moins au maximum.');
    }
  }
  rewritten(ctx);
  run.omenNote = { text: o.text, right, lines };
  log(ctx, 'turn', `« ${o.text} » ${right ? 'C’était vrai.' : 'C’était faux.'} ${lines.join(' ')}`);
}

/** Amnistie : le dernier revers écrit s'efface. Faux : il n'y en a pas. */
export function pardon(ctx: Ctx): boolean {
  const run = ctx.s.survival;
  const laws = run?.hero?.laws ?? [];
  const i = laws.map((l) => l.good).lastIndexOf(false);
  if (!run?.hero || i < 0) return false;
  run.hero = { ...run.hero, laws: laws.filter((_, k) => k !== i) };
  rewritten(ctx);
  log(ctx, 'info', `Amnistie : ${lawById(laws[i]?.id ?? '')?.name ?? 'un revers'} s’efface.`);
  return true;
}

/** Après la vague : ce que les lois rapportent ou coûtent. */
export function lawIncome(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !hasKit(s, 'ismerie')) return;
  const gold = Math.max(-s.money, 100 * lawValue(run.hero, 'bourse'));
  if (gold !== 0) {
    s.money += gold;
    ctx.events.push({ type: 'moneyChanged', delta: gold });
    log(ctx, 'info', `Loi de l’aumône : ${gold > 0 ? '+' : '−'}${Math.abs(gold) / 100} po.`);
  }
  const pieces = lawValue(run.hero, 'pieces');
  if (pieces !== 0 && run.works) {
    run.works = { ...run.works, points: Math.max(0, run.works.points + pieces) };
    log(ctx, 'info', `Loi de la pierre : ${pieces > 0 ? '+' : '−'}${Math.abs(pieces)} pièce(s).`);
  }
}

/** Début de vague : le cœur, les gardes et les défenseurs selon les lois. */
export function lawsAtDawn(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !hasKit(s, 'ismerie')) return;
  const heart = lawValue(run.hero, 'coeur');
  const crew = lawValue(run.hero, 'compagnie');
  const ranks = lawValue(run.hero, 'rang');
  const rumour = run.omenRight && hasTrait(s, 'rumeur') ? 8 : 0;
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.dead) continue;
    if (c.structure) {
      if (c.id !== run.heartId) continue;
      if (heart > 0) c.tempHp = Math.max(c.tempHp, heart);
      else c.hp = Math.max(1, c.hp + heart);
      continue;
    }
    c.tempHp = Math.max(c.tempHp, crew, rumour);
    if (crew < 0) c.hp = Math.max(1, c.hp + crew);
    if (c.npcAlly && ranks !== 0)
      c.edge = {
        ...c.edge,
        label: c.edge?.label ?? 'loi des humbles',
        attack: (c.edge?.attack ?? 0) + ranks,
        damage: (c.edge?.damage ?? 0) + ranks,
      };
  }
}

/** Un ennemi arrive : la loi du fléau, et le silence dans la salle. */
export function lawsOnFoe(s: GameState, c: Creature): void {
  const run = s.survival;
  if (!run || !hasKit(s, 'ismerie')) return;
  const plague = lawValue(run.hero, 'fleau');
  if (plague > 0) c.hp = Math.max(1, c.hp - plague);
  else c.tempHp += -plague;
  if (run.omenRight && hasTrait(s, 'effroi')) c.frightened = Math.max(c.frightened, 1);
}
