/**
 * Lot 7, étape 4 : simulations du mode survie, pour régler la difficulté des vagues.
 *
 * L'ordinateur joue des runs complètes : il crée le magicien (chaque école × chaque ascendance),
 * le fait jouer avec l'IA du jeu (qui tient le fortin), choisit les récompenses, achète, pose des
 * chausse-trappes et monte de niveau selon une politique simple, décrite plus bas. Il note
 * jusqu'où va chaque run.
 *
 * Usage :
 *   node tools/sim-survival.ts [--seeds 6] [--workers 2] [--out sim.json]
 *                              [--budgets 40,50,60,...] [--only battle-elf]
 *                              [--carte village|ponts|crypte] [--jour] [--brume] [--ruine]
 *                              [--pression 1.4]  (budget de la carte, pour le réglage)
 *                              [--danger 1|2|3] [--pactes]  (menace choisie ; accepter les pactes)
 *                              [--heros vesper|grisk|ost[:a|:b]]  (un héros et sa variante)
 *                              [--gardes archer,bouclier]   (métiers appris aux gardes, dans l'ordre)
 *                              [--renforts maelys,torvald]  (ceux qu'il engage d'abord)
 *                              [--sans-renforts]   (lot 11 : ni achat ni récompense de renfort)
 *                              [--challenger]      (mode Challenger : il répare avec ses pièces)
 *                              [--palier 3]        (palier du mode Challenger)
 *                              [--sansfin]         (le mode sans fin seul, depuis la vague 11)
 *                              [--depuis 19]       (… ou depuis la vague suivant celle-ci)
 *
 * Entre deux vagues, il garde la meilleure relique d'un boss, paie l'infirmerie, vend les pièces de
 * construction qui dorment une fois ses deux balistes posées.
 *
 * Limites (un joueur humain fait mieux) : l'IA ne convoque pas de créatures, n'utilise ni la
 * métamagie ni les parchemins et baguettes, ne boit pas de potion, ne pose ni herse ni chaudron, ne
 * répare pas pendant la vague, et ne se place pas : elle reste dans la cour et vise ce qui est à
 * portée.
 */
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type {
  CardFamily,
  AncestryId,
  GameState,
  HeroSpec,
  Intent,
  KitId,
  LevelUpChoices,
  SchoolId,
  VariantId,
  SpellcastingProfile,
  Region,
  SurvivalMapId,
  SurvivalSettings,
  World,
  GuardSpec,
} from '../packages/shared/src/index.ts';
import {
  omenDue,
  ARCANE_CANTRIPS,
  COMPANION_PRICE,
  isPlainGuard,
  traineesOf,
  LEVEL_UPS,
  maxCompanions,
  aliveCompanions,
  MAX_TRAPS,
  maxBallistas,
  prizeSwaps,
  workCost,
  SCHOOLS,
  WAVES,
  applyIntent,
  buildHeroTemplate,
  buildTestMaps,
  createSurvivalState,
  createWorld,
  eventById,
  destinations,
  eventChance,
  outingDue,
  travelCosts,
  eventChoiceProblem,
  eventDc,
  eventHeroes,
  isSurvivalMap,
  SURVIVAL_MAPS,
  survivalMapOf,
  defaultHeroSpec,
  featChoices,
  heroSpecProblem,
  kitById,
  kitSpec,
  planNextAction,
  preparableSpells,
  slotLayout,
  woundedDefenders,
  worldFor,
} from '../packages/shared/src/index.ts';

export interface Build {
  id: string;
  school: SchoolId;
  ancestry: AncestryId;
  /** Héros prétiré (`--heros vesper`, `--heros ost:a` pour une variante). */
  kit?: KitId;
  variant?: VariantId;
}

export interface RunResult {
  build: string;
  seed: number;
  won: boolean;
  /** Dernière vague jouée (10 et won : victoire). */
  wave: number;
  reason: string | null;
  level: number;
  kills: number;
  xp: number;
  rounds: number[];
  ms: number;
}

const SCHOOL_IDS: SchoolId[] = ['battle', 'boundary', 'protean'];
const ANCESTRY_IDS: AncestryId[] = ['elf', 'human', 'goblin', 'orc'];

export const BUILDS: Build[] = SCHOOL_IDS.flatMap((school) =>
  ANCESTRY_IDS.map((ancestry) => ({ id: `${school}-${ancestry}`, school, ancestry })),
);

const FIRST_FEAT: Record<AncestryId, string> = {
  elf: 'nimble-elf',
  human: 'natural-ambition',
  goblin: 'burn-it',
  orc: 'orc-ferocity',
};

/** Magicien d'une combinaison : dons simples et tours de magie offensifs d'abord. */
export function buildSpec(b: Build): HeroSpec {
  if (b.kit) return kitSpec(b.kit, b.variant);
  const school = SCHOOLS[b.school];
  const curriculumCantrip = school.cantrips[0] ?? 'shield';
  const order = [
    'electricArc',
    'telekineticProjectile',
    'gougingClaw',
    'voidWarp',
    'tangleVine',
    'causticBlast',
    'shield',
  ];
  const cantrips = order.filter((id) => id !== curriculumCantrip).slice(0, 5);
  const ancestryFeats = [FIRST_FEAT[b.ancestry]];
  const classFeats = ['reach-spell', ...(b.ancestry === 'human' ? ['widen-spell'] : [])];
  return {
    ...defaultHeroSpec(),
    name: `${b.school}-${b.ancestry}`,
    ancestry: b.ancestry,
    school: b.school,
    ancestryFeats,
    classFeats,
    generalFeats: ['toughness'],
    cantrips,
    curriculumCantrip,
  };
}

/** Sorts préférés par rang d'emplacement (ceux que l'IA sait lancer). */
const PRIORITY: Record<number, string[]> = {
  1: ['forceBarrage', 'fear', 'breatheFire', 'sleep', 'grimTendrils', 'spiderSting', 'grease'],
  2: ['breatheFire', 'fear', 'forceBarrage', 'grimTendrils', 'spiderSting', 'sleep'],
  3: ['fireball', 'slow', 'vampiricFeast', 'breatheFire', 'grimTendrils', 'fear'],
  4: ['confusion', 'weaponStorm', 'fireball', 'vampiricFeast', 'breatheFire', 'grimTendrils'],
  5: [
    'howlingBlizzard',
    'impalingSpike',
    'fireball',
    'vampiricFeast',
    'breatheFire',
    'grimTendrils',
  ],
};

export function preparePolicy(sc: SpellcastingProfile): string[] {
  const used: Record<number, string[]> = {};
  return slotLayout(sc).map((slot) => {
    const options = preparableSpells(sc, slot);
    const pri = PRIORITY[slot.rank] ?? [];
    const taken = used[slot.rank] ?? [];
    const pick =
      pri.find((id) => options.includes(id) && !taken.includes(id)) ??
      pri.find((id) => options.includes(id)) ??
      options[0] ??
      '';
    used[slot.rank] = [...taken, pick];
    return pick;
  });
}

/** Niveaux 6 à 10 : le premier don libre de la bonne catégorie. */
function highLevelChoices(spec: HeroSpec, level: number): LevelUpChoices {
  const have = [...spec.classFeats, ...spec.ancestryFeats, ...spec.generalFeats];
  const kind = level === 7 ? 'general' : level === 5 || level === 9 ? 'ancestry' : 'class';
  const options = featChoices(kind, level, spec.ancestry).filter(
    (f) => (!have.includes(f.id) || f.repeatable) && (!f.requires || have.includes(f.requires)),
  );
  // Du plus haut niveau au plus bas ; jamais Ambition naturelle (elle demande un choix de plus).
  const feat = options
    .filter((f) => f.id !== 'natural-ambition' && f.id !== 'cantrip-expansion')
    .sort((a, b) => b.level - a.level)[0];
  if (!feat) throw new Error(`Aucun don pour ${spec.name} au niveau ${level}`);
  const picks: Omit<LevelUpChoices, 'prepared'> =
    kind === 'general'
      ? { generalFeat: feat.id }
      : kind === 'class'
        ? { classFeat: feat.id }
        : { ancestryFeat: feat.id };
  if (feat.id === 'general-training') {
    const more = featChoices('general', level, spec.ancestry).find((f) => !have.includes(f.id));
    if (more) picks.generalFeat = more.id;
  }
  const next: HeroSpec = {
    ...spec,
    classFeats: picks.classFeat ? [...spec.classFeats, picks.classFeat] : spec.classFeats,
    ancestryFeats: picks.ancestryFeat
      ? [...spec.ancestryFeats, picks.ancestryFeat]
      : spec.ancestryFeats,
    generalFeats: picks.generalFeat ? [...spec.generalFeats, picks.generalFeat] : spec.generalFeats,
  };
  if (picks.ancestryFeat === 'otherworldly-magic') {
    const innate = ARCANE_CANTRIPS.find(
      (id) => id !== spec.curriculumCantrip && !spec.cantrips.includes(id),
    );
    if (innate) next.innateCantrip = picks.innateCantrip = innate;
  }
  const problem = heroSpecProblem(next, level);
  if (problem) throw new Error(`Montée de niveau impossible (${spec.name}) : ${problem}`);
  const sc = buildHeroTemplate(next, level).spellcasting;
  return { ...picks, prepared: sc ? preparePolicy(sc) : [] };
}

function levelUpChoices(spec: HeroSpec, level: number, own: readonly string[]): LevelUpChoices {
  // Leurs sorts : ceux de la fiche (le moteur les remet quand la liste est vide).
  if (kitById(spec.kit)?.fighter) return { prepared: [], ...(own[0] ? { trait: own[0] } : {}) };
  if (level > 5 || spec.kit) return highLevelChoices(spec, level);
  const base: Omit<LevelUpChoices, 'prepared'> =
    level === 4
      ? { classFeat: spec.classFeats.includes('widen-spell') ? 'cantrip-expansion' : 'widen-spell' }
      : spec.ancestry === 'elf'
        ? { ancestryFeat: 'otherworldly-magic' }
        : spec.ancestry === 'human'
          ? { ancestryFeat: 'general-training', generalFeat: 'fleet' }
          : spec.ancestry === 'goblin'
            ? { ancestryFeat: 'goblin-weapon-familiarity' }
            : { ancestryFeat: 'undying-ferocity' };
  const next: HeroSpec = {
    ...spec,
    classFeats: base.classFeat ? [...spec.classFeats, base.classFeat] : spec.classFeats,
    ancestryFeats: base.ancestryFeat
      ? [...spec.ancestryFeats, base.ancestryFeat]
      : spec.ancestryFeats,
    generalFeats: base.generalFeat ? [...spec.generalFeats, base.generalFeat] : spec.generalFeats,
  };
  const extra: Partial<LevelUpChoices> = {};
  if (base.ancestryFeat === 'otherworldly-magic') {
    const innate = ARCANE_CANTRIPS.find(
      (id) => id !== spec.curriculumCantrip && !spec.cantrips.includes(id),
    );
    if (innate) {
      extra.innateCantrip = innate;
      next.innateCantrip = innate;
    } else {
      extra.innateCantrip = 'shield';
      next.innateCantrip = 'shield';
      next.cantrips = spec.cantrips.filter((id) => id !== 'shield');
    }
  }
  if (base.classFeat === 'cantrip-expansion') {
    const more = ARCANE_CANTRIPS.filter(
      (id) =>
        id !== spec.curriculumCantrip && id !== spec.innateCantrip && !spec.cantrips.includes(id),
    );
    next.cantrips = [...spec.cantrips, ...more].slice(0, 7);
  }
  if (next.cantrips.join() !== spec.cantrips.join()) extra.cantrips = next.cantrips;
  const problem = heroSpecProblem(next, level);
  if (problem) throw new Error(`Montée de niveau impossible (${spec.name}) : ${problem}`);
  const sc = buildHeroTemplate(next, level).spellcasting;
  return { ...base, ...extra, prepared: sc ? preparePolicy(sc) : [] };
}

/**
 * Cases où poser les chausse-trappes (lot 8, étape 3 : nouveau fortin) : au bout du pont et de la
 * passerelle, au pied des brèches, puis le long de la berme.
 */
const TRAP_SPOTS: [number, number][] = [
  [29, 17],
  [29, 18],
  [6, 15],
  [18, 9],
  [17, 26],
  [26, 16],
  [26, 19],
  [9, 14],
  [9, 16],
  [17, 9],
  [19, 9],
  [16, 26],
];

function tryApply(s: GameState, intent: Intent, world: World): GameState | null {
  const r = applyIntent(s, intent, world);
  return r.ok ? r.state : null;
}

function apply(s: GameState, intent: Intent, world: World): GameState {
  const r = applyIntent(s, intent, world);
  if (!r.ok) throw new Error(`${intent.type} refusé : ${r.message}`);
  return r.state;
}

/** Reliques, de la plus à la moins utile au joueur simulé. */
const RELIC_TASTE: readonly string[] = [
  'phenix',
  'pierre',
  'macon',
  'masque',
  'banniere',
  'braise',
  'orage',
  'grimoire',
  'crane',
  'gemme',
  'ronces',
  'miroir',
  'passeur',
  'vent',
  // Ajoutées le 24/12/2026.
  'cloche',
  'cape',
  'sablier',
  'lanterne',
  'enclume',
  'givre',
  'comptes',
  'aimant',
  'de',
  'faucon',
  'bottes',
  'sceau',
  // Ajoutées le 26/12/2026.
  'linceul',
  'verbe',
  'onde',
  'epines',
  'metronome',
  'ressort',
  'avarice',
  'stupeur',
  'bombe',
  'fond',
];

/** Malédictions, de la plus légère à la plus lourde pour une équipe qui reste dans la cour. */
const CURSE_TASTE: readonly string[] = [
  'hate',
  'coffre',
  'rouille',
  'veille',
  'lezarde',
  'colosse',
  'sang',
  'plomb',
  'nuee',
  'griffes',
  'cuir',
  'instinct',
];

/** Entre deux vagues : niveau, récompense, soins, achats, pièges. */
/** Lot 11 : le joueur simulé engage-t-il des renforts (achats et récompenses) ? */
let companionsAllowed = true;
let drills: GuardSpec[] = [];
/** Ordre d'achat des renforts ; « --renforts maelys,torvald » met ceux-là d'abord. */
let crewOrder = [
  'isaure',
  'kael',
  'bram',
  'elio',
  'ysolde',
  'lyra',
  'sora',
  'maelys',
  'torvald',
  'aldis',
  'aubin',
  'orme',
  'zelie',
  'valere',
];
/** Deuxième version : menace choisie (1 à 3), et premier pacte proposé accepté ou tous refusés. */
export let dangerChosen = 2;
export const setDanger = (d: number): void => {
  dangerChosen = d;
};
let pactsAccepted = false;

/** Où aller : le danger voulu d'abord, puis le lieu le plus utile, un autel en dernier. */
const PLACE_TASTE: readonly string[] = [
  'repaire',
  'caveau',
  'hameau',
  'forge',
  'tour',
  'carriere',
  'campement',
  'marchand',
  'bibliotheque',
  'inconnu',
  'autel',
];

function whereTo(r: Region): number {
  const score = (id: number): number => {
    const p = r.places[id];
    if (!p) return 99;
    return (
      Math.abs((p.threat?.danger ?? 2) - dangerChosen) * 20 +
      PLACE_TASTE.indexOf(p.kind) +
      (travelCosts(r).get(id) ?? 0) * 3 -
      (p.extra ? 4 : 0)
    );
  };
  return destinations(r).sort((a, b) => score(a) - score(b))[0] ?? 0;
}

/** Boss vaincu, ou relique gagnée au maximum : la plus utile à un joueur qui reste dans la cour. */
/** Serments d'Ost : la lame et le mur d'abord. */
function takeOaths(s0: GameState, world: World): GameState {
  let s = s0;
  for (let offer = s.survival?.oathOffer; offer?.length; offer = s.survival?.oathOffer) {
    const taste = ['mur', 'lame', 'fer', 'rang', 'veille', 'pas'];
    const list = offer;
    const best = taste.map((id) => list.indexOf(id)).find((i) => i >= 0) ?? 0;
    s = apply(s, { type: 'chooseOath', index: best }, world);
  }
  return s;
}

/** Ismérie : la prédiction qui se réalise le plus souvent pour un joueur prudent. */
const OMEN_TASTE = [
  'coeur-intact',
  'tous-vivants',
  'pierre-debout',
  'longtemps',
  'bourreau',
  'intouchable',
  'vite',
  'une-chaise-vide',
  'mains-propres',
  'blessee',
  'ruine',
  'coeur-saigne',
];

function foretell(s: GameState, world: World): GameState {
  if (!omenDue(s)) return s;
  const offer = s.survival?.omen?.offer ?? [];
  const best = OMEN_TASTE.map((id) => offer.indexOf(id)).find((i) => i >= 0) ?? 0;
  return apply(s, { type: 'chooseOmen', index: best }, world);
}

/** Vesper : le grimoire refait sans les sorts oubliés. */
function rewrite(s: GameState, world: World): GameState {
  const spec = s.survival?.hero;
  if (!spec?.forgotten?.length) return s;
  const sc = buildHeroTemplate(spec, s.survival?.level ?? 3).spellcasting;
  const creatureId = s.survival?.heroId ?? '';
  return sc
    ? (tryApply(s, { type: 'setPrepared', creatureId, prepared: preparePolicy(sc) }, world) ?? s)
    : s;
}

function takeRelic(s0: GameState, world: World): GameState {
  let s = s0;
  const relics = s.survival?.relicOffer;
  if (relics?.length) {
    const rank = (id: string): number => {
      const i = RELIC_TASTE.indexOf(id);
      return i < 0 ? RELIC_TASTE.length : i;
    };
    // Au maximum de reliques, l'ordinateur ne fait pas d'échange : il prend l'or (dernier choix).
    const gold = relics.findIndex((r) => r.id === 'or');
    const best =
      gold >= 0
        ? gold
        : relics.reduce((a, r, i) => (rank(r.id) < rank(relics[a]?.id ?? '') ? i : a), 0);
    s = apply(s, { type: 'chooseRelic', index: best }, world);
  }
  return s;
}

export function betweenWaves(s0: GameState, world: World): GameState {
  // Lot 12 : le joueur simulé ferme la porte du donjon avant chaque vague (elle reste comme on
  // l'a laissée d'une vague à l'autre ; les ennemis qui ont des mains la rouvrent).
  s0 = {
    ...s0,
    creatures: s0.creatures.map((c) =>
      c.structure === 'door' && c.doorOpen ? { ...c, doorOpen: false } : c,
    ),
  };
  let s = s0;
  const run = s.survival;
  if (!run) return s;
  if (run.pendingLevel && run.hero)
    s = apply(
      s,
      {
        type: 'levelUp',
        choices: levelUpChoices(run.hero, run.pendingLevel, run.levelTraits ?? []),
      },
      world,
    );
  s = takeOaths(s, world);
  s = takeRelic(s, world);
  // Deuxième moitié : la malédiction la moins gênante, et la pièce de maître si elle tient dans la bourse.
  const curses = s.survival?.curseOffer;
  if (curses?.length) {
    const rank = (id: string): number => CURSE_TASTE.indexOf(id);
    const index = curses.reduce((a, id, i) => (rank(id) < rank(curses[a] ?? '') ? i : a), 0);
    s = apply(s, { type: 'chooseCurse', index }, world);
  }
  const prize = s.survival?.prize;
  if (prize && prize.kind !== 'item' && !prizeSwaps(s, prize))
    s = tryApply(s, { type: 'buyPrize' }, world) ?? s;
  const guards = (): number => s.creatures.filter((c) => c.npcAlly && !c.dead).length;
  const offer = s.survival?.offer;
  if (offer?.length) {
    const pref: readonly CardFamily[] =
      guards() < 4
        ? ['heros', 'recrues', 'mineure', 'ouvrage', 'objet', 'don', 'contrat', 'sort']
        : ['heros', 'mineure', 'ouvrage', 'objet', 'don', 'recrues', 'contrat', 'sort'];
    const crew = companionsAllowed ? offer.findIndex((r) => r.id.startsWith('renfort-')) : -1;
    const pick =
      crew >= 0
        ? crew
        : pref
            .map((k) => offer.findIndex((r) => r.family === k && !r.id.startsWith('renfort-')))
            .find((i) => i >= 0);
    s = apply(s, { type: 'chooseReward', index: pick ?? 0 }, world);
  }
  // Carte de route : une sortie, puis tout ce qui attend en chemin et sur place.
  const region = s.survival?.region;
  if (region && outingDue(s)) s = apply(s, { type: 'travel', place: whereTo(region) }, world);
  for (;;) {
    // Le premier choix payable, sauf un jet que personne ne réussit une fois sur deux.
    const event = eventById(s.survival?.eventId ?? '');
    if (event) {
      const w = worldFor(world, s);
      const sensible = event.choices.findIndex((c) => {
        if (eventChoiceProblem(s, c)) return false;
        const best = c.check ? eventHeroes(s, w, c.check)[0]?.bonus : undefined;
        return best === undefined || eventChance(c, best, eventDc(s.survival?.level ?? 3, c)) >= 50;
      });
      s = apply(s, { type: 'chooseEvent', index: sensible }, world);
      if (s.survival?.eventRoll) s = apply(s, { type: 'settleEvent', reroll: true }, world);
    } else if (s.survival?.pactOffer?.length)
      s = apply(s, { type: 'choosePact', index: pactsAccepted ? 0 : null }, world);
    else break;
  }
  s = takeRelic(s, world);
  s = takeOaths(s, world);
  // Ost d'abord : c'est lui qui tient la cour.
  s = tryApply(s, { type: 'mendHero', qty: 99 }, world) ?? s;
  s = rewrite(s, world);
  // Mode Challenger : le cœur jusqu'à la moitié (une pièce par PV), les ouvrages, puis le cœur.
  const mendHeart = (upTo: number): void => {
    for (;;) {
      const heart = s.creatures.find((c) => c.id === s.survival?.heartId);
      if (!heart || heart.hp >= upTo) return;
      const next = tryApply(s, { type: 'mendWork', kind: 'heart' }, world);
      if (!next) return;
      s = next;
    }
  };
  mendHeart(40);
  s = tryApply(s, { type: 'mendWork' }, world) ?? s;
  mendHeart(Infinity);
  // Étape D : une baliste dès qu'on a les pièces, à côté d'un garde.
  if ((s.survival?.works?.points ?? 0) >= workCost(s, 'ballista')) {
    const map = survivalMapOf(s);
    spot: for (const [gx, gy] of map.guards)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        const t = tryApply(
          s,
          { type: 'buildWork', kind: 'ballista', pos: { x: gx + dx, y: gy + dy, layer: 0 } },
          world,
        );
        if (!t) continue;
        s = t;
        break spot;
      }
  }
  // Infirmerie d'abord : les héros, puis les gardes, tant qu'il y a de l'or.
  const wounded = woundedDefenders(s, worldFor(world, s)).sort(
    (a, b) => Number(!!a.npcAlly) - Number(!!b.npcAlly) || a.hp - b.hp,
  );
  for (const c of wounded) s = tryApply(s, { type: 'careFor', patientId: c.id }, world) ?? s;
  // Mode sans fin : cœur renforcé.
  if (s.survival?.endless) {
    for (;;) {
      const next = tryApply(s, { type: 'reinforceHeart' }, world);
      if (!next) break;
      s = next;
    }
  }
  // Quelques chausse-trappes (une pièce chacune) là où l'ennemi passe.
  for (const [x, y] of TRAP_SPOTS) {
    if ((s.traps ?? []).length >= Math.min(MAX_TRAPS, 8)) break;
    if ((s.survival?.works?.points ?? 0) < 6) break;
    s = tryApply(s, { type: 'buildWork', kind: 'caltrops', pos: { x, y, layer: 0 } }, world) ?? s;
  }
  // Les deux balistes sont posées : le reste des pièces se vend.
  const spare = s.survival?.works?.points ?? 0;
  if (spare > 0 && s.creatures.filter((c) => c.structure === 'ballista').length >= maxBallistas(s))
    s = tryApply(s, { type: 'sellPieces', qty: spare }, world) ?? s;
  // Lot 11 : un renfort (prêtre, puis guerrier, puis barbare…) dès qu'on a 80 po de côté, deux
  // au plus. Achats ensuite : rune d'armure +1 dès que possible (lot 10 : 40 po, à graver), puis
  // des gardes (jusqu'à 5).
  for (const id of crewOrder) {
    if (!companionsAllowed) break;
    if (aliveCompanions(s).length >= maxCompanions(s) || s.money < COMPANION_PRICE) break;
    s = tryApply(s, { type: 'survivalBuy', itemId: `renfort-${id}` }, world) ?? s;
  }
  const heroId = s.survival?.heroId ?? '';
  const hero = (): GameState['creatures'][number] | undefined =>
    s.creatures.find((c) => c.id === heroId);
  if (!hero()?.runes?.armor?.potency && s.money >= 4000)
    s = tryApply(s, { type: 'survivalBuy', itemId: 'rune-puissance-armure-1' }, world) ?? s;
  // Lot 10 : les runes du sac (achat, récompense, butin) sont gravées quand c'est possible.
  for (const st of [...(hero()?.inventory ?? [])]) {
    if (!st.itemId.startsWith('rune-')) continue;
    const weaponId = hero()?.held.find((id) => id !== 'lanterne');
    s =
      tryApply(
        s,
        {
          type: 'etchRune',
          creatureId: heroId,
          itemId: st.itemId,
          ...(weaponId ? { weaponId } : {}),
        },
        world,
      ) ?? s;
  }
  // Mode sans fin : runes des renforts qui frappent (et armure de tous) avec l'or qui reste.
  if (s.survival?.endless)
    for (const c of aliveCompanions(s))
      for (const itemId of [
        'rune-frappe',
        'rune-puissance-arme-1',
        'rune-puissance-armure-1',
        'rune-resilience',
      ]) {
        const bought = tryApply(s, { type: 'survivalBuy', itemId }, world);
        if (!bought) continue;
        const given = tryApply(
          bought,
          { type: 'giveItem', creatureId: heroId, itemId, qty: 1, targetId: c.id },
          world,
        );
        const etched = given
          ? tryApply(
              given,
              {
                type: 'etchRune',
                creatureId: c.id,
                itemId,
                ...(c.held[0] ? { weaponId: c.held[0] } : {}),
              },
              world,
            )
          : null;
        if (etched) s = etched;
      }
  // « --gardes archer,bouclier » : il forme ses gardes dans cet ordre, tant qu'il a de quoi.
  for (let i = s.survival?.drilled ?? 0; drills.length > 0 && i < 12; i++) {
    const plain = s.creatures.find(isPlainGuard);
    const next = plain
      ? tryApply(
          s,
          { type: 'drillGuard', guardId: plain.id, spec: drills[i % drills.length] ?? 'archer' },
          world,
        )
      : null;
    if (!next) break;
    s = next;
  }
  // Challenger : l'entraînement des renforts en retard.
  for (const c of traineesOf(s))
    s = tryApply(s, { type: 'trainCompanion', companionId: c.companion ?? '' }, world) ?? s;
  return s;
}

/** Carte et réglages des runs simulées (le fortin, la nuit, par défaut). */
export interface Field {
  mapId: SurvivalMapId;
  settings: SurvivalSettings;
}

/** Le mode sans fin seul : victoire acquise, niveau 5, 300 po et une défense de fin de run. */
function endlessStart(s0: GameState, world: World): GameState {
  let s = structuredClone(s0);
  const levels = [
    4,
    5,
    ...Object.entries(LEVEL_UPS)
      .filter(([w]) => Number(w) > 10 && Number(w) <= endlessFrom)
      .map(([, l]) => l),
  ];
  for (const level of levels) {
    const run = s.survival;
    if (!run?.hero) return s;
    run.pendingLevel = level;
    s = structuredClone(
      apply(s, { type: 'levelUp', choices: levelUpChoices(run.hero, level, []) }, world),
    );
  }
  const run = s.survival;
  if (!run) return s;
  s.money = 30000 + (endlessFrom - 10) * 8000;
  run.wave = endlessFrom;
  run.phase = 'won';
  if (endlessFrom >= 20) Object.assign(run, { endless: true, triumph: true });
  if (run.works) run.works.points = 20 + (endlessFrom - 10) * 4;
  return apply(s, { type: 'continueRun' }, world);
}
let fromEndless = false;
let endlessFrom = 10;

/** VOIR=1 : une ligne par round (PV du cœur, défenseurs, ennemis). */
function voir(s: GameState, world: World): void {
  const w = worldFor(world, s);
  const show = (c: GameState['creatures'][number]): string =>
    `${c.name}:${c.dead ? '†' : c.hp}/${w.templates[c.templateId]?.hpMax ?? 0}`;
  const list = (ok: (c: GameState['creatures'][number]) => boolean): string =>
    s.creatures.filter(ok).map(show).join(' ');
  console.log(
    `v${s.survival?.wave} r${s.combat?.round} niv ${s.survival?.level} | ${list((c) => c.structure === 'heart')} | ${list((c) => c.side === 'party' && !c.structure)} | ${list((c) => c.side === 'enemy' && !c.dead)}`,
  );
}

export function playRun(world: World, b: Build, seed: number, field?: Field): RunResult {
  const t0 = Date.now();
  let s = createSurvivalState(world, { seed, setup: true });
  const spec = buildSpec(b);
  const sc = buildHeroTemplate(spec, 3).spellcasting;
  s = apply(
    s,
    { type: 'configureHero', spec, prepared: sc ? preparePolicy(sc) : [], ...(field ?? {}) },
    world,
  );
  if (fromEndless) s = endlessStart(s, world);
  const rounds: number[] = [];
  let lastRound = 0;
  let steps = 0;
  let stalled = false;
  while (s.survival && (s.survival.phase === 'prep' || s.survival.phase === 'fight')) {
    // Lot 12 : une vague bloquée (l'IA ne trouve plus rien à faire) compte comme une défaite
    // « blocage » au lieu d'arrêter toute la simulation.
    if (++steps > 40000 || s.survival.wave >= 40) {
      stalled = true;
      break;
    }
    if (!s.combat) {
      if (lastRound > 0) rounds.push(lastRound);
      lastRound = 0;
      s = foretell(betweenWaves(s, world), world);
      s = apply(s, { type: 'nextWave' }, world);
      continue;
    }
    if (process.env.VOIR && s.combat.round !== lastRound) voir(s, world);
    lastRound = s.combat.round;
    const plan = planNextAction(s, worldFor(world, s));
    const r = applyIntent(s, plan, world);
    s = r.ok ? r.state : apply(s, { type: 'endTurn', creatureId: s.combat.activeId }, world);
  }
  if (lastRound > 0) rounds.push(lastRound);
  const run = s.survival;
  return {
    build: b.id,
    seed,
    won: run?.phase === 'won',
    wave: run?.wave ?? 0,
    reason: stalled ? `blocage (vague ${run?.wave ?? 0})` : (run?.lostReason ?? null),
    level: run?.level ?? 3,
    kills: run?.kills ?? 0,
    xp: run?.xp ?? 0,
    rounds,
    ms: Date.now() - t0,
  };
}

function applyBudgets(budgets: number[] | null): void {
  if (!budgets) return;
  const waves = WAVES as unknown as { budget: number }[];
  budgets.forEach((b, i) => {
    const w = waves[i];
    if (w) waves[i] = { ...w, budget: b };
  });
}

interface Job {
  build: Build;
  seed: number;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Tableau de synthèse : victoires, vague moyenne, vague de défaite, par combinaison. */
export function summarize(results: RunResult[]): string {
  const lines: string[] = [];
  const pct = (n: number, d: number): string => `${Math.round((100 * n) / Math.max(1, d))} %`;
  const group = (key: (r: RunResult) => string): Map<string, RunResult[]> => {
    const m = new Map<string, RunResult[]>();
    for (const r of results) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
    return m;
  };
  const row = (label: string, rs: RunResult[]): string => {
    const wins = rs.filter((r) => r.won).length;
    const avg = rs.reduce((a, r) => a + r.wave, 0) / Math.max(1, rs.length);
    const sorted = rs.map((r) => (r.won ? 11 : r.wave)).sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    return `${label.padEnd(18)} ${String(rs.length).padStart(4)}  victoires ${pct(wins, rs.length).padStart(5)}  vague moy. ${avg.toFixed(1).padStart(4)}  médiane ${med === 11 ? 'victoire' : med}`;
  };
  lines.push(row('TOUT', results));
  for (const [k, rs] of group((r) => r.build.split('-')[0] ?? ''))
    lines.push(row(`école ${k}`, rs));
  for (const [k, rs] of group((r) => r.build.split('-')[1] ?? '')) lines.push(row(`asc. ${k}`, rs));
  for (const [k, rs] of group((r) => r.build)) lines.push(row(k, rs));
  // Vague de la défaite.
  const lost = results.filter((r) => !r.won);
  const byWave = Array.from({ length: 40 }, (_, i) => lost.filter((r) => r.wave === i + 1).length);
  lines.push(
    `défaites par vague : ${byWave
      .map((n, i) => (n > 0 || i < 10 ? `${i + 1}:${n}` : ''))
      .filter(Boolean)
      .join(' ')}`,
  );
  const reasons = group((r) =>
    r.won ? 'victoire' : (r.reason ?? '?').replace(/^.* est mort\.$/, 'magicien mort'),
  );
  lines.push(`issues : ${[...reasons].map(([k, v]) => `${k} ${v.length}`).join(' · ')}`);
  const rounds = results.flatMap((r) => r.rounds);
  lines.push(
    `rounds par vague : moyenne ${(rounds.reduce((a, b) => a + b, 0) / Math.max(1, rounds.length)).toFixed(1)}`,
  );
  return lines.join('\n');
}

if (isMainThread && process.argv[1]?.endsWith('sim-survival.ts')) {
  const seeds = Number(arg('seeds') ?? 4);
  const workers = Math.max(1, Math.min(Number(arg('workers') ?? cpus().length), 8));
  const only = arg('only');
  const budgets = arg('budgets')?.split(',').map(Number) ?? null;
  const [kitName, variant] = (arg('heros') ?? '').split(':');
  const kit = kitById(kitName);
  const heroBuild: Build | null = kit
    ? {
        id: `${kit.id}-${variant ?? 'base'}`,
        school: 'battle',
        ancestry: 'human',
        kit: kit.id,
        ...(variant === 'a' || variant === 'b' ? { variant } : {}),
      }
    : null;
  // Un héros : douze fois plus de graines, pour autant de runs que les douze magiciens.
  const builds = heroBuild
    ? [heroBuild]
    : only
      ? BUILDS.filter((b) => b.id === only || b.school === only || b.ancestry === only)
      : BUILDS;
  const jobs: Job[] = builds.flatMap((build) =>
    Array.from({ length: heroBuild ? seeds * 12 : seeds }, (_, i) => ({
      build,
      seed: 1000 + i * 7919,
    })),
  );
  const carte = arg('carte');
  const field: Field = {
    mapId: carte && isSurvivalMap(carte) ? carte : 'fortin',
    settings: {
      light: process.argv.includes('--jour') ? 'day' : 'night',
      fog: process.argv.includes('--brume'),
      ruined: process.argv.includes('--ruine'),
      ...(process.argv.includes('--challenger')
        ? {
            challenger: true,
            tier: Number(process.argv[process.argv.indexOf('--palier') + 1]) || 1,
          }
        : {}),
    },
  };
  const t0 = Date.now();
  const results: RunResult[] = [];
  const chunks = Array.from({ length: workers }, (_, w) =>
    jobs.filter((_, i) => i % workers === w),
  );
  await Promise.all(
    chunks.map(
      (chunk) =>
        new Promise<void>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: {
              jobs: chunk,
              budgets,
              field,
              pression: Number(arg('pression') ?? 0),
              danger: Number(arg('danger') ?? 2),
              pacts: process.argv.includes('--pactes'),
              companions: !process.argv.includes('--sans-renforts'),
              crew: arg('renforts') ?? '',
              drills: arg('gardes') ?? '',
              endless: process.argv.includes('--sansfin'),
              from: Number(arg('depuis') ?? 10),
            },
          });
          worker.on('message', (r: RunResult) => {
            results.push(r);
            if (results.length % 10 === 0)
              console.error(
                `${results.length}/${jobs.length} runs (${Math.round((Date.now() - t0) / 1000)} s)`,
              );
          });
          worker.on('error', reject);
          worker.on('exit', () => resolve());
        }),
    ),
  );
  console.log(
    `budgets : ${(WAVES as readonly { budget: number }[]).map((w, i) => budgets?.[i] ?? w.budget).join(', ')}${process.argv.includes('--sans-renforts') ? ' · sans renforts' : ''}`,
  );
  console.log(summarize(results));
  console.log(`${results.length} runs en ${Math.round((Date.now() - t0) / 1000)} s`);
  const out = arg('out');
  if (out) writeFileSync(out, JSON.stringify({ budgets, results }, null, 1));
} else if (!isMainThread) {
  const data = workerData as {
    jobs: Job[];
    budgets: number[] | null;
    field: Field;
    pression: number;
    danger: number;
    pacts: boolean;
    companions: boolean;
    crew: string;
    drills: string;
    endless: boolean;
    from: number;
  };
  applyBudgets(data.budgets);
  companionsAllowed = data.companions;
  drills = data.drills.split(',').filter(Boolean) as GuardSpec[];
  crewOrder = [...new Set([...data.crew.split(',').filter(Boolean), ...crewOrder])];
  fromEndless = data.endless;
  endlessFrom = data.from;
  dangerChosen = data.danger;
  if (data.pression)
    (SURVIVAL_MAPS[data.field.mapId] as { pressure: number }).pressure = data.pression;
  pactsAccepted = data.pacts;
  const world = createWorld(buildTestMaps());
  for (const j of data.jobs) parentPort?.postMessage(playRun(world, j.build, j.seed, data.field));
}
