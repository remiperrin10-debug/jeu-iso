/** Terrain d'une run de survie : ouvrages, gardes et pièges de départ de la carte choisie. */
import { cleanTier } from './tiers.ts';
import type { Ctx } from '../combat/core.ts';
import { fail } from '../combat/core.ts';
import { isInert } from '../data/templates.ts';
import { toPos } from '../grid/mapIndex.ts';
import { SURVIVAL_MAPS, isSurvivalMap } from '../maps/survivalMaps.ts';
import type { SurvivalMapId } from '../maps/survivalMaps.ts';
import { ROAD_MAP } from '../road/layout.ts';
import { roadExtras } from '../road/setup.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, SurvivalSettings, Trap, World } from '../state/types.ts';
import { forgetVision } from '../vision/view.ts';

const STRUCTURE_NAMES: Readonly<Record<string, string>> = {
  palisade: 'Palissade',
  gate: 'Porte',
  barricade: 'Barricade',
};

/** En ruine : un ouvrage sur trois manque (jamais le cœur ni les gardes). */
function missing(i: number): boolean {
  return i % 3 === 1;
}

export function fieldOf(
  world: World,
  mapId: SurvivalMapId,
  settings?: SurvivalSettings,
): { creatures: Creature[]; traps: Trap[] } {
  const map = SURVIVAL_MAPS[mapId];
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte de survie absente : ${mapId}.`);
  const creatures: Creature[] = [];
  let guards = 0;
  let works = 0;
  for (const e of index.def.enemies) {
    const t = world.templates[e.templateId];
    if (!t) throw new Error(`Profil inconnu : ${e.templateId}`);
    const work = t.structure && t.structure !== 'heart' && !isInert(t.structure);
    if (work && settings?.ruined && missing(works++)) continue;
    // Une poterne ou une porte de maison garde son nom.
    const name = t.structure
      ? t.structure === 'heart'
        ? map.heartName
        : t.id === 'poterne'
          ? t.name
          : (STRUCTURE_NAMES[t.structure] ?? t.name)
      : `${t.name} ${t.npcAlly ? ++guards : ''}`.trim();
    creatures.push(newCreature(t, e.id, name, mapId, e.pos, e.group));
  }
  const traps = map.caltrops.map(([x, y], i) => ({
    id: `chausse-trappes-${i + 1}`,
    kind: 'caltrops' as const,
    mapId,
    pos: { x, y, layer: 0 as const },
  }));
  if (mapId === ROAD_MAP) creatures.push(...roadExtras(world));
  return { creatures, traps };
}

/** Avant la run (création du magicien) : on s'installe sur la carte choisie. */
export function moveToMap(ctx: Ctx, mapId: string, wanted?: SurvivalSettings): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || run.phase !== 'setup') fail('not_allowed', 'La carte se choisit avant la run.');
  if (!isSurvivalMap(mapId) && !(mapId === ROAD_MAP && s.road))
    fail('unknown_map', 'Carte de survie inconnue.');
  const index = ctx.world.maps[mapId];
  const start = index?.def.spawns['depart'];
  if (!index || !start) fail('unknown_map', 'Carte de survie absente.');
  const outdoor = SURVIVAL_MAPS[mapId].outdoor;
  const settings: SurvivalSettings = {
    light: outdoor && wanted?.light === 'day' ? 'day' : 'night',
    fog: outdoor && wanted?.fog === true,
    ruined: wanted?.ruined === true,
    ...(wanted?.challenger === true ? { challenger: true, tier: cleanTier(wanted.tier) } : {}),
  };
  const { creatures, traps } = fieldOf(ctx.world, mapId, settings);
  const hero = s.creatures.find((c) => c.id === run.heroId);
  const heart = creatures.find((c) => c.structure === 'heart');
  if (!hero || !heart) fail('not_allowed', 'Carte de survie incomplète.');
  const from = s.mapId;
  hero.mapId = mapId;
  hero.pos = toPos(start);
  s.creatures = [hero, ...creatures];
  s.traps = traps;
  s.mapId = mapId;
  run.mapId = mapId;
  run.settings = settings;
  run.heartId = heart.id;
  forgetVision(s);
  if (from !== mapId)
    ctx.events.push({
      type: 'mapChanged',
      fromMapId: from,
      toMapId: mapId,
      spawn: 'depart',
      triggeredBy: hero.id,
    });
}
