/**
 * Récompenses de vague (26/12/2026) : trois cartes tirées parmi sept familles (sort hors liste, don,
 * amélioration d'ouvrage, contrat, relique mineure, recrues, objet) et trois raretés, avec une
 * relance payante. Inventions du jeu, sauf les sorts, les dons et les objets (Player Core).
 *
 * Ici : les données et le tirage. Ce que donne une carte est appliqué par shop.ts (giveOne) ; les
 * améliorations et les reliques mineures sont lues là où elles agissent (`hasUpgrade`, `hasMinor`).
 */
import { expertFits } from './drill.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log } from '../combat/core.ts';
import { spellById } from '../data/spells.ts';
import type { GameState, SurvivalState } from '../state/types.ts';
import { formatMoney } from '../data/equipment.ts';
import { withRunDice } from './daily.ts';
import { FEATS, SCHOOLS, maxSpellRank } from './hero.ts';
import type { Reward } from './hero.ts';
import { heroCasts, heroIsMage, kitOf, traitsLeft } from './heroes.ts';
import { hasMinor, hasUpgrade, isChallenger } from './relics.ts';
import {
  aliveGuards,
  grantReward,
  goldReward,
  maxGuards,
  objectReward,
  pick,
  recruitReward,
  relicReward,
  rewardWorth,
} from './shop.ts';

export type Rarity = 1 | 2 | 3;
export type CardFamily =
  'heros' | 'sort' | 'don' | 'ouvrage' | 'contrat' | 'mineure' | 'recrues' | 'objet';

export const RARITY_NAMES: Readonly<Record<Rarity, string>> = {
  1: 'Commune',
  2: 'Rare',
  3: 'Épique',
};

export const FAMILY_NAMES: Readonly<Record<CardFamily, string>> = {
  heros: 'Carte de héros',
  sort: 'Sort hors liste',
  don: 'Don',
  ouvrage: 'Amélioration d’ouvrage',
  contrat: 'Contrat',
  mineure: 'Relique mineure',
  recrues: 'Recrues',
  objet: 'Objet',
};

interface Perk {
  id: string;
  name: string;
  effect: string;
  rarity: Rarity;
}

/** Améliorations d'ouvrages, jusqu'à la fin de la run. */
export const UPGRADES: readonly Perk[] = [
  {
    id: 'barbeles',
    name: 'Pointes barbelées',
    effect: 'Les chausse-trappes font 3d4 au lieu de 1d4.',
    rarity: 1,
  },
  {
    id: 'fosses',
    name: 'Fosses profondes',
    effect: 'Les fosses à pieux font 2d6 de plus.',
    rarity: 1,
  },
  {
    id: 'poudre',
    name: 'Poudre noire',
    effect: 'Les barils incendiaires font 3d6 de plus.',
    rarity: 1,
  },
  {
    id: 'etoffe',
    name: 'Grand étendard',
    effect: 'L’étendard aide à 30 ft au lieu de 15.',
    rarity: 1,
  },
  {
    id: 'madriers',
    name: 'Madriers de chêne',
    effect: 'Portes, palissades et barricades : +3 de Solidité.',
    rarity: 2,
  },
  {
    id: 'carreaux',
    name: 'Carreaux lourds',
    effect: 'La baliste fait 1d8 de plus.',
    rarity: 2,
  },
  {
    id: 'cottes',
    name: 'Cottes de mailles',
    effect: 'Vos gardes, présents et à venir, ont 10 PV de plus.',
    rarity: 2,
  },
  {
    id: 'double-fond',
    name: 'Chaudrons à double fond',
    effect: 'Un chaudron se verse deux fois par vague.',
    rarity: 2,
  },
  {
    id: 'cliquet',
    name: 'Treuil à cliquet',
    effect: 'La baliste se recharge toute seule après chaque tir.',
    rarity: 3,
  },
];

/** Ouvrages uniques, vendus une fois chacun comme pièce de maître (survival/second.ts). */
export const MASTERWORKS: readonly Perk[] = [
  {
    id: 'dome',
    name: 'Dôme de garde',
    effect: 'Le cœur commence chaque vague avec 40 PV temporaires.',
    rarity: 3,
  },
  {
    id: 'arbaletes',
    name: 'Batterie d’arbalètes',
    effect: 'Une baliste de plus, et chacune fait 1d8 de plus.',
    rarity: 3,
  },
  {
    id: 'caserne',
    name: 'Caserne de pierre',
    effect: 'Trois gardes de plus au maximum, et une recrue après chaque vague.',
    rarity: 3,
  },
  {
    id: 'forge',
    name: 'Haut fourneau',
    effect: '5 pièces de construction de plus par vague.',
    rarity: 3,
  },
  {
    id: 'autel',
    name: 'Autel des veilleurs',
    effect: 'Vos héros commencent chaque vague avec 12 PV temporaires.',
    rarity: 3,
  },
];

/** Reliques mineures : petites, sans limite de nombre. */
export const MINORS: readonly Perk[] = [
  {
    id: 'fiole',
    name: 'Fiole tiède',
    effect: 'Vos potions de soins rendent 5 PV de plus.',
    rarity: 1,
  },
  {
    id: 'plume',
    name: 'Plume d’alouette',
    effect: 'Votre héros a +2 à l’initiative.',
    rarity: 1,
  },
  {
    id: 'bouton',
    name: 'Bouton de cuivre',
    effect: 'Vos héros commencent chaque vague avec 4 PV temporaires.',
    rarity: 1,
  },
  {
    id: 'corde',
    name: 'Corde du guet',
    effect: 'Vos gardes commencent chaque vague avec 6 PV temporaires.',
    rarity: 1,
  },
  { id: 'gousset', name: 'Gousset cousu', effect: '10 po de plus par vague.', rarity: 1 },
  {
    id: 'equerre',
    name: 'Équerre d’ivoire',
    effect: '1 pièce de construction de plus par vague.',
    rarity: 1,
  },
  {
    id: 'ardoise',
    name: 'Ardoise du marchand',
    effect: 'Les relances (cartes et étal) coûtent moitié moins.',
    rarity: 1,
  },
  {
    id: 'sifflet',
    name: 'Sifflet de sergent',
    effect: 'Vos gardes ont +1 à l’attaque.',
    rarity: 2,
  },
  {
    id: 'semelles',
    name: 'Semelles de feutre',
    effect: 'Vos héros ont 5 ft de Vitesse de plus.',
    rarity: 2,
  },
  {
    id: 'dent',
    name: 'Dent d’étincelle',
    effect: 'Les tours de magie de votre héros font 2 dégâts de plus par cible.',
    rarity: 2,
  },
];

export interface ContractDef extends Perk {
  /** Déjà perdu, pendant la vague ? */
  broken: (s: GameState, run: SurvivalState) => boolean;
  /** Tenu, à la fin de la vague ? */
  kept: (s: GameState, run: SurvivalState) => boolean;
  /** Proposable maintenant ? */
  fits?: (s: GameState) => boolean;
}

const tally = (run: SurvivalState): NonNullable<SurvivalState['tally']> =>
  run.tally ?? { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };

/** Contrats : une promesse à tenir pendant la prochaine vague. Rien à perdre, sauf la carte. */
export const CONTRACTS: readonly ContractDef[] = [
  {
    id: 'coeur',
    name: 'Contrat du gardien',
    effect: 'Prochaine vague : le cœur ne perd aucun PV.',
    rarity: 1,
    broken: (_s, run) => tally(run).heartLost > 0,
    kept: (_s, run) => tally(run).heartLost === 0,
  },
  {
    id: 'garnison',
    name: 'Contrat du sergent',
    effect: 'Prochaine vague : aucun garde ne meurt.',
    rarity: 1,
    broken: (_s, run) => tally(run).guardsLost > 0,
    kept: (_s, run) => tally(run).guardsLost === 0,
    fits: (s) => aliveGuards(s) >= 2,
  },
  {
    id: 'eclair',
    name: 'Contrat de l’éclair',
    effect: 'Prochaine vague : finie en 4 rounds au plus.',
    rarity: 2,
    broken: (s, run) => Math.max(tally(run).rounds, s.combat?.round ?? 0) > 4,
    kept: (_s, run) => tally(run).rounds <= 4,
  },
  {
    id: 'mage',
    name: 'Contrat de l’archimage',
    effect: 'Prochaine vague : votre héros abat lui-même 4 ennemis.',
    rarity: 2,
    broken: () => false,
    kept: (_s, run) => tally(run).mageKills >= 4,
  },
  {
    id: 'horde',
    name: 'Contrat du boucher',
    effect: 'Prochaine vague : un quart d’ennemis en plus, à repousser.',
    rarity: 3,
    broken: () => false,
    kept: () => true,
  },
];

export const upgradeById = (id: string): Perk | undefined =>
  UPGRADES.find((x) => x.id === id) ?? MASTERWORKS.find((x) => x.id === id);
export const minorById = (id: string): Perk | undefined => MINORS.find((x) => x.id === id);
export const contractById = (id: string): ContractDef | undefined =>
  CONTRACTS.find((x) => x.id === id);

/** Sorts que le magicien n'apprend pas à l'école : d'autres traditions, d'autres écoles. */
const FOREIGN_SPELLS: readonly { id: string; rarity: Rarity; heals?: boolean }[] = [
  { id: 'divineLance', rarity: 1 },
  { id: 'vitalityLash', rarity: 1 },
  { id: 'guidance', rarity: 1 },
  { id: 'bless', rarity: 2 },
  { id: 'sanctuary', rarity: 2 },
  { id: 'heal', rarity: 2, heals: true },
  { id: 'soothe', rarity: 2, heals: true },
  { id: 'forceBolt', rarity: 2 },
  { id: 'scrambleBody', rarity: 2 },
  { id: 'fortifySummoning', rarity: 2 },
  { id: 'heroism', rarity: 3 },
];

/** Rareté d'une carte : les grosses se montrent plus souvent en fin de run et après un boss. */
function rollRarity(ctx: Ctx, wave: number): Rarity {
  const luck = ctx.dice.die(100) + (wave % 5 === 0 ? 20 : 0) + (wave >= 7 ? 10 : 0);
  return luck > 95 ? 3 : luck > 62 ? 2 : 1;
}

/** Parmi celles de cette rareté, sinon de la rareté juste en dessous, puis au-dessus. */
function ofRarity<T extends { rarity: Rarity }>(
  ctx: Ctx,
  list: readonly T[],
  rarity: Rarity,
): T | undefined {
  for (const r of [rarity, rarity - 1, rarity - 2, rarity + 1, rarity + 2]) {
    const got = pick(
      ctx,
      list.filter((x) => x.rarity === r),
    );
    if (got) return got;
  }
  return undefined;
}

/** Une carte sans prix en boutique : un peu d'or quand elle est commune, pour qu'elle pèse. */
function perkCard(
  family: CardFamily,
  id: string,
  label: string,
  description: string,
  rarity: Rarity,
  wave: number,
): Reward {
  const gold = rarity === 1 ? 1000 + 200 * wave : 0;
  return {
    kind: 'permanent',
    family,
    rarity,
    id: `${family}-${id}`,
    qty: 1,
    label: gold ? `${label} et ${formatMoney(gold)}` : label,
    description,
    ...(gold ? { gold } : {}),
  };
}

const CARD_WORTH: Readonly<Record<Rarity, number>> = { 1: 1, 2: 1.5, 3: 2.2 };

function drawCard(ctx: Ctx, family: CardFamily, rarity: Rarity, wave: number): Reward | null {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return null;
  const hero = run.hero;
  const level = run.pendingLevel ?? run.level ?? 3;
  const target = Math.round((rewardWorth(wave, false) * CARD_WORTH[rarity]) / 500) * 500;
  switch (family) {
    case 'heros': {
      const x = ofRarity(ctx, traitsLeft(s), rarity);
      return x ? perkCard('heros', x.id, x.name, x.effect, x.rarity, wave) : null;
    }
    case 'sort': {
      if (!hero || !heroIsMage(s)) return null;
      const known = hero.extraSpells ?? [];
      const x = ofRarity(
        ctx,
        FOREIGN_SPELLS.filter(
          (f) =>
            !known.includes(f.id) &&
            !hero.forgotten?.includes(f.id) &&
            !(f.heals && isChallenger(s)) &&
            SCHOOLS[hero.school].focusSpell !== f.id &&
            spellById(f.id).rank <= maxSpellRank(level),
        ),
        rarity,
      );
      if (!x) return null;
      const spell = spellById(x.id);
      const how =
        spell.rank === 0
          ? 'Un tour de magie de plus, toujours prêt.'
          : ['forceBolt', 'scrambleBody', 'fortifySummoning'].includes(x.id)
            ? 'Sort de focalisation d’une autre école.'
            : `Entre dans votre livre (rang ${spell.rank}) : à préparer entre deux vagues.`;
      return perkCard('sort', x.id, spell.name, `${how} ${spell.summary}`, x.rarity, wave);
    }
    case 'don': {
      if (!hero || !heroIsMage(s)) return null;
      const extra = hero.extraFeats ?? [];
      const have = [...hero.classFeats, ...hero.ancestryFeats, ...hero.generalFeats, ...extra];
      const top = level + (rarity === 3 ? 2 : 0);
      const f = pick(
        ctx,
        Object.values(FEATS).filter(
          (x) =>
            x.kind !== 'ancestry' &&
            x.level <= top &&
            (rarity < 3 || x.level > level) &&
            (rarity !== 1 || x.level <= 2) &&
            !have.includes(x.id) &&
            !(x.requires && !have.includes(x.requires)) &&
            // Ceux-là demandent un choix de plus, ou ne servent plus.
            !['cantrip-expansion', 'natural-ambition', 'general-training'].includes(x.id) &&
            !(x.id === 'canny-acumen-reflex' && level >= 5) &&
            !(x.id === 'canny-acumen-fortitude' && level >= 9),
        ),
      );
      if (!f) return null;
      const r: Rarity = f.level > level ? 3 : f.level > 2 ? 2 : 1;
      return perkCard(
        'don',
        f.id,
        f.name,
        `Don de plus (niveau ${f.level}). ${f.summary}`,
        r,
        wave,
      );
    }
    case 'ouvrage': {
      if (!run.works) return null;
      const x = ofRarity(
        ctx,
        UPGRADES.filter((u) => !hasUpgrade(s, u.id)),
        rarity,
      );
      return x ? perkCard('ouvrage', x.id, x.name, x.effect, x.rarity, wave) : null;
    }
    case 'mineure': {
      const x = ofRarity(
        ctx,
        MINORS.filter((m) => !hasMinor(s, m.id) && (m.id !== 'dent' || heroCasts(s))),
        rarity,
      );
      return x ? perkCard('mineure', x.id, x.name, x.effect, x.rarity, wave) : null;
    }
    case 'contrat': {
      if (run.contract) return null;
      const x = ofRarity(
        ctx,
        CONTRACTS.filter((c) => c.fits?.(s) ?? true),
        rarity,
      );
      if (!x) return null;
      const prize = contractPrize(ctx, x, wave);
      return {
        kind: 'permanent',
        family: 'contrat',
        rarity: x.rarity,
        id: `contrat-${x.id}`,
        qty: 1,
        label: x.name,
        description: `${x.effect} Tenu : ${prize.label}.`,
        prize,
      };
    }
    case 'recrues': {
      const r = recruitReward(ctx, wave, target);
      return r ? { ...r, family, rarity } : null;
    }
    case 'objet':
      return { ...objectReward(ctx, wave, target), family, rarity };
  }
}

/** Ce que paie un contrat tenu : plus qu'une carte de même rareté, puisqu'il faut le tenir. */
function contractPrize(ctx: Ctx, c: ContractDef, wave: number): Reward {
  const worth = rewardWorth(wave, false) / 100;
  const relic = c.rarity === 3 ? relicReward(ctx) : null;
  return (
    relic ?? goldReward('consumable', Math.round((worth * [0, 1.8, 2.6, 3.5][c.rarity]!) / 5) * 5)
  );
}

const FAMILIES: readonly { family: CardFamily; weight: number }[] = [
  { family: 'heros', weight: 5 },
  { family: 'sort', weight: 3 },
  { family: 'don', weight: 3 },
  { family: 'ouvrage', weight: 3 },
  { family: 'contrat', weight: 3 },
  { family: 'mineure', weight: 3 },
  { family: 'recrues', weight: 4 },
  { family: 'objet', weight: 4 },
];

/** Trois cartes de trois familles différentes. */
export function drawCards(ctx: Ctx, wave: number, forced?: Reward): Reward[] {
  const s = ctx.s;
  const full = aliveGuards(s) >= maxGuards(s) && !expertFits(s);
  let left = FAMILIES.map((f) => ({
    ...f,
    // Garnison pleine : la famille des recrues ne donnerait que de l'or.
    weight: f.family === 'recrues' && full ? 1 : f.weight,
  }));
  if (!kitOf(s)) left = left.filter((f) => f.family !== 'heros');
  const out: Reward[] = [];
  if (forced) {
    out.push(forced);
    left = left.filter((f) => f.family !== 'recrues');
  }
  while (out.length < 3 && left.length > 0) {
    let n = ctx.dice.die(left.reduce((a, f) => a + f.weight, 0));
    const f = left.find((x) => (n -= x.weight) <= 0) ?? left[0];
    if (!f) break;
    left = left.filter((x) => x.family !== f.family);
    const card = drawCard(ctx, f.family, rollRarity(ctx, wave), wave);
    if (card) out.push(card);
  }
  return out;
}

/** Prix de la prochaine relance des cartes ou de l'étal (cuivre) : 10 po, puis le double. */
export function rerollPrice(s: GameState, done: number): number {
  return (hasMinor(s, 'ardoise') ? 500 : 1000) * 2 ** Math.min(6, done);
}

/** Payer pour trois autres cartes. */
export function rerollOffer(ctx: Ctx, draw: (wave: number) => Reward[]): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || s.combat || run.phase !== 'prep' || !run.offer?.length)
    fail('not_allowed', 'Aucune récompense à relancer.');
  const done = run.offerRolls ?? 0;
  const price = rerollPrice(s, done);
  if (s.money < price) fail('not_allowed', `Pas assez d’or : il faut ${formatMoney(price)}.`);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  run.offerRolls = done + 1;
  withRunDice(ctx, `relance ${run.wave} ${done + 1}`, () => {
    run.offer = draw(run.wave);
  });
  log(ctx, 'info', `Trois autres récompenses (${formatMoney(price)}).`);
}

/** Fin de vague : le contrat en cours est payé, ou perdu. */
export function settleContract(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  const c = run?.contract;
  const def = c ? contractById(c.id) : undefined;
  if (!run || !c || !def) return;
  delete run.contract;
  if (def.kept(s, run)) {
    log(ctx, 'turn', `${def.name} : tenu !`);
    grantReward(ctx, c.prize, def.name);
    run.contractNote = `${def.name} : tenu. ${c.prize.label}.`;
  } else {
    log(ctx, 'info', `${def.name} : manqué.`);
    run.contractNote = `${def.name} : manqué.`;
  }
}
