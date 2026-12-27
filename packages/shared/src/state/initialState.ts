import { isSurvivalMap } from '../maps/survivalMaps.ts';
import { ROAD_MAP } from '../road/layout.ts';
import { CONTAINER_DEFS } from '../content/containers.ts';
import { npcDef } from '../content/npcs.ts';
import { SHIELDS } from '../data/items.ts';
import { spellById, spellsOfTradition } from '../data/spells.ts';
import type { CreatureTemplate, SpellcastingProfile } from '../data/templates.ts';
import type { Pos } from '../grid/types.ts';
import { seedState } from '../rules/dice.ts';
import { placeAround } from './formation.ts';
import type {
  ContainerState,
  Creature,
  GameState,
  NpcState,
  SpellcastingState,
  World,
} from './types.ts';

/** Lot 7 : un emplacement préparable : rang et nature (normal ou programme d'école). */
export interface SlotSpec {
  rank: number;
  kind: 'normal' | 'curriculum';
}

/**
 * Lot 7 : emplacements préparables, rang par rang : les normaux, puis celui du programme
 * (magicien). C'est l'ordre de la liste des sorts préparés.
 */
export function slotLayout(sc: SpellcastingProfile): SlotSpec[] {
  const out: SlotSpec[] = [];
  sc.slotsByRank.forEach((n, i) => {
    for (let k = 0; k < n; k++) out.push({ rank: i + 1, kind: 'normal' });
    if (sc.curriculum && n > 0) out.push({ rank: i + 1, kind: 'curriculum' });
  });
  return out;
}

/** Sorts qu'on peut préparer dans un emplacement : du livre (ou du programme), de rang ≤. */
export function preparableSpells(sc: SpellcastingProfile, slot: SlotSpec): string[] {
  // Lot 10 : le prêtre prépare dans toute la liste de sa tradition.
  const list = sc.wholeList
    ? [...sc.repertoire, ...spellsOfTradition(sc.tradition).map((x) => x.id as string)].filter(
        (id, i, a) => a.indexOf(id) === i,
      )
    : sc.repertoire;
  const pool = slot.kind === 'normal' ? list : (sc.curriculum?.spells ?? []);
  return pool.filter((id) => {
    const r = spellById(id).rank;
    return r >= 1 && r <= slot.rank;
  });
}

/** Emplacements préparés à partir d'une liste (dans l'ordre de slotLayout), plus la source divine. */
export function prepareSlots(
  t: CreatureTemplate,
  prepared: readonly string[],
): SpellcastingState['slots'] {
  const sc = t.spellcasting;
  if (!sc) return [];
  // Lot 11 : lanceur spontané : des emplacements vides, le sort se choisit au lancement.
  const slots: SpellcastingState['slots'] = slotLayout(sc).map((l, i) => ({
    spellId: sc.spontaneous ? '' : (prepared[i] ?? preparableSpells(sc, l)[0] ?? ''),
    kind: l.kind,
    rank: l.rank,
    used: false,
  }));
  // Lot 11 : la source divine est au rang le plus haut des emplacements (Player Core p. 112).
  const fontRank = Math.max(1, sc.slotsByRank.length);
  for (let i = 0; i < (sc.font?.count ?? 0); i++) {
    slots.push({ spellId: sc.font?.spellId ?? 'heal', kind: 'font', rank: fontRank, used: false });
  }
  return slots;
}

function initialSpellcasting(t: CreatureTemplate): SpellcastingState | null {
  const sc = t.spellcasting;
  if (!sc) return null;
  return {
    slots: prepareSlots(t, sc.defaultPrepared),
    focusPoints: sc.focus?.points ?? 0,
    bondUsed: false,
  };
}

export function newCreature(
  t: CreatureTemplate,
  id: string,
  name: string,
  mapId: string,
  pos: Pos,
  group = '',
): Creature {
  return {
    id,
    name,
    side: t.side,
    templateId: t.id,
    mapId,
    group,
    pos: { ...pos },
    speedFeet: t.speedFeet,
    facing: 3,
    hp: t.hpMax,
    tempHp: 0,
    dying: 0,
    wounded: 0,
    frightened: 0,
    unconscious: false,
    dead: false,
    shieldRaised: false,
    shieldHp: SHIELDS[t.shieldId ?? '']?.hp ?? 0,
    shieldBroken: false,
    cover: 'none',
    raging: false,
    rageRoundsLeft: 0,
    rageTempHpUsed: false,
    preyId: null,
    reactions: { reactiveStrike: true, shieldBlock: true, reactiveShield: true, nimbleDodge: true },
    prone: false,
    asleep: false,
    shieldSpell: false,
    shieldSpellSpent: false,
    spellcasting: initialSpellcasting(t),
    bless: null,
    healersBlessingEnds: 0,
    battleMedicineFrom: [],
    persistent: [],
    halflingLuckUsed: false,
    exploration: t.defaultExploration ?? 'search',
    inventory: (t.kit?.items ?? []).map((i) => ({ ...i })),
    held: [...(t.kit?.held ?? [])],
    afflictions: [],
    restraint: null,
    // Lot 7 (survie) : ouvrages et gardes du fortin.
    ...(t.structure ? { structure: t.structure } : {}),
    // Lot 12 : une porte est ouverte au départ.
    ...(t.structure === 'door' ? { doorOpen: true } : {}),
    ...(t.npcAlly ? { npcAlly: true } : {}),
  };
}

/** Lot 5 : bourse de départ du groupe (15 po). */
export const STARTING_MONEY = 1500;

/** Personnages non joueurs et coffres de toutes les cartes, dans leur état de départ. */
export function initialWorldObjects(world: World): Pick<GameState, 'npcs' | 'containers'> {
  const npcs: NpcState[] = [];
  const containers: ContainerState[] = [];
  for (const m of Object.values(world.maps)) {
    for (const n of m.def.npcs) {
      const def = npcDef(n.id);
      npcs.push({
        id: n.id,
        mapId: m.def.id,
        pos: { ...n.pos },
        facing: 3,
        stock: (def.shop?.stock ?? []).map((i) => ({ ...i })),
      });
    }
    for (const c of m.def.containers) {
      const def = CONTAINER_DEFS[c.id];
      if (!def) throw new Error(`Conteneur inconnu : ${c.id}`);
      containers.push({
        id: c.id,
        name: def.name,
        kind: def.kind,
        mapId: m.def.id,
        pos: { ...c.pos },
        items: def.items.map((i) => ({ ...i })),
        money: def.money,
      });
    }
  }
  return { npcs, containers };
}

/**
 * Lot 5 : met à niveau un état sauvegardé avant ce lot (parties en ligne) : sacs, armes en main,
 * bourse, personnages non joueurs, coffres, quêtes et récit vides. Sans effet sur un état à jour.
 */
export function upgradeState(state: GameState, world: World): GameState {
  const partial = state as Partial<GameState> & GameState;
  if (
    partial.npcs !== undefined &&
    partial.askReactions !== undefined &&
    partial.creatures.every(
      (c) =>
        Array.isArray(c.inventory) &&
        (c.spellcasting?.slots ?? []).every((x) => typeof x.rank === 'number') &&
        Array.isArray(c.afflictions),
    )
  )
    return state;
  const objects = initialWorldObjects(world);
  return {
    ...state,
    creatures: state.creatures.map((c0) => {
      // Lot 7 : rang des emplacements (rang 1 avant ce lot), afflictions, entraves.
      const c: Creature = {
        ...c0,
        spellcasting: c0.spellcasting
          ? {
              ...c0.spellcasting,
              slots: c0.spellcasting.slots.map((x) => ({ ...x, rank: x.rank ?? 1 })),
            }
          : null,
        afflictions: c0.afflictions ?? [],
        restraint: c0.restraint ?? null,
      };
      if (Array.isArray(c.inventory)) return c;
      const t = world.templates[c.templateId];
      return {
        ...c,
        inventory: (t?.kit?.items ?? []).map((i) => ({ ...i })),
        held: [...(t?.kit?.held ?? [])],
      };
    }),
    money: partial.money ?? STARTING_MONEY,
    npcs: partial.npcs ?? objects.npcs,
    containers: partial.containers ?? objects.containers,
    quests: partial.quests ?? {},
    flags: partial.flags ?? [],
    story: partial.story ?? null,
    dialogue: partial.dialogue ?? null,
    askReactions: partial.askReactions ?? false,
    pendingReaction: partial.pendingReaction ?? null,
  };
}

export interface InitialStateOptions {
  /** Graine des dés (1 par défaut). */
  seed?: number;
  /** Demander aux joueurs avant chaque réaction (le jeu) ; non : cases de la fiche (tests). */
  askReactions?: boolean;
  /** Lot 7 : profils du groupe (mode survie) ; par défaut, les héros de la campagne. */
  party?: string[];
  /** Lot 7 : ennemis gardés (identifiants) ; par défaut, tous ceux des cartes. */
  enemies?: (id: string) => boolean;
  /** Lot 7 : cartes dont on pose les créatures ; par défaut, toutes sauf le fortin. */
  maps?: string[];
}

/** Lot 7 : la carte du mode survie, à part de la campagne. */
export const FORT_MAP = 'fortin';

/**
 * État de départ : le groupe (profils « party » du monde, dans leur ordre) placé autour du spawn,
 * le premier personnage sélectionné, et les ennemis posés sur toutes les cartes.
 */
export function createInitialState(
  world: World,
  mapId: string,
  spawnName: string,
  options: InitialStateOptions = {},
): GameState {
  const index = world.maps[mapId];
  if (!index) throw new Error(`Carte inconnue : ${mapId}.`);
  const spawn = index.def.spawns[spawnName];
  if (!spawn) throw new Error(`Spawn inconnu sur ${mapId} : ${spawnName}.`);
  // Lot 7 : groupe choisi (mode survie), sinon les héros de la campagne.
  const party = options.party
    ? options.party.map((id) => {
        const t = world.templates[id];
        if (!t) throw new Error(`Profil inconnu : ${id}`);
        return t;
      })
    : Object.values(world.templates).filter(
        (t) => t.side === 'party' && !t.summon && !t.survivalOnly,
      );

  const enemies: Creature[] = [];
  for (const m of Object.values(world.maps)) {
    if (
      options.maps
        ? !options.maps.includes(m.def.id)
        : isSurvivalMap(m.def.id) || m.def.id === ROAD_MAP
    )
      continue;
    m.def.enemies.forEach((e, i) => {
      if (options.enemies && !options.enemies(e.id)) return;
      const t = world.templates[e.templateId];
      if (!t) throw new Error(`Profil inconnu : ${e.templateId}`);
      enemies.push(newCreature(t, e.id, `${t.name} ${i + 1}`, m.def.id, e.pos, e.group));
    });
  }
  // Les cases des personnages non joueurs sont déjà infranchissables (indexation).
  const occupied = (c: Pos): boolean =>
    enemies.some(
      (e) => e.mapId === mapId && e.pos.x === c.x && e.pos.y === c.y && e.pos.layer === c.layer,
    );
  const spots = placeAround(index, spawn, party.length, occupied);
  const seed = Math.floor(options.seed ?? 1);
  return {
    rev: 0,
    mapId,
    creatures: [
      ...party.map((t, i) => newCreature(t, t.heroId ?? t.id, t.name, mapId, spots[i] ?? spawn)),
      ...enemies,
    ],
    selectedIds: party[0] ? [party[0].heroId ?? party[0].id] : [],
    rng: seedState(seed),
    seed,
    combat: null,
    zones: [],
    log: [],
    money: STARTING_MONEY,
    ...initialWorldObjects(world),
    quests: {},
    flags: [],
    story: null,
    dialogue: null,
    askReactions: options.askReactions === true,
    pendingReaction: null,
    survival: null,
    traps: [],
  };
}
