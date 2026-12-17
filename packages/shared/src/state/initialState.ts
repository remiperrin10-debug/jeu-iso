import { SHIELDS } from '../data/items.ts';
import type { CreatureTemplate } from '../data/templates.ts';
import type { Pos } from '../grid/types.ts';
import { seedState } from '../rules/dice.ts';
import { placeAround } from './formation.ts';
import type { Creature, GameState, SpellcastingState, World } from './types.ts';

/** Emplacements préparés à partir d'une liste (normaux, puis programme), plus la source divine. */
export function prepareSlots(
  t: CreatureTemplate,
  prepared: readonly string[],
): SpellcastingState['slots'] {
  const sc = t.spellcasting;
  if (!sc) return [];
  const slots: SpellcastingState['slots'] = [];
  for (let i = 0; i < sc.normalSlots; i++) {
    slots.push({ spellId: prepared[i] ?? sc.repertoire[0] ?? '', kind: 'normal', used: false });
  }
  for (let i = 0; i < (sc.curriculum?.count ?? 0); i++) {
    slots.push({
      spellId: prepared[sc.normalSlots + i] ?? sc.curriculum?.spells[0] ?? '',
      kind: 'curriculum',
      used: false,
    });
  }
  for (let i = 0; i < (sc.font?.count ?? 0); i++) {
    slots.push({ spellId: sc.font?.spellId ?? 'heal', kind: 'font', used: false });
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
  };
}

export interface InitialStateOptions {
  /** Graine des dés (1 par défaut). */
  seed?: number;
}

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
  const party = Object.values(world.templates).filter((t) => t.side === 'party');

  const enemies: Creature[] = [];
  for (const m of Object.values(world.maps)) {
    m.def.enemies.forEach((e, i) => {
      const t = world.templates[e.templateId];
      if (!t) throw new Error(`Profil inconnu : ${e.templateId}`);
      enemies.push(newCreature(t, e.id, `${t.name} ${i + 1}`, m.def.id, e.pos, e.group));
    });
  }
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
      ...party.map((t, i) => newCreature(t, t.id, t.name, mapId, spots[i] ?? spawn)),
      ...enemies,
    ],
    selectedIds: party[0] ? [party[0].id] : [],
    rng: seedState(seed),
    seed,
    combat: null,
    zones: [],
    log: [],
  };
}
