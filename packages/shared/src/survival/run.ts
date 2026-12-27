/**
 * Lot 7, étape 2 : déroulement d'une run du mode survie.
 *
 * Le magicien (niveau 3) défend le fortin avec deux gardes. Entre deux vagues (phase « prep »), il
 * se déplace dans la cour et prépare ses sorts ; l'intention « nextWave » fait arriver la vague
 * suivante par un ou plusieurs bords de la carte, et le combat commence aussitôt.
 *
 * Vague repoussée : tout est récupéré (PV, emplacements de sorts, focalisation, baguettes), les
 * ouvrages sont reconstruits (gratuitement) ; les ennemis tombés disparaissent ; un garde mort le
 * reste. Étape 3 : de l'or, une récompense à choisir, une montée de niveau après les vagues 3 et 7
 * (survival/shop.ts) ; les chausse-trappes ne sont plus reposées : on les achète et on les pose.
 * Une nouvelle run commence par la création du magicien (phase « setup »).
 * Défaite : le cœur du fortin est détruit, le magicien meurt, ou plus personne ne peut se battre.
 * Victoire : la 10e vague (le chef de guerre) est repoussée.
 */
import { armRoster } from '../data/bestiary.ts';
import { bearerOf, soulHome } from '../combat/heroPowers3.ts';
import { fillHand } from '../combat/heroPowers2.ts';
import { lawIncome, lawsAtDawn, lawsOnFoe, offerOmen, omenDue, settleOmen } from './omens.ts';
import { bossOpening } from '../combat/bosses.ts';
import { weaponById } from '../data/items.ts';
import { TIER, hasTier } from './tiers.ts';
import { bossById } from '../data/bosses.ts';
import { spellById } from '../data/spells.ts';
import { fearless, hasBoon, hasMinor, hasRelic, hasUpgrade, isChallenger } from './relics.ts';
import { maxHpOf, restRecovery } from '../combat/conditions.ts';
import { addEffect } from '../combat/effects.ts';
import { ageScars, hasScar, scarDef, scarsOf } from './scars.ts';
import { HERO_POINTS_MAX, gainHeroPoints, heroPointsOf } from '../combat/heroPoints.ts';
import { FENN_LEVEL3 } from '../data/pregens.ts';
import type { Ctx } from '../combat/core.ts';
import { log, templateOf } from '../combat/core.ts';
import { fail } from '../combat/core.ts';
import { startCombat } from '../combat/turns.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { canAct } from '../rules/geometry.ts';
import { cellsByDistance } from '../state/formation.ts';
import { FORT_MAP, createInitialState, newCreature } from '../state/initialState.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import { curseCount, isTriumph, rollCurses, rollPrize, scoreFactor } from './second.ts';
import {
  SECOND_HALF,
  WAVE_COUNT,
  WAVE_REFERENCE_LEVEL,
  creatureXp,
  waveLabel,
  waveRoster,
} from './waves.ts';
import {
  LEVEL_UPS,
  dropWaveLoot,
  recoverBags,
  goldOf,
  grantReward,
  rollRelicOffer,
  aliveCompanions,
  openMarket,
  rollRewards,
} from './shop.ts';
import { chosenThreat, cursedDef, hasPact, leaderOf, repairedHp, threatDef } from './threats.ts';
import { withRunDice } from './daily.ts';
import { openPassage } from './passage.ts';
import { drawSides, planSides, sideName } from './sides.ts';
import { outingDue, planOuting } from './outing.ts';
import { PLACES, hasLegend } from './region.ts';
import { settleContract } from './cards.ts';
import { countOath } from './heroes.ts';
import { drawLevelTraits, offerOath, refillForgotten } from './heroRun.ts';
import { fieldOf } from './field.ts';
import { WORK_POINTS_START, workPointsPerWave } from './works.ts';
import { formatMoney } from '../data/equipment.ts';

export const SURVIVAL_HERO = FENN_LEVEL3.id;

export interface SurvivalOptions {
  /** Défi du jour : sa date. */
  daily?: string;
  seed?: number;
  askReactions?: boolean;
  /**
   * Étape 3 : commencer par l'écran de création du magicien. Sans cette option (tests, essai de
   * l'étape 2), Fenn niveau 3 est prêt tout de suite, sans montée de niveau.
   */
  setup?: boolean;
}

/** Nouvelle run : le magicien niveau 3 dans la cour du fortin, avant la première vague. */
export function createSurvivalState(world: World, options: SurvivalOptions = {}): GameState {
  const base = createInitialState(world, FORT_MAP, 'depart', {
    seed: options.seed ?? 1,
    askReactions: options.askReactions === true,
    party: [SURVIVAL_HERO],
    maps: [],
  });
  const { creatures: fort, traps } = fieldOf(world, 'fortin');
  const heart = fort.find((c) => c.structure === 'heart');
  const hero = base.creatures[0];
  if (!heart || !hero) throw new Error('Fortin incomplet : cœur ou héros absent.');
  return {
    ...base,
    creatures: [...base.creatures, ...fort],
    traps,
    survival: {
      wave: 0,
      phase: options.setup ? 'setup' : 'prep',
      heroId: hero.id,
      heartId: heart.id,
      kills: 0,
      xp: 0,
      lostReason: null,
      ...(options.daily ? { daily: options.daily } : {}),
      ...(options.setup
        ? {
            pendingLevel: null,
            offer: null,
            stock: { caltrops: 0 },
            works: { points: WORK_POINTS_START, placed: [] },
          }
        : {}),
    },
    log: [
      {
        kind: 'info',
        text: options.setup
          ? `Mode survie : choisissez votre héros, puis tenez pendant ${WAVE_COUNT} vagues.`
          : `Mode survie : défendez le fortin pendant ${WAVE_COUNT} vagues. Préparez vos sorts, puis lancez la première vague.`,
      },
    ],
  };
}

/** Cases libres où faire apparaître les ennemis autour d'un point d'arrivée. */
function freeCellsAround(ctx: Ctx, anchor: Pos): Pos[] {
  const s = ctx.s;
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!index) return [];
  const taken = (p: Pos): boolean =>
    ctx.s.creatures.some(
      (c) => c.mapId === survivalMapOf(s).id && !c.dead && c.pos.x === p.x && c.pos.y === p.y,
    ) || (ctx.s.traps ?? []).some((t) => t.pos.x === p.x && t.pos.y === p.y);
  return cellsByDistance(
    index,
    anchor,
    (cell) => cell.walkable && cell.layer === 0 && !taken(cell),
    (cell) => taken(cell),
  ).map(toPos);
}

/** Intention « nextWave » : la vague suivante arrive, le combat commence. */
export function startNextWave(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) fail('not_allowed', 'Pas de run de survie en cours.');
  if (s.combat) fail('in_combat', 'Une vague est déjà en cours.');
  if (run.phase === 'setup') fail('not_allowed', 'Choisissez d’abord votre héros.');
  if (run.phase !== 'prep') fail('not_allowed', 'La run est terminée.');
  if (run.pendingLevel) fail('not_allowed', `Montez d’abord au niveau ${run.pendingLevel}.`);
  if (run.oathOffer?.length) fail('not_allowed', 'Choisissez d’abord le serment qu’Ost reçoit.');
  if (omenDue(s)) fail('not_allowed', 'Ismérie doit d’abord prédire quelque chose.');
  if (run.curseOffer?.length) fail('not_allowed', 'Choisissez d’abord une malédiction.');
  if (run.relicOffer?.length) fail('not_allowed', 'Choisissez d’abord la relique du boss.');
  if (run.offer?.length) fail('not_allowed', 'Choisissez d’abord une récompense.');
  if (run.eventId) fail('not_allowed', 'Répondez d’abord à l’événement.');
  if (run.pactOffer?.length) fail('not_allowed', 'Acceptez ou refusez d’abord un pacte.');
  if (outingDue(s)) fail('not_allowed', 'Faites d’abord une sortie (carte de route).');
  if (run.threats?.length && !chosenThreat(run))
    fail('not_allowed', 'Choisissez d’abord la prochaine menace.');
  if (s.dialogue) fail('not_allowed', 'Une conversation est en cours.');
  const hero = s.creatures.find((c) => c.id === run.heroId);
  if (!hero || hero.dead) fail('not_allowed', 'Votre héros n’est plus là.');
  const wave = run.wave + 1;
  const threat = chosenThreat(run);
  const def = cursedDef(s, wave, threatDef(wave, threat, run.nextBoss));
  const partyLevel = templateOf(ctx.world, hero).level;
  // Étape 4 : composition au niveau de départ du magicien (les vagues ne suivent pas ses niveaux).
  openPassage(ctx, wave);
  const engines = def.engines ?? [];
  const roster = [
    ...withRunDice(ctx, `vague ${wave}`, () =>
      waveRoster(ctx.world, wave, WAVE_REFERENCE_LEVEL, ctx.dice, def),
    ),
    ...(engines.includes('ram') ? ['belier'] : []),
    ...(engines.includes('catapult') ? ['catapulte'] : []),
  ];
  run.siege = { ladders: engines.includes('ladders') ? 2 : 0 };
  // Côtés d'arrivée : annoncés avant la vague (tirés maintenant pour une run plus ancienne).
  const sides = (run.nextSides ?? drawSides(ctx, wave)).slice(0, def.sides);
  run.sides = sides;
  delete run.nextSides;
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!index) fail('unknown_map', 'Carte de la run absente.');
  const group = `vague-${wave}`;
  const counts: Record<string, number> = {};
  const spawned: Creature[] = [];
  const boss = bossById(run.nextBoss);
  // Pacte « Le meneur » : l'élite ajoutée en dernier.
  const leader = hasPact(s, 'meneur') ? roster.lastIndexOf(leaderOf(def)) : -1;
  const edge = enemyEdge(s);
  armRoster(roster).forEach((templateId, i) => {
    const t = ctx.world.templates[templateId];
    const anchorName = sides[i % sides.length] ?? 'vague-a';
    const anchor = index.def.spawns[anchorName];
    if (!t || !anchor) return;
    const cell = freeCellsAround(ctx, anchor)[0];
    if (!cell) return;
    counts[t.id] = (counts[t.id] ?? 0) + 1;
    const c = newCreature(
      t,
      `v${wave}-${i + 1}`,
      t.id === boss?.templateId ? t.name : `${t.name} ${counts[t.id]}`,
      survivalMapOf(s).id,
      cell,
      group,
    );
    c.side = 'enemy';
    c.facing = 3;
    if (t.engine) {
      if (hasRelic(s, 'aimant')) c.hp = Math.ceil(c.hp / 2);
      s.creatures.push(c);
      spawned.push(c);
      return;
    }
    // Deuxième moitié : 3 PV temporaires de plus par vague au-delà de la 10e.
    if (wave > WAVE_COUNT) c.tempHp = 3 * (wave - WAVE_COUNT) + 5 * curseCount(s, 'sang');
    c.speedFeet += 5 * curseCount(s, 'hate');
    if (hasPact(s, 'fievre')) c.speedFeet += 10;
    if (hasPact(s, 'endurcis')) c.tempHp += wave >= 7 ? 8 : 4;
    if (hasBoon(s, 'lents')) c.speedFeet = Math.max(5, c.speedFeet - 10);
    if ((hasBoon(s, 'effrayes') || hasRelic(s, 'masque')) && !fearless(s, c)) c.frightened = 1;
    if (hasLegend(s, 'etendard') && !fearless(s, c)) c.frightened = 2;
    if (edge) c.edge = edge;
    lawsOnFoe(s, c);
    if (i === leader) c.leader = true;
    if (hasPact(s, 'souffle') && i % 4 === 3) c.lastBreath = true;
    s.creatures.push(c);
    spawned.push(c);
  });
  // Malédiction « Colosse » : le plus fort de la vague.
  const giants = curseCount(s, 'colosse');
  if (giants > 0) {
    const level = (c: Creature): number => templateOf(ctx.world, c).level;
    const top = spawned
      .filter((c) => !templateOf(ctx.world, c).engine)
      .sort((a, b) => level(b) - level(a))[0];
    if (top) top.tempHp += 40 * giants;
  }
  const first = spawned[0];
  if (!first) fail('not_allowed', 'Impossible de placer les ennemis de la vague.');
  run.wave = wave;
  run.phase = 'fight';
  run.threat = threat;
  run.threats = null;
  const chief = boss ? spawned.find((c) => c.templateId === boss.templateId) : undefined;
  run.boss =
    boss && chief ? { id: boss.id, creatureId: chief.id, enraged: false, omen: null } : null;
  if (isChallenger(s)) {
    shareRoles(ctx, spawned);
    // Un boss à la mesure de l'équipe : moitié de PV en plus par renfort.
    const bonus = Math.round(
      (chief ? templateOf(ctx.world, chief).hpMax : 0) * 0.5 * aliveCompanions(s).length,
    );
    if (chief && bonus > 0) {
      chief.bonusHp = (chief.bonusHp ?? 0) + bonus;
      chief.hp += bonus;
    }
  }
  run.nextBoss = null;
  run.nextThreat = null;
  run.eventNote = null;
  run.tally = { heartLost: 0, guardsLost: 0, mageKills: 0, rounds: 0 };
  armDefenders(ctx);
  const xp = spawned.reduce(
    (n, c) => n + creatureXp(templateOf(ctx.world, c).level, partyLevel),
    0,
  );
  ctx.events.push({ type: 'waveStarted', wave, creatureIds: spawned.map((c) => c.id) });
  log(
    ctx,
    'turn',
    `${waveLabel(wave)} — ${def.name} : ${spawned.length} ennemis (${xp} XP), par ${sides.map((x) => sideName(s, ctx.world, x)).join(', ')}.`,
  );
  startCombat(ctx, first);
  bossOpening(ctx);
}

/**
 * Challenger : les rôles d'une vague. Une moitié de briseurs, qui vont au cœur ; une moitié de
 * chasseurs, qui traquent les héros. Le boss, les lanceurs de sorts et les tireurs chassent toujours.
 */
function shareRoles(ctx: Ctx, wave: readonly Creature[]): void {
  const fighters = wave.filter((c) => !templateOf(ctx.world, c).engine);
  const born = (c: Creature): boolean => {
    const t = templateOf(ctx.world, c);
    return (
      !!t.spellcasting ||
      !!bossById(c.templateId) ||
      !!t.abilities.archer ||
      t.attacks.every((a) => weaponById(a.weaponId).kind === 'ranged')
    );
  };
  const hunters = new Set(fighters.filter(born));
  const half = Math.floor(fighters.length / 2);
  for (const c of fighters.filter((x) => !hunters.has(x)).filter((_, i) => i % 2 === 1))
    if (hunters.size < half) hunters.add(c);
  for (const c of fighters) c.role = hunters.has(c) ? 'hunter' : 'breaker';
}

/** Gains d'une vague, et tout ce qui prépare la suivante. */
function spoils(ctx: Ctx, fallen: readonly Creature[], gold: number): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  const before = new Map(
    s.creatures.find((c) => c.id === run.heroId)?.inventory.map((i) => [i.itemId, i.qty]) ?? [],
  );
  // Étape 3 : or, récompense à choisir, montée de niveau.
  s.money += gold;
  ctx.events.push({ type: 'moneyChanged', delta: gold });
  delete run.offerRolls;
  settleContract(ctx);
  withRunDice(ctx, `loi ${run.wave}`, () => settleOmen(ctx));
  lawIncome(ctx);
  if (hasPact(s, 'legion'))
    grantReward(
      ctx,
      { kind: 'reinforcement', id: 'garde', qty: 2, label: 'Deux recrues', description: '' },
      'Légion des perdus',
    );
  if (hasUpgrade(s, 'caserne'))
    grantReward(
      ctx,
      { kind: 'reinforcement', id: 'garde', qty: 1, label: 'Une recrue', description: '' },
      'Caserne de pierre',
    );
  withRunDice(ctx, `fin ${run.wave}`, () => {
    // Bonus de la menace repoussée, avant de tirer la suite.
    if (run.boss) run.relicOffer = rollRelicOffer(ctx);
    if (run.threat?.bonus) grantReward(ctx, run.threat.bonus, 'Prime de la menace');
  });
  withRunDice(ctx, `récompense ${run.wave}`, () => {
    run.offer = rollRewards(ctx, run.wave);
    // Lot 10, étape 4 : butin des ennemis (et coffre du chef après une élite).
    dropWaveLoot(ctx, run.wave, fallen);
  });
  withRunDice(ctx, `étal ${run.wave}`, () => openMarket(ctx));
  withRunDice(ctx, `pièce de maître ${run.wave}`, () => rollPrize(ctx));
  withRunDice(ctx, `malédiction ${run.wave}`, () => rollCurses(ctx));
  planSides(ctx);
  const bags = recoverBags(ctx);
  const mage = s.creatures.find((c) => c.id === run.heroId);
  run.report = {
    wave: run.wave,
    gold,
    loot: (mage?.inventory ?? []).flatMap((i) => {
      const more = i.qty - (before.get(i.itemId) ?? 0);
      return more > 0 ? [{ id: i.itemId, qty: more }] : [];
    }),
    bags,
    toll: run.toll ?? {},
    by: run.tally?.by ?? {},
    heartLost: run.tally?.heartLost ?? 0,
    guardsLost: run.tally?.guardsLost ?? 0,
    ...(run.works ? { pieces: workPointsPerWave(s) } : {}),
  };
  delete run.toll;
  if (run.works) {
    run.works = { ...run.works, points: run.works.points + workPointsPerWave(s) };
    // Carte de route : la sortie décidera de la menace, d'un pacte, d'un événement.
    planOuting(ctx);
  }
  const next = LEVEL_UPS[run.wave];
  if (run.hero && next) run.pendingLevel = next;
  drawLevelTraits(ctx);
  offerOath(ctx);
  offerOmen(ctx);
}

/** Après une victoire : la deuxième moitié, puis le mode sans fin. La victoire reste acquise. */
export function continueRun(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!run || run.phase !== 'won' || !run.works)
    fail('not_allowed', 'On ne continue qu’après la victoire.');
  run.victory = true;
  run.endless = true;
  run.phase = 'prep';
  spoils(ctx, [], goldOf(ctx.s, run.wave));
  log(
    ctx,
    'turn',
    run.triumph
      ? 'Mode sans fin : les vagues reprennent, toujours plus fortes.'
      : `Deuxième moitié : les vagues ${WAVE_COUNT + 1} à ${SECOND_HALF} arrivent.`,
  );
}

/** Pactes qui renforcent chaque ennemi de la vague. */
function enemyEdge(s: GameState): Creature['edge'] {
  const attack =
    Number(hasPact(s, 'oeil')) +
    Number(hasTier(s, TIER.fierce)) +
    Number(hasScar(s, 'malediction')) +
    curseCount(s, 'instinct');
  const ac = Number(hasPact(s, 'ecailles')) + curseCount(s, 'cuir');
  const save = Number(hasPact(s, 'voiles')) + curseCount(s, 'plomb');
  const damage = (hasPact(s, 'talion') ? 3 : 0) + 2 * curseCount(s, 'griffes');
  const edge = {
    ...(attack ? { attack } : {}),
    ...(ac ? { ac } : {}),
    ...(save ? { save } : {}),
    ...(damage ? { damage } : {}),
  };
  return Object.keys(edge).length
    ? {
        label: s.survival?.curses?.length
          ? 'malédiction'
          : hasTier(s, TIER.fierce)
            ? 'acharné'
            : 'pacte',
        ...edge,
      }
    : undefined;
}

/** Reliques et effets d'événement qui touchent la défense au début d'une vague. */
function armDefenders(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  run.phenixUsed = false;
  run.returns = 0;
  run.fallen = 0;
  run.spared = false;
  delete run.sewn;
  delete run.lastBeat;
  delete run.fourth;
  delete run.handThrows;
  delete run.handPick;
  fillHand(ctx);
  run.roseUp = false;
  delete run.lastWord;
  const ranks = countOath(run.hero, 'rang');
  run.beat = 0;
  delete run.contractNote;
  run.grimoireUsed = false;
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.dead) continue;
    if (c.structure) {
      if (c.id === run.heartId)
        c.hp = Math.max(
          1,
          c.hp -
            (hasBoon(s, 'fendu') ? 20 : 0) -
            (hasScar(s, 'fissure') ? 10 : 0) -
            10 * curseCount(s, 'lezarde'),
        );
      if (c.id === run.heartId && bearerOf(s)) c.tempHp = Math.max(c.tempHp, 10);
      if (c.id === run.heartId && hasUpgrade(s, 'dome')) c.tempHp = Math.max(c.tempHp, 40);
      if (c.id === run.heartId && hasLegend(s, 'egide')) c.tempHp = Math.max(c.tempHp, 40);
      continue;
    }
    const hero = c.id === run.heroId;
    if (hasPact(s, 'talion'))
      c.edge = { ...c.edge, label: c.edge?.label ?? 'talion', damage: (c.edge?.damage ?? 0) + 4 };
    if (c.npcAlly && hasMinor(s, 'corde')) c.tempHp = Math.max(c.tempHp, 6);
    if (!c.npcAlly && hasMinor(s, 'bouton')) c.tempHp = Math.max(c.tempHp, 4);
    if (!c.npcAlly && hasUpgrade(s, 'autel')) c.tempHp = Math.max(c.tempHp, 12);
    if (!c.npcAlly) c.hp = Math.max(1, c.hp - 5 * curseCount(s, 'veille'));
    if (!c.npcAlly && hasMinor(s, 'semelles')) c.speedFeet += 5;
    // Les PV temporaires ne se cumulent pas : on garde les plus nombreux.
    if (hasBoon(s, 'benis') || (!hero && hasRelic(s, 'banniere'))) c.tempHp = Math.max(c.tempHp, 8);
    if (hasPact(s, 'jambes')) c.speedFeet = Math.max(5, c.speedFeet - 5);
    if (c.npcAlly && hasRelic(s, 'lanterne'))
      c.edge = {
        label: 'lanterne des veilleurs',
        attack: 1,
        damage: 2 + (hasPact(s, 'talion') ? 4 : 0),
      };
    if (c.npcAlly && hasMinor(s, 'sifflet'))
      c.edge = { ...c.edge, label: c.edge?.label ?? 'sifflet', attack: (c.edge?.attack ?? 0) + 1 };
    if (c.npcAlly && ranks > 0)
      c.edge = {
        ...c.edge,
        label: c.edge?.label ?? 'serment du rang',
        attack: (c.edge?.attack ?? 0) + ranks,
        damage: (c.edge?.damage ?? 0) + ranks,
      };
    if (hasLegend(s, 'couronne')) {
      c.tempHp = Math.max(c.tempHp, 10);
      c.edge = { ...c.edge, label: c.edge?.label ?? 'couronne', attack: (c.edge?.attack ?? 0) + 1 };
    }
    if (hasLegend(s, 'calice')) c.heroPoints = Math.min(HERO_POINTS_MAX, heroPointsOf(c) + 2);
    if (c.npcAlly && hasScar(s, 'ferveur')) c.tempHp = Math.max(c.tempHp, 6);
    if (c.npcAlly && hasScar(s, 'moral')) c.frightened = Math.max(c.frightened, 1);
    armScars(ctx, c);
    if (!hero) continue;
    if (hasRelic(s, 'cape')) c.edge = { ...c.edge, label: 'cape d’ombre', ac: 1 };
    if (hasRelic(s, 'de')) c.heroPoints = Math.min(HERO_POINTS_MAX, heroPointsOf(c) + 1);
    if (hasRelic(s, 'vent')) c.speedFeet += 10;
    if (hasRelic(s, 'gemme') && c.spellcasting) c.spellcasting.focusPoints += 1;
    if (hasPact(s, 'source') && c.spellcasting)
      c.spellcasting.focusPoints = Math.max(0, c.spellcasting.focusPoints - 1);
    const torn = hasPact(s, 'page')
      ? c.spellcasting?.slots.find((x) => x.rank === 1 && !x.used)
      : undefined;
    if (torn) {
      torn.used = true;
      log(
        ctx,
        'info',
        `Page arrachée : ${spellById(torn.spellId).name} est perdu pour cette vague.`,
      );
    }
    if (hasBoon(s, 'fatigue')) c.fatigued = true;
  }
  lawsAtDawn(ctx);
}

/** Traces laissées par les événements sur ce héros : elles reprennent à chaque vague. */
function armScars(ctx: Ctx, c: Creature): void {
  const scars = scarsOf(ctx.s, c.id);
  if (scars.length === 0) return;
  for (const { id } of scars)
    switch (id) {
      case 'epuise':
      case 'fievre':
        c.fatigued = true;
        break;
      case 'cheville':
        c.speedFeet = Math.max(5, c.speedFeet - 10);
        break;
      case 'elan':
        c.speedFeet += 10;
        break;
      case 'cote':
        c.drained = Math.max(c.drained ?? 0, 1);
        c.hp = Math.min(c.hp, maxHpOf(ctx.world, c));
        break;
      case 'main':
        addEffect(ctx, c, { kind: 'clumsy', value: 1, label: 'Main brûlée (maladroit 1)' });
        break;
      case 'cauchemars':
        c.frightened = Math.max(c.frightened, 2);
        break;
      case 'marque':
        c.doomed = Math.max(c.doomed ?? 0, 1);
        break;
      case 'aguerri':
        c.tempHp = Math.max(c.tempHp, 10);
        break;
      case 'inspire':
        c.heroPoints = Math.min(HERO_POINTS_MAX, heroPointsOf(c) + 1);
        break;
    }
  log(ctx, 'info', `${c.name} : ${scars.map((x) => scarDef(x.id).name.toLowerCase()).join(', ')}.`);
}

/** Ennemis vaincus : décompte et XP de la run (le tableau des scores s'en sert). */
function countKills(ctx: Ctx, fallen: readonly Creature[]): void {
  const run = ctx.s.survival;
  if (!run) return;
  const hero = ctx.s.creatures.find((c) => c.id === run.heroId);
  const partyLevel = hero ? templateOf(ctx.world, hero).level : 1;
  run.kills += fallen.length;
  const xp = fallen.reduce((n, c) => n + creatureXp(templateOf(ctx.world, c).level, partyLevel), 0);
  // Les malédictions multiplient le score.
  run.xp += Math.round(xp * scoreFactor(run));
}

/**
 * Vague repoussée (appelé à la victoire, à la place du butin de la campagne) : décompte, retrait
 * des ennemis tombés, reconstruction du fortin, sorts récupérés, phase suivante.
 */
export function waveRepelled(ctx: Ctx, group: string): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  const fallen = s.creatures.filter((c) => c.side === 'enemy' && c.group === group);
  countKills(ctx, fallen);
  soulHome(ctx);
  chronicle(ctx);
  s.creatures = s.creatures.filter((c) => !(c.side === 'enemy' && c.group === group));
  // Fosses à pieux : couvertes de nouveau.
  s.traps = (s.traps ?? []).map((t) => (t.spent ? { ...t, spent: false } : t));
  // Ponts coupés : retendus.
  s.creatures = s.creatures.filter((c) => c.structure !== 'gap');
  openPassage(ctx, run.wave + 1);
  // Portes doublées d'une herse : la porte revient, la grille remonte. En Challenger, rien n'est
  // réparé tout seul (survival/challenger.ts).
  const challenger = isChallenger(s);
  for (const h of challenger ? [] : (run.works?.herses ?? [])) {
    const gate = s.creatures.find((c) => c.id === h.id);
    if (gate) Object.assign(gate, { templateId: h.templateId, name: h.name });
  }
  // Ouvrages reconstruits (provisoire, étape 2), chausse-trappes reposées.
  for (const c of s.creatures) {
    if (!c.structure || challenger) continue;
    if (c.dead) log(ctx, 'info', `${c.name} est reconstruit.`);
    c.dead = false;
    c.unconscious = false;
    c.hp = repairedHp(s, c.structure, maxHpOf(ctx.world, c));
  }
  run.boons = [];
  run.doused = false;
  run.siege = null;
  regroupInside(ctx);
  // Lot 8 : préparatifs quotidiens : les orbes de Lumière s'éteignent.
  s.lights = [];
  restParty(ctx);
  refillForgotten(ctx);
  const triumph = isTriumph(run);
  const won = triumph || (run.wave >= WAVE_COUNT && !run.endless);
  const gold = goldOf(s, run.wave) + (hasRelic(s, 'passeur') ? fallen.length * 100 : 0);
  run.phase = won ? 'won' : 'prep';
  if (won) run.victory = true;
  if (triumph) run.triumph = true;
  else spoils(ctx, fallen, gold);
  ageScars(s);
  // Lot 9 : un point d'héroïsme par vague repoussée.
  if (!won && !hasPact(s, 'etoile')) gainHeroPoints(ctx, `vague ${run.wave} repoussée`);
  ctx.events.push({ type: 'waveEnded', wave: run.wave, result: won ? 'won' : 'repelled' });
  log(
    ctx,
    'turn',
    won
      ? `${bossById(run.boss?.id)?.name ?? 'Le chef de guerre'} : vaincu ! Les ${triumph ? SECOND_HALF : WAVE_COUNT} vagues sont repoussées ! (${run.kills} ennemis, ${run.xp} XP)`
      : `Vague ${run.wave} repoussée ! ${challenger ? 'Challenger : ni soins ni réparations' : 'Chacun récupère la moitié de ses PV perdus ; les ouvrages sont réparés'} ; +${formatMoney(gold)}.${run.pendingLevel ? ` Niveau ${run.pendingLevel} !` : ''}`,
  );
}

/** Le repos entre deux combats : les sorts et les états, pas les PV. */
export function restParty(ctx: Ctx): void {
  const s = ctx.s;
  // Sorts : emplacements, objet lié et focalisation reviennent (« tout est récupéré »).
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.dead) continue;
    const t = templateOf(ctx.world, c);
    c.speedFeet = t.speedFeet;
    c.tempHp = 0;
    delete c.edge;
    delete c.risen;
    delete c.firstWord;
    c.unloaded = [];
    delete c.battleCryBy;
    // Étape 3 : « une fois par jour » : baguettes et Férocité orque reviennent.
    c.wandsUsed = [];
    // Lot 9, étape 4 : le repos : fatigué disparaît, drainé et condamné baissent de 1.
    restRecovery(c);
    c.ferocityUsed = false;
    delete c.quickenedUsed;
    delete c.dread;
    delete c.quickBlockSpent;
    delete c.doses;
    delete c.riposteSpent;
    delete c.stickyRound;
    if (c.spellcasting) {
      c.spellcasting.slots = c.spellcasting.slots.map((x) => ({ ...x, used: false }));
      c.spellcasting.bondUsed = false;
      delete c.spellcasting.bondExtra;
      c.spellcasting.focusPoints = t.spellcasting?.focus?.points ?? 0;
    }
  }
}

/**
 * Après une vague : les gardes reprennent leur poste, et quiconque est resté dehors (ou sur une
 * brèche qu'on vient de refermer) rentre dans la cour, sur la case libre la plus proche.
 */
function regroupInside(ctx: Ctx): void {
  const s = ctx.s;
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!index) return;
  const occupied = (p: Pos, except: string): boolean =>
    s.creatures.some(
      (c) =>
        c.id !== except &&
        c.mapId === survivalMapOf(s).id &&
        !c.dead &&
        c.pos.x === p.x &&
        c.pos.y === p.y,
    );
  const freeInside = (from: Pos, who: string): Pos | undefined =>
    cellsByDistance(
      index,
      from,
      (cell) => cell.walkable && survivalMapOf(s).inside(cell) && !occupied(cell, who),
    ).map(toPos)[0];
  const heart = survivalMapOf(s).heart;
  let guard = 0;
  for (const c of s.creatures) {
    if (c.side !== 'party' || c.structure || c.dead || c.mapId !== survivalMapOf(s).id) continue;
    if (c.npcAlly) {
      const post = survivalMapOf(s).guards[guard++];
      const p = c.post ?? (post ? { x: post[0], y: post[1], layer: 0 as const } : null);
      if (p && !occupied(p, c.id)) {
        c.pos = p;
        continue;
      }
    }
    if (survivalMapOf(s).inside(c.pos) && !occupied(c.pos, c.id)) continue;
    const spot =
      freeInside(c.pos, c.id) ?? freeInside({ x: heart[0], y: heart[1], layer: 0 }, c.id);
    if (spot) c.pos = spot;
  }
}

/** Une ligne de plus au récit de la run : la vague, d'où elle venait, ce qu'elle a coûté au cœur. */
function chronicle(ctx: Ctx): void {
  const run = ctx.s.survival;
  if (!run) return;
  if (run.tally) run.tally = { ...run.tally, rounds: ctx.s.combat?.round ?? 0 };
  const p = run.region?.places[run.region.at];
  const boss = bossById(run.boss?.id);
  const stats = run.stats ?? { by: {}, waves: [] };
  run.stats = {
    ...stats,
    waves: [
      ...stats.waves,
      {
        wave: run.wave,
        name: boss?.name ?? threatDef(Math.max(1, run.wave), run.threat).name,
        ...(p && p.id !== 0 ? { place: PLACES[p.kind].name } : {}),
        ...(run.threat && !boss ? { danger: run.threat.danger } : {}),
        ...(boss ? { boss: true } : {}),
        heart: run.tally?.heartLost ?? 0,
      },
    ],
  };
}

/** Raison de la défaite, ou null si la vague continue. */
export function survivalLoss(s: GameState): string | null {
  const run = s.survival;
  if (!run) return null;
  const heart = s.creatures.find((c) => c.id === run.heartId);
  if (!heart || heart.dead)
    return `Le ${survivalMapOf(s).heartName.replace('Cœur', 'cœur')} est détruit.`;
  const hero = s.creatures.find((c) => c.id === run.heroId);
  if (!hero || hero.dead) return `${hero?.name ?? 'Votre héros'} est mort.`;
  const defenders = s.creatures.some(
    (c) => c.side === 'party' && !c.structure && c.mapId === hero.mapId && canAct(c),
  );
  if (!defenders) return `Plus personne ne peut défendre ${survivalMapOf(s).the}.`;
  return null;
}

/** Fin de run par défaite : appelé par la vérification de l'issue du combat. */
export function survivalLost(ctx: Ctx, reason: string): void {
  const run = ctx.s.survival;
  if (!run) return;
  run.phase = 'lost';
  run.lostReason = reason;
  chronicle(ctx);
  // Les ennemis tombés pendant la vague perdue comptent aussi.
  countKills(
    ctx,
    ctx.s.creatures.filter((c) => c.side === 'enemy' && (c.dead || c.hp <= 0)),
  );
  ctx.events.push({ type: 'waveEnded', wave: run.wave, result: 'lost' });
  log(
    ctx,
    'turn',
    `Défaite à la vague ${run.wave} : ${reason} (${run.kills} ennemis vaincus, ${run.xp} XP).`,
  );
}
