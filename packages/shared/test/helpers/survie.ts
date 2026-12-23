/** Aides pour les tests du mode survie : une run commencée, un combat posé à la main. */
import type {
  Creature,
  GameState,
  Pos,
  Roller,
  SurvivalMapId,
  SurvivalSettings,
  World,
} from '../../src/index.ts';
import {
  buildHeroTemplate,
  createSurvivalState,
  defaultHeroSpec,
  newCreature,
} from '../../src/index.ts';
import { apply } from './combat.ts';

const PREPARED = buildHeroTemplate(defaultHeroSpec(), 3).spellcasting?.defaultPrepared ?? [];
const NIGHT: SurvivalSettings = { light: 'night', fog: false, ruined: false };

/** Run prête pour la vague 1 sur la carte voulue. */
export function survivalRun(
  world: World,
  mapId: SurvivalMapId,
  settings: Partial<SurvivalSettings> = {},
  seed = 5,
): GameState {
  return apply(
    createSurvivalState(world, { seed, setup: true }),
    {
      type: 'configureHero',
      spec: defaultHeroSpec(),
      prepared: PREPARED,
      mapId,
      settings: { ...NIGHT, ...settings },
    },
    world,
  );
}

/** Tous les dés donnent la même valeur (ou le maximum du dé). */
export function constantRoller(v: number): Roller {
  return {
    get state() {
      return 0;
    },
    die: (sides) => Math.min(v, sides),
    dice: (count, sides) => Array.from({ length: count }, () => Math.min(v, sides)),
  };
}

/** Combat de vague où `first` agit, avec les ennemis donnés. */
export function survivalFight(
  world: World,
  s: GameState,
  enemies: { id: string; templateId: string; pos: Pos }[],
  first: string,
): GameState {
  const added: Creature[] = enemies.map((e) => {
    const t = world.templates[e.templateId];
    if (!t) throw new Error(e.templateId);
    const c = newCreature(t, e.id, e.id, s.mapId, e.pos, 'vague-1');
    c.side = 'enemy';
    return c;
  });
  const order = [first, ...added.map((c) => c.id).filter((id) => id !== first)];
  return {
    ...s,
    survival: s.survival ? { ...s.survival, phase: 'fight', wave: 1 } : undefined,
    creatures: [...s.creatures, ...added],
    combat: {
      group: 'vague-1',
      round: 1,
      order,
      initiative: Object.fromEntries(order.map((id, i) => [id, 30 - i])),
      activeId: first,
      actionsLeft: 3,
      attacksThisTurn: 0,
      targetsAttackedThisTurn: [],
      diagonalParity: 0,
      reactionAvailable: {},
      precisionUsedThisRound: {},
      demoralizeImmune: {},
      outcome: null,
      flourishUsed: false,
      acted: [first],
      minion: null,
      lastStrike: null,
      initiativeSkill: {},
    },
  };
}
