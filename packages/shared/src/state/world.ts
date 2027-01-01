import { BOSS_TEMPLATES } from '../data/bosses.ts';
import { CONTAINER_DEFS } from '../content/containers.ts';
import { NPC_DEFS } from '../content/npcs.ts';
import { STORY_JSON } from '../content/story.gen.ts';
import { BESTIARY, SURVIVAL_ELITES, SURVIVAL_WEAKS } from '../data/bestiary.ts';
import { FORT_TEMPLATES, SIEGE_TEMPLATES } from '../data/fort.ts';
import { COMPANION_TEMPLATES, FENN_LEVEL3, PREGENS } from '../data/pregens.ts';
import { ROAD_ELITES, ROAD_FOES } from '../data/roadFoes.ts';
import { QUEST_FOES } from '../data/questFoes.ts';
import { SITE_FOES } from '../data/siteFoes.ts';
import type { CreatureTemplate } from '../data/templates.ts';
import { indexMap } from '../grid/mapIndex.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { MapDef } from '../grid/types.ts';
import { BEASTBACK, ROAD_MAP, roadIndex } from '../road/layout.ts';
import type { GameState, World } from './types.ts';

export const DEFAULT_TEMPLATES: readonly CreatureTemplate[] = [
  ...PREGENS,
  FENN_LEVEL3,
  // Lot 11 : renforts du mode survie (niveaux 3 à 5).
  ...COMPANION_TEMPLATES,
  ...BESTIARY,
  ...SURVIVAL_ELITES,
  ...BOSS_TEMPLATES,
  ...SIEGE_TEMPLATES,
  ...SURVIVAL_WEAKS,
  ...FORT_TEMPLATES,
  // Rogue Riders : les humains de la route.
  ...ROAD_FOES,
  ...SITE_FOES,
  ...QUEST_FOES,
  ...ROAD_ELITES,
];

/**
 * Indexe les cartes, enregistre les profils et le récit ink, et vérifie que transitions, spawns,
 * ennemis, personnages non joueurs et coffres pointent vers des cibles existantes.
 */
export function createWorld(
  defs: readonly MapDef[],
  templateList: readonly CreatureTemplate[] = DEFAULT_TEMPLATES,
  story: string = STORY_JSON,
): World {
  const maps: Record<string, MapIndex> = {};
  for (const def of defs) {
    if (maps[def.id]) throw new Error(`Deux cartes portent l'id ${def.id}.`);
    maps[def.id] = indexMap(def);
  }
  const templates: Record<string, CreatureTemplate> = {};
  for (const t of templateList) templates[t.id] = t;
  for (const def of defs) {
    for (const t of def.transitions) {
      const target = maps[t.targetMap];
      if (!target) {
        throw new Error(
          `Carte ${def.id} : la transition ${t.id} vise la carte inconnue ${t.targetMap}.`,
        );
      }
      if (!target.def.spawns[t.targetSpawn]) {
        throw new Error(
          `Carte ${def.id} : la transition ${t.id} vise le spawn inconnu ${t.targetSpawn} de ${t.targetMap}.`,
        );
      }
    }
    for (const e of def.enemies) {
      if (!templates[e.templateId]) {
        throw new Error(
          `Carte ${def.id} : l'ennemi ${e.id} utilise le profil inconnu ${e.templateId}.`,
        );
      }
    }
    for (const n of def.npcs) {
      if (!NPC_DEFS[n.id]) throw new Error(`Carte ${def.id} : personnage inconnu ${n.id}.`);
    }
    for (const c of def.containers) {
      if (!CONTAINER_DEFS[c.id]) throw new Error(`Carte ${def.id} : conteneur inconnu ${c.id}.`);
    }
  }
  return { maps, templates, story };
}

/**
 * Lot 7, étape 3 : profils propres à une partie (le magicien créé par le joueur), ajoutés à ceux
 * du monde. Toute la logique passe par `templateOf(world, c)` : il suffit de lui donner ce monde.
 */
const merged = new WeakMap<object, { base: World; world: World }>();

type Local = Pick<GameState, 'customTemplates' | 'road'> & Partial<Pick<GameState, 'creatures'>>;

export const worldFor = (world: World, s: Local): World => withShelves(templatesFor(world, s), s);

/** Les étagères à projectiles debout : ce qu'une arme en main ne dit pas. */
const shelved = new WeakMap<World, Map<string, World>>();
const keyOf = (list: World['shelves']): string =>
  (list ?? []).map((p) => `${p.mapId}:${p.x}:${p.y}`).join(' ');
function withShelves(world: World, s: Local): World {
  if (!s.creatures) return world;
  const list = s.creatures
    .filter((c) => c.structure === 'shelf' && !c.dead)
    .map((c) => ({ mapId: c.mapId, x: c.pos.x, y: c.pos.y }));
  const key = keyOf(list);
  if (key === keyOf(world.shelves)) return world;
  const known = shelved.get(world) ?? new Map<string, World>();
  shelved.set(world, known);
  const out = known.get(key) ?? { ...world, shelves: list };
  known.set(key, out);
  return out;
}

function templatesFor(world: World, s: Local): World {
  const known = onTheRoad(world, s);
  const ct = s.customTemplates;
  if (!ct || Object.keys(ct).length === 0) return known;
  const hit = merged.get(ct);
  if (hit && hit.base === known) return hit.world;
  const out: World = { ...known, templates: { ...known.templates, ...ct } };
  merged.set(ct, { base: known, world: out });
  return out;
}

/** Rogue Riders : la carte de la route, avec les véhicules là où ils sont maintenant. */
const roads = new WeakMap<object, World>();

function onTheRoad(world: World, s: Pick<GameState, 'road'>): World {
  const base = world.maps[ROAD_MAP];
  if (!s.road || !base) return world;
  const index = roadIndex(base, s.road.vehicles, s.road.scene);
  if (index === base && world.maps[BEASTBACK]) return world;
  const hit = roads.get(index);
  if (hit && hit.templates === world.templates) return hit;
  const out: World = { ...world, maps: { ...world.maps, [ROAD_MAP]: index, [BEASTBACK]: index } };
  roads.set(index, out);
  return out;
}
