/**
 * Lancer un sort (Player Core, chapitre 7) : emplacements, focalisation, lien arcanique,
 * choix des cibles et des zones, jets d'attaque de sort, jets de sauvegarde, soins.
 * resolveSpell() sert à la fois à la résolution, à l'aperçu de l'interface et à l'IA.
 */
import { soulDamage, stoked } from './heroPowers3.ts';
import { bespell, communalHealing, explosiveArrival, sustainDread } from './feats24.ts';
import { marshalCourage } from './pathPowers.ts';
import { fearless, hasMinor, hasPact, hasRelic } from '../survival/relics.ts';
import { applyLot10Spell, dispelTargetAt, heldWeaponOf, tryCounterspell } from './spells10.ts';
import type { SpellExtra } from './spells11.ts';
import {
  addSpellStatus,
  applyLot11Spell,
  bloodMagic,
  checkComposition,
  flurryProblem,
  lingeringRounds,
} from './spells11.ts';
import { offerReroll } from './heroPoints.ts';
import { forgottenDamage } from './heroPowers.ts';
import { omenDamage } from '../survival/omens.ts';
import { hasTrait } from '../survival/heroes.ts';
import { detectionOf, knowsWhere } from '../vision/detection.ts';
import type { SpellDef } from '../data/spells.ts';
import type { CreatureTemplate } from '../data/templates.ts';
import {
  DAMAGE_TYPE_LABELS,
  TRADITION_LABELS,
  autoHeightenRank,
  heightenSteps,
  spellById,
  spellDamageAt,
  spellForm,
} from '../data/spells.ts';
import type { Pos } from '../grid/types.ts';
import { DEGREE_LABELS, degreeOf, isSuccess } from '../rules/checks.ts';
import type { Column } from '../rules/areas.ts';
import {
  burstColumns,
  burstRadiusColumns,
  coneColumns,
  columnsToCells,
  emanationColumns,
  inColumns,
  lineColumns,
} from '../rules/areas.ts';
import { itemById } from '../data/equipment.ts';
import { spellBleedAt } from '../data/spells.ts';
import type { Degree } from '../rules/checks.ts';
import { addEffect, addPersistent } from './effects.ts';
import {
  canAct,
  coverBetween,
  coverOnLine,
  distanceFeet,
  inMeleeReach,
  mapOf,
  zOf,
} from '../rules/geometry.ts';
import type {
  Creature,
  GameState,
  Intent,
  RejectReason,
  World,
  SpellcastingState,
  SpellshapeKind,
} from '../state/types.ts';
import type { Ctx, ModifierPart } from './core.ts';
import { tooFar } from './core.ts';
import { applySpell24 } from './spells24.ts';
import { raisedColumns, sustainZone, wallColumns } from './zones.ts';
import { summonCellProblem, summonChoices, summonCreature, sustainSummon } from './summons.ts';
import {
  applyDamage,
  areaCoverBonus,
  casterDcPenalty,
  countAttack,
  evaluateSpellAttack,
  face,
  fail,
  flies,
  occupant,
  getCreature,
  heal,
  log,
  logAttack,
  rollCheck,
  rollDice,
  saveParts,
  setAfflictionStage,
  setProne,
  stabilize,
  templateOf,
  tryNimbleDodge,
  tryReactiveStrikes,
  tryShieldBlock,
  passFlatCheck,
  healBarred,
  HEAL_BARRED,
  signed,
} from './core.ts';

/** Peut-il drainer son objet lié pour un sort de ce rang (second drain : Conservation du lien) ? */
function bondReady(st: SpellcastingState, rank: number): boolean {
  return !st.bondUsed || rank <= (st.bondExtra?.maxRank ?? 0);
}

export type SpellSource = 'cantrip' | 'focus' | 'slot' | 'bond';

export interface SpellAvailability {
  source: SpellSource | null;
  reason?: string;
}

/**
 * D'où viendrait ce sort s'il était lancé maintenant (tour de magie, focalisation, emplacement…).
 * Lot 7 : `rank` : emplacement de ce rang seulement.
 */
export function spellAvailability(
  world: World,
  c: Creature,
  spellId: string,
  rank?: number,
): SpellAvailability {
  const sc = templateOf(world, c).spellcasting;
  const st = c.spellcasting;
  if (!sc || !st) return { source: null, reason: `${c.name} ne lance pas de sorts.` };
  if (sc.cantrips.includes(spellId)) return { source: 'cantrip' };
  if (sc.focus?.spells.includes(spellId)) {
    return st.focusPoints > 0
      ? { source: 'focus' }
      : { source: null, reason: 'Plus de point de focalisation.' };
  }
  // Lot 11 : lanceur spontané : un emplacement libre d'un rang permis pour ce sort.
  if (sc.spontaneous) {
    if (!sc.repertoire.includes(spellId))
      return { source: null, reason: 'Sort absent du répertoire.' };
    const free = st.slots.some(
      (x) =>
        x.kind === 'normal' &&
        !x.used &&
        (rank === undefined || x.rank === rank) &&
        spontaneousRankAllowed(sc, spellId, x.rank),
    );
    if (free) return { source: 'slot' };
    return {
      source: null,
      reason:
        rank !== undefined
          ? `Plus d’emplacement de rang ${rank} pour ${spellById(spellId).name}.`
          : 'Plus d’emplacement pour ce sort.',
    };
  }
  const prepared = st.slots.filter(
    (x) => x.spellId === spellId && (rank === undefined || x.rank === rank),
  );
  if (prepared.some((x) => !x.used)) return { source: 'slot' };
  if (sc.bondedItem && prepared.some((x) => bondReady(st, x.rank))) return { source: 'bond' };
  if (prepared.length > 0)
    return { source: null, reason: 'Tous les emplacements de ce sort sont dépensés.' };
  return { source: null, reason: 'Sort non préparé.' };
}

/** Sorts que la créature connaît pour la barre d'actions : tours de magie, focalisation, préparés. */
export function knownSpells(world: World, c: Creature): string[] {
  const sc = templateOf(world, c).spellcasting;
  if (!sc || !c.spellcasting) return [];
  const out: string[] = [];
  const add = (id: string): void => {
    if (!out.includes(id)) out.push(id);
  };
  sc.cantrips.forEach(add);
  sc.focus?.spells.forEach(add);
  // Lot 11 : un lanceur spontané connaît tout son répertoire (rangs 1 et plus).
  if (sc.spontaneous) sc.repertoire.forEach(add);
  else c.spellcasting.slots.forEach((x) => add(x.spellId));
  return out;
}

/**
 * Lot 11 : un lanceur spontané lance un sort de son répertoire à son rang ; plus haut seulement
 * s'il est emblématique (Player Core p. 98 et Player Core 2 p. 146 : sorts emblématiques).
 */
export function spontaneousRankAllowed(
  sc: NonNullable<CreatureTemplate['spellcasting']>,
  spellId: string,
  rank: number,
): boolean {
  if (!sc.spontaneous || !sc.repertoire.includes(spellId)) return false;
  const base = spellById(spellId).rank;
  if (base < 1) return false;
  return rank === base || (rank > base && sc.spontaneous.signature.includes(spellId));
}

/**
 * Lot 7 : rangs auxquels ce sort peut être lancé maintenant (emplacements préparés non dépensés),
 * du plus bas au plus haut. Tour de magie ou focalisation : le rang automatique.
 */
export function castableRanks(world: World, c: Creature, spellId: string): number[] {
  const t = templateOf(world, c);
  const sc = t.spellcasting;
  const st = c.spellcasting;
  if (!sc || !st) return [];
  if (sc.cantrips.includes(spellId) || sc.focus?.spells.includes(spellId))
    return [autoHeightenRank(t.level)];
  if (sc.spontaneous)
    return st.slots
      .filter((x) => x.kind === 'normal' && !x.used && spontaneousRankAllowed(sc, spellId, x.rank))
      .map((x) => x.rank)
      .filter((r, i, a) => a.indexOf(r) === i)
      .sort((a, b) => a - b);
  const ranks = st.slots
    .filter((x) => x.spellId === spellId && !x.used)
    .map((x) => x.rank)
    .filter((r, i, a) => a.indexOf(r) === i)
    .sort((a, b) => a - b);
  if (ranks.length > 0) return ranks;
  // Lien arcanique : relance au rang d'un emplacement déjà dépensé.
  const used = st.slots
    .filter((x) => x.spellId === spellId && bondReady(st, x.rank))
    .map((x) => x.rank);
  if (used.length > 0 && sc.bondedItem) return [Math.max(...used)];
  return [];
}

/** Lot 7 : rang effectif d'un lancement (celui demandé s'il est possible, sinon le plus bas). */
export function castRank(
  world: World,
  c: Creature,
  spellId: string,
  wanted?: number,
): number | null {
  const ranks = castableRanks(world, c, spellId);
  if (wanted === undefined) return ranks[0] ?? null;
  return ranks.includes(wanted) ? wanted : null;
}

export interface SpellResolution {
  ok: boolean;
  reason?: string;
  reasonCode?: RejectReason;
  spell: SpellDef;
  /** Créatures touchées (cibles ou créatures dans la zone). */
  targets: Creature[];
  /** Cases de la zone, pour l'affichage (vide pour un sort à cible). */
  cells: Pos[];
  /** Colonnes de la zone. */
  columns: Column[];
  /** DD des sorts du lanceur (effrayé compris). */
  dc: number;
  /** Lot 7, étape 3 : portée effective (contact : distance de la cible ; Allonge de sort : +30). */
  range: number;
  /** Case visée (sorts de zone). */
  point?: Pos;
  /** Lot 7, étape 3 : métamagie appliquée à ce lancement. */
  shaped: 'reach' | 'widen' | null;
}

/** Rang d'emplacement le plus haut du lanceur. */
function topRank(world: World, c: Creature): number {
  return templateOf(world, c).spellcasting?.slotsByRank.length ?? 0;
}

/** Incantation accélérée : un tour de magie, ou un sort deux rangs sous le plus haut. */
export function quickenable(world: World, c: Creature, spell: SpellDef, rank: number): boolean {
  return !spell.focus && (spell.rank === 0 || rank <= topRank(world, c) - 2);
}

/** Actions dépensées : une de moins (minimum 1) avec Incantation accélérée. */
export function castCost(
  world: World,
  c: Creature,
  spell: SpellDef,
  actions: number,
  rank?: number,
): number {
  // Relique « Premier verbe » : le premier sort du tour coûte une action de moins.
  if (c.firstWord && actions > 1) return Math.max(1, actions - 1);
  return c.spellshape === 'quicken' && quickenable(world, c, spell, rank ?? spell.rank)
    ? Math.max(1, actions - 1)
    : actions;
}

/** Lot 7, étape 3 : créature vivante (le vide ne touche ni morts-vivants ni objets). */
export function isLiving(world: World, c: Creature): boolean {
  if (c.structure) return false;
  const traits = templateOf(world, c).traits ?? [];
  return !traits.includes('undead') && !traits.includes('construct');
}

/** Lot 7, étape 3 : le sort a-t-il une portée (Allonge de sort) ? */
export function spellHasRange(spell: SpellDef): boolean {
  if (spell.touch) return true;
  return (
    spell.range > 0 &&
    ['enemy', 'ally', 'dying', 'mySummon', 'burst', 'burst2x2'].includes(spell.targeting)
  );
}

/** Lot 7, étape 3 : zone élargissable (Élargissement de sort) : sans durée, assez grande. */
export function spellWidenable(spell: SpellDef): boolean {
  if (spell.durationRounds || spell.sustained) return false;
  if (spell.targeting === 'burst') return (spell.areaFeet ?? 0) >= 10;
  return spell.targeting === 'cone' || spell.targeting === 'line';
}

/** Lot 7, étape 3 : taille de zone après Élargissement de sort (Player Core p. 211). */
export function widenedFeet(spell: SpellDef, feet: number, widen: boolean): number {
  if (!widen || !spellWidenable(spell)) return feet;
  if (spell.targeting === 'burst') return feet + 5;
  return feet <= 15 ? feet + 5 : feet + 10;
}

export function spellDc(world: World, c: Creature): number {
  return (templateOf(world, c).spellcasting?.dc ?? 10) - casterDcPenalty(c);
}

/**
 * Valide un sort et détermine ce qu'il touche, sans lancer de dé.
 * `checkResources` : vérifier les actions et les emplacements (faux pour l'aperçu d'une zone).
 */
/**
 * Dégâts d'un sort tels qu'ils tomberont, bonus compris (« 4d6 +1 (Brûle-le !) feu ») : le même
 * texte pour l'infobulle, le bandeau de visée et la fiche. Vide si le sort ne blesse pas.
 */
export function spellDamageText(
  s: GameState,
  world: World,
  caster: Creature,
  spell0: SpellDef,
  rank: number,
): string {
  const spell = empowered(s, caster, spell0);
  const d = spellDamageAt(spell, rank);
  if (!d) return '';
  // Imposition des mains : pas de dé, des PV rendus.
  if (d.count === 0) return `rend ${d.flat ?? 0} PV`;
  const fire = d.type === 'fire';
  const burn =
    fire && templateOf(world, caster).abilities.burnIt ? Math.max(1, Math.floor(rank / 2)) : 0;
  const ember = fire && caster.side === 'party' && hasRelic(s, 'braise');
  return `${d.count}d${d.sides}${d.flat ? `+${d.flat}` : ''}${burn ? ` +${burn} (Brûle-le !)` : ''}${ember ? ' +3 (Cœur de braise)' : ''} ${DAMAGE_TYPE_LABELS[d.type] ?? d.type}`;
}

/**
 * Survie : ce que pactes et reliques ajoutent aux dégâts d'un sort du magicien (Encre de sang,
 * Couronne d'avarice, Dent d'étincelle). Le même sort sert à l'aperçu et au lancer.
 */
export function empowered(s: GameState, caster: Creature, spell: SpellDef): SpellDef {
  if (!spell.damage || caster.id !== s.survival?.heroId) return spell;
  // Projectile magique : un bonus par projectile serait trop fort.
  const each = spell.id !== 'forceBarrage';
  const die = hasPact(s, 'encre') && each ? 1 : 0;
  const flat =
    forgottenDamage(s) +
    omenDamage(s) +
    soulDamage(s, true) +
    stoked(s, spell.damage.type === 'fire') +
    (hasRelic(s, 'avarice') ? Math.min(5, Math.floor(s.money / 4000)) : 0) +
    (hasMinor(s, 'dent') && spell.rank === 0 ? 2 : 0);
  if (die + flat === 0) return spell;
  return {
    ...spell,
    damage: {
      ...spell.damage,
      count: spell.damage.count + die,
      flat: (spell.damage.flat ?? 0) + (each ? flat : Math.min(1, flat)),
    },
  };
}

/** Dégâts moyens d'un sort, bonus de don et de relique compris (aperçu). */
export function spellAverage(
  s: GameState,
  world: World,
  caster: Creature,
  spell0: SpellDef,
  rank: number,
): number {
  const spell = empowered(s, caster, spell0);
  const d = spellDamageAt(spell, rank);
  if (!d) return 0;
  const fire = d.type === 'fire';
  const burn =
    fire && templateOf(world, caster).abilities.burnIt ? Math.max(1, Math.floor(rank / 2)) : 0;
  const ember = fire && caster.side === 'party' && hasRelic(s, 'braise') ? 3 : 0;
  return (d.count * (d.sides + 1)) / 2 + (d.flat ?? 0) + burn + ember;
}

/** Portée réelle d'un sort : Allonge de sort et relique « Œil de faucon » comprises. */
export function spellRangeOf(s: GameState, caster: Creature, spell: SpellDef): number {
  const reach = caster.spellshape === 'reach' && spellHasRange(spell);
  if (spell.touch) return reach ? 30 : 0;
  const eagle =
    caster.id === s.survival?.heroId && spellHasRange(spell)
      ? (hasRelic(s, 'faucon') ? 30 : 0) + (hasTrait(s, 'voix') ? 30 : 0)
      : 0;
  return spell.range + (reach ? 30 : 0) + eagle;
}

/** Projectile magique : projectiles par action, un de plus par action tous les deux rangs. */
export function barrageShards(spell: SpellDef, rank: number, actions: number): number {
  return actions * (1 + (spell.heighten?.shards ?? 0) * heightenSteps(spell, rank));
}

export function resolveSpell(
  s: GameState,
  world: World,
  caster: Creature,
  spellId: string,
  actions: number,
  targetIds: readonly string[] = [],
  point?: Pos,
  checkResources = true,
  rank?: number,
  /** Lot 7, étape 3 : lancé depuis un parchemin ou une baguette (pas d'emplacement). */
  fromItem = false,
  /** Mur tourné d'un quart de tour. */
  turned = false,
): SpellResolution {
  const spell = spellForm(spellById(spellId), actions);
  const shape = caster.spellshape ?? null;
  const reach = shape === 'reach' && spellHasRange(spell);
  const widen = shape === 'widen' && spellWidenable(spell);
  const range = spellRangeOf(s, caster, spell);
  const base: SpellResolution = {
    ok: false,
    spell,
    targets: [],
    cells: [],
    columns: [],
    dc: spellDc(world, caster),
    range,
    shaped: reach ? 'reach' : widen ? 'widen' : null,
  };
  const no = (reasonCode: RejectReason, reason: string): SpellResolution => ({
    ...base,
    reason,
    reasonCode,
  });
  const index = mapOf(world, caster);
  if (!spell.actions.includes(actions))
    return no('not_allowed', `${spell.name} ne se lance pas en ${actions} action(s).`);
  // Lot 9 : entravé : pas d'action de manipulation.
  if (spell.manipulate && caster.restraint?.kind === 'restrained')
    return no(
      'not_allowed',
      `${caster.name} est entravé : impossible de faire les gestes du sort.`,
    );
  if (checkResources) {
    const combat = s.combat;
    const cost = castCost(world, caster, spell, actions, rank);
    if (combat && combat.actionsLeft < cost)
      return no('no_actions_left', `Il faut ${cost} action(s).`);
    if (!fromItem) {
      const av = spellAvailability(world, caster, spellId);
      if (!av.source) return no('not_allowed', av.reason ?? 'Sort indisponible.');
      if (rank !== undefined && castRank(world, caster, spellId, rank) === null)
        return no('not_allowed', `Aucun emplacement de rang ${rank} pour ${spell.name}.`);
    }
  }
  // Lot 7 : convocation : une case libre à 30 ft.
  if (spell.targeting === 'summon') {
    const problem = summonCellProblem(s, world, caster, spell, point);
    if (problem) return no('invalid_target', problem);
    return { ...base, ok: true, cells: point ? [point] : [] };
  }
  if (caster.raging && spell.concentrate)
    return no('not_allowed', 'Pas d’action de concentration pendant la rage.');
  if (spellId === 'shield') {
    if (caster.shieldSpellSpent)
      return no(
        'not_allowed',
        'Le Bouclier a déjà bloqué : plus de Bouclier pour cette rencontre.',
      );
    if (caster.shieldSpell) return no('not_allowed', 'Le Bouclier est déjà actif.');
  }

  if (spellId === 'spiritShields' && (caster.shieldBroken || !templateOf(world, caster).shieldId))
    return no('not_allowed', 'Il faut un bouclier en état.');

  // Lot 7 : les sorts visent des créatures : les ouvrages du fortin n'en sont pas (objets).
  const living = s.creatures.filter((c) => c.mapId === caster.mapId && !c.dead && !c.structure);
  const lineOk = (t: Creature): boolean =>
    t.id === caster.id || coverBetween(s, world, caster, t) !== 'blocked';

  // Sorts de zone
  let columns: Column[] | null = null;
  let originForCover: { pos: Pos; z: number } | null = null;
  if (spell.targeting === 'cone') {
    if (!point) return no('invalid_target', 'Choisissez une direction.');
    columns = coneColumns(caster.pos, point, widenedFeet(spell, spell.range, widen));
    if (columns.length === 0) return no('invalid_target', 'Choisissez une direction.');
    originForCover = { pos: caster.pos, z: zOf(world, caster) };
  } else if (spell.targeting === 'line') {
    // Lot 7, étape 3 : ligne (Vrilles sinistres) depuis le lanceur, vers la case visée.
    if (!point) return no('invalid_target', 'Choisissez une direction.');
    columns = lineColumns(caster.pos, point, widenedFeet(spell, spell.areaFeet ?? 30, widen));
    if (columns.length === 0) return no('invalid_target', 'Choisissez une direction.');
    originForCover = { pos: caster.pos, z: zOf(world, caster) };
  } else if (spell.targeting === 'burst') {
    // Lot 7, étape 3 : explosion centrée sur le coin sud-est de la case visée (Boule de feu).
    if (!point) return no('invalid_target', 'Choisissez où lancer le sort.');
    if (distanceFeet(caster.pos, point) > range)
      return no('out_of_range', tooFar('Ce point', distanceFeet(caster.pos, point), range));
    const cell = index.cellsAt(point.x, point.y)[0];
    if (!cell) return no('invalid_target', 'Case hors de la carte.');
    const pointPos = { x: point.x, y: point.y, layer: cell.layer };
    if (
      coverOnLine(s, world, caster.mapId, caster.pos, zOf(world, caster), pointPos, cell.z, [
        caster.id,
      ]) === 'blocked'
    )
      return no('no_line_of_sight', 'Pas de ligne d’effet vers ce point.');
    columns = burstRadiusColumns(point, widenedFeet(spell, spell.areaFeet ?? 20, widen));
    originForCover = { pos: pointPos, z: cell.z };
  } else if (spell.targeting === 'wall') {
    if (!point) return no('invalid_target', 'Choisissez par où passe le mur.');
    if (distanceFeet(caster.pos, point) > range)
      return no('out_of_range', tooFar('Cette case', distanceFeet(caster.pos, point), range));
    if (point.x === caster.pos.x && point.y === caster.pos.y)
      return no('invalid_target', 'Le mur ne peut pas passer par votre case.');
    const cell = index.cellsAt(point.x, point.y)[0];
    if (!cell) return no('invalid_target', 'Case hors de la carte.');
    const pointPos = { x: point.x, y: point.y, layer: cell.layer };
    if (
      coverOnLine(s, world, caster.mapId, caster.pos, zOf(world, caster), pointPos, cell.z, [
        caster.id,
      ]) === 'blocked'
    )
      return no('no_line_of_sight', 'Pas de ligne d’effet vers cette case.');
    const raised = raisedColumns(
      s,
      world,
      caster.mapId,
      wallColumns(caster.pos, point, (spell.areaFeet ?? 60) / 5, turned),
      spellId !== 'wallOfFire',
    );
    if (raised.length === 0) return no('invalid_target', 'Pas la place de dresser un mur ici.');
    return {
      ...base,
      ok: true,
      point: pointPos,
      targets: [],
      columns: raised,
      cells: columnsToCells(index, raised),
    };
  } else if (spell.targeting === 'point') {
    // Lot 8 : Lumière : une case à portée, en ligne d'effet.
    if (!point) return no('invalid_target', 'Choisissez une case.');
    if (distanceFeet(caster.pos, point) > range)
      return no('out_of_range', tooFar('Cette case', distanceFeet(caster.pos, point), range));
    const cell = index.cellsAt(point.x, point.y)[0];
    if (!cell) return no('invalid_target', 'Case hors de la carte.');
    const pointPos = { x: point.x, y: point.y, layer: cell.layer };
    if (
      (point.x !== caster.pos.x || point.y !== caster.pos.y) &&
      coverOnLine(s, world, caster.mapId, caster.pos, zOf(world, caster), pointPos, cell.z, [
        caster.id,
      ]) === 'blocked'
    )
      return no('no_line_of_sight', 'Pas de ligne d’effet vers cette case.');
    if (
      spellId === 'translocate' &&
      (!cell.walkable || occupant(s, caster.mapId, pointPos, caster.id))
    )
      return no('invalid_target', 'Il faut une case libre et praticable.');
    columns = [{ x: point.x, y: point.y }];
    originForCover = { pos: pointPos, z: cell.z };
  } else if (spell.targeting === 'burst2x2') {
    if (!point) return no('invalid_target', 'Choisissez où lancer le sort.');
    columns = burstColumns(point);
    const near = columns.reduce(
      (best, col) => Math.min(best, distanceFeet(caster.pos, { ...col, layer: 0 })),
      Infinity,
    );
    if (near > range) return no('out_of_range', tooFar('Ce point', near, range));
    const cell = index.cellsAt(point.x, point.y)[0];
    const z = cell?.z ?? 0;
    const visible = columns.some((col) => {
      const c = index.cellsAt(col.x, col.y)[0];
      return (
        !!c &&
        coverOnLine(
          s,
          world,
          caster.mapId,
          caster.pos,
          zOf(world, caster),
          { ...col, layer: c.layer },
          c.z,
          [caster.id],
        ) !== 'blocked'
      );
    });
    if (!visible) return no('no_line_of_sight', 'Pas de ligne d’effet vers la zone.');
    originForCover = { pos: { x: point.x, y: point.y, layer: cell?.layer ?? 0 }, z };
  } else if (spell.targeting === 'emanation' || (spellId === 'heal' && actions === 3)) {
    const radius = spellId === 'heal' ? 30 : spell.range;
    columns = emanationColumns(caster.pos, radius);
    originForCover = { pos: caster.pos, z: zOf(world, caster) };
  }

  if (columns) {
    const cols = columns;
    const origin = originForCover;
    let targets = living.filter((c) => inColumns(cols, c.pos));
    if (origin) {
      targets = targets.filter(
        (t) =>
          t.id === caster.id ||
          coverOnLine(s, world, caster.mapId, origin.pos, origin.z, t.pos, zOf(world, t), [
            t.id,
          ]) !== 'blocked',
      );
    }
    if (spellId === 'bless') targets = targets.filter((t) => t.side === caster.side);
    if (spell.livingOnly) targets = targets.filter((t) => isLiving(world, t));
    if (HEALS.has(spellId) && healBarred(s, caster)) return no('not_allowed', HEAL_BARRED);
    // Lot 10, étape 2 : Dissipation de la magie : il faut un effet de sort sur la case.
    const col0 = cols[0];
    if (spellId === 'dispelMagic' && (!col0 || !dispelTargetAt(s, world, caster, col0)))
      return no('invalid_target', 'Aucun effet de sort à dissiper sur cette case.');
    if (spellId === 'grease') {
      // Graisse ne couvre que le sol praticable.
      columns = cols.filter((col) => index.cellsAt(col.x, col.y).some((c) => c.walkable));
    }
    return {
      ...base,
      ok: true,
      ...(point ? { point } : {}),
      targets,
      columns,
      cells: columnsToCells(index, columns),
    };
  }

  // Sorts à cible
  if (spell.targeting === 'self') {
    // Lot 10 : immunité temporaire (Frappe assurée : une fois par combat).
    if (spell.oncePerCombat && (caster.spellImmunities ?? []).includes(spellId))
      return no('not_allowed', `${spell.name} a déjà servi pendant ce combat.`);
    return { ...base, ok: true, targets: [caster] };
  }
  // Projectile magique : chaque projectile a sa cible, la même si on veut.
  const maxTargets =
    spellId === 'forceBarrage'
      ? barrageShards(spell, rank ?? castRank(world, caster, spellId) ?? spell.rank, actions)
      : (spell.maxTargets ?? 1);
  if (targetIds.length === 0) return no('invalid_target', 'Choisissez une cible.');
  if (spell.flyingOnly) {
    const t = s.creatures.find((c) => c.id === targetIds[0]);
    if (!t || !flies(world, t)) return no('invalid_target', 'Seulement une créature qui vole.');
  }
  if (targetIds.length > maxTargets) return no('invalid_target', 'Trop de cibles.');
  if (spellId !== 'forceBarrage' && new Set(targetIds).size !== targetIds.length)
    return no('invalid_target', 'Cibles en double.');
  const targets: Creature[] = [];
  for (const id of targetIds) {
    const t = s.creatures.find((c) => c.id === id);
    if (!t || t.dead || t.mapId !== caster.mapId) return no('invalid_target', 'Cible invalide.');
    // Le baril incendiaire s'allume d'un sort de dégâts, pas du poison ni de la peur.
    const lights =
      t.structure === 'barrel' &&
      spell.targeting === 'enemy' &&
      !!spell.damage &&
      !NOT_FOR_OBJECTS.has(spell.damage.type);
    if (t.structure && !lights)
      return no('invalid_target', `${t.name} est un objet : ce sort vise des créatures.`);
    // Lot 3 : un sort offensif peut viser un allié, un soin un ennemi ; seul soi-même est exclu
    // des sorts offensifs.
    if (spell.targeting === 'enemy' && t.id === caster.id)
      return no('invalid_target', `${spell.name} ne se lance pas sur soi-même.`);
    if (spell.targeting === 'dying' && t.dying === 0)
      return no('invalid_target', `${t.name} n’est pas mourant.`);
    if (HEALS.has(spellId) && healBarred(s, t)) return no('invalid_target', HEAL_BARRED);
    if (spell.livingOnly && !isLiving(world, t))
      return no('invalid_target', `${spell.name} ne touche que les créatures vivantes.`);
    // Lot 10 : Fouet de vitalité ne vise que les morts-vivants.
    if (spell.undeadOnly && !(templateOf(world, t).traits ?? []).includes('undead'))
      return no('invalid_target', `${spell.name} ne touche que les morts-vivants.`);
    // Lot 10 : immunité temporaire (Assistance divine, Cécité).
    if (spell.oncePerCombat && (t.spellImmunities ?? []).includes(spellId))
      return no('invalid_target', `${t.name} est déjà passé par ${spell.name} pendant ce combat.`);
    // Lot 10, étape 2 : Vision dans le noir : sur soi seulement avant le rang 3.
    if (spell.othersFromRank && t.id !== caster.id && (rank ?? spell.rank) < spell.othersFromRank)
      return no(
        'invalid_target',
        `Au rang ${rank ?? spell.rank}, ${spell.name} ne vise que le lanceur (allié : rang ${spell.othersFromRank}).`,
      );
    // Lot 10 : Arme runique : il faut une arme en main.
    if (spellId === 'runicWeapon' && !heldWeaponOf(t))
      return no('invalid_target', `${t.name} n’a pas d’arme en main.`);
    if (spell.targeting === 'mySummon' && t.summon?.casterId !== caster.id)
      return no('invalid_target', `${spell.name} vise une créature que vous avez convoquée.`);
    // Portée : Guérison à 1 action = contact ; sorts de contact (sauf Allonge de sort).
    if (spell.touch && !reach) {
      // Lot 10 : un sort de contact peut se lancer sur soi-même.
      if (t.id !== caster.id && !inMeleeReach(world, caster, t))
        return no('out_of_range', `${spell.name} : il faut toucher la cible (case voisine).`);
    } else if (spellId === 'heal' && actions === 1) {
      if (t.id !== caster.id && !inMeleeReach(world, caster, t))
        return no('out_of_range', 'Guérison à 1 action : il faut toucher la cible (case voisine).');
    } else if (distanceFeet(caster.pos, t.pos) > range) {
      return no('out_of_range', tooFar(t.name, distanceFeet(caster.pos, t.pos), range));
    }
    if (!lineOk(t)) return no('no_line_of_sight', `Pas de ligne d’effet vers ${t.name}.`);
    // Lot 8, étape 2 : on ne vise pas une créature dont on ignore la case.
    if (!knowsWhere(detectionOf(s, world, caster, t)))
      return no('invalid_target', 'Cible introuvable : sa case est inconnue (non détectée).');
    if (spellId === 'healersBlessing' && t.side !== caster.side)
      return no('invalid_target', 'Bénédiction du guérisseur : cible consentante (un allié).');
    targets.push(t);
  }
  // Lot 11 : Volée de griffes : deux cibles proches l'une de l'autre.
  if (spellId === 'flurryOfClaws') {
    const problem = flurryProblem(targets);
    if (problem) return no('invalid_target', problem);
  }
  const first = targets[0];
  const touchRange = spell.touch && !reach && first ? distanceFeet(caster.pos, first.pos) : range;
  return { ...base, ok: true, targets, range: touchRange };
}

/** Sorts qui ne font que soigner : refusés sur l'équipe en Challenger, avant d'être payés. */
export const HEALS = new Set<string>(['heal', 'layOnHands', 'soothe']);

/** Dégâts sans effet sur un objet. */
const NOT_FOR_OBJECTS = new Set<string>(['poison', 'mental', 'void', 'vitality', 'bleed']);

export function basicSaveFactor(degree: string): number {
  if (degree === 'critSuccess') return 0;
  if (degree === 'success') return 0.5;
  if (degree === 'critFailure') return 2;
  return 1;
}

/** Dépense la ressource du sort (emplacement, point de focalisation ou lien arcanique). */
function spendResource(ctx: Ctx, c: Creature, spellId: string, rank: number): string {
  const av = spellAvailability(ctx.world, c, spellId, rank);
  const any = av.source ? av : spellAvailability(ctx.world, c, spellId);
  const st = c.spellcasting;
  if (!any.source || !st) fail('not_allowed', any.reason ?? 'Sort indisponible.');
  if (any.source === 'focus') {
    st.focusPoints -= 1;
    return 'point de focalisation';
  }
  // Relique « Grimoire sans fin » : le premier sort préparé de la vague est gratuit.
  const run = ctx.s.survival;
  if (
    any.source === 'slot' &&
    ctx.s.combat &&
    c.id === run?.heroId &&
    !run.grimoireUsed &&
    hasRelic(ctx.s, 'grimoire')
  ) {
    run.grimoireUsed = true;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Grimoire sans fin' });
    return 'Grimoire sans fin : emplacement conservé';
  }
  // Relique « Métronome » : un sort préparé sur trois est gratuit.
  if (
    any.source === 'slot' &&
    ctx.s.combat &&
    run &&
    c.id === run.heroId &&
    hasRelic(ctx.s, 'metronome')
  ) {
    run.beat = (run.beat ?? 0) + 1;
    if (run.beat % 3 === 0) {
      ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Métronome' });
      return 'Métronome : conservé';
    }
  }
  if (any.source === 'slot' && templateOf(ctx.world, c).spellcasting?.spontaneous) {
    // Lot 11 : lanceur spontané : un emplacement libre de ce rang.
    const slot = st.slots.find((x) => x.kind === 'normal' && !x.used && x.rank === rank);
    if (slot) slot.used = true;
    return `emplacement de rang ${rank}`;
  }
  if (any.source === 'slot') {
    // Les emplacements de source divine d'abord (ils ne servent qu'à Guérison).
    const slot =
      st.slots.find(
        (x) => x.spellId === spellId && !x.used && x.kind === 'font' && x.rank === rank,
      ) ?? st.slots.find((x) => x.spellId === spellId && !x.used && x.rank === rank);
    if (slot) slot.used = true;
    return `emplacement de rang ${rank}`;
  }
  if (any.source === 'bond') {
    if (st.bondUsed) delete st.bondExtra;
    st.bondUsed = true;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Drainer l’objet lié' });
    log(
      ctx,
      'reaction',
      `${c.name} draine son objet lié pour relancer ${spellById(spellId).name}.`,
    );
    // Lot 7, étape 3 : Focalisation liée : un sort du programme rend 1 point de focalisation.
    const t = templateOf(ctx.world, c);
    const max = t.spellcasting?.focus?.points ?? 0;
    if (
      t.abilities.linkedFocus &&
      t.spellcasting?.curriculum?.spells.includes(spellId) &&
      st.focusPoints < max
    ) {
      st.focusPoints += 1;
      log(ctx, 'reaction', `Focalisation liée : ${c.name} regagne 1 point de focalisation.`);
    }
    return 'objet lié';
  }
  return 'tour de magie';
}

/**
 * Lot 8 : Lumière se lance aussi en exploration (hors combat, sans compter les actions) :
 * c'est un tour de magie qui dure jusqu'aux prochains préparatifs quotidiens.
 */
function castLightOutsideCombat(ctx: Ctx, intent: Extract<Intent, { type: 'castSpell' }>): void {
  const caster = getCreature(ctx.s, intent.creatureId);
  if (caster.side !== 'party') fail('not_allowed', 'Sort impossible.');
  if (!canAct(caster)) fail('not_allowed', `${caster.name} ne peut pas agir.`);
  const rank = castRank(ctx.world, caster, intent.spellId, intent.rank);
  if (rank === null)
    fail(
      'not_allowed',
      spellAvailability(ctx.world, caster, intent.spellId).reason ?? 'Sort indisponible.',
    );
  const r = resolveSpell(
    ctx.s,
    ctx.world,
    caster,
    intent.spellId,
    intent.actions,
    intent.targetIds ?? [],
    intent.point,
    true,
    rank,
  );
  if (!r.ok) fail(r.reasonCode ?? 'not_allowed', r.reason ?? 'Sort impossible.');
  if (intent.point) face(caster, intent.point);
  ctx.events.push({
    type: 'spellCast',
    creatureId: caster.id,
    spellId: r.spell.id,
    cells: r.cells,
    targetIds: r.targets.map((t) => t.id),
  });
  log(ctx, 'info', `${caster.name} lance ${r.spell.name} — tour de magie.`);
  applyStage3Spell(ctx, caster, r.spell, r.targets, r, rank);
}

/** Lot 8, étape 2 : sorts de zone (pas de test nu contre une créature masquée ou cachée). */
const AREA_TARGETING = new Set<string>([
  'cone',
  'burst2x2',
  'emanation',
  'line',
  'burst',
  'point',
  'wall',
  'summon',
]);

const FROST_LABEL = 'Dent de givre (−10 ft)';

export function castSpell(ctx: Ctx, intent: Extract<Intent, { type: 'castSpell' }>): void {
  const combat = ctx.s.combat;
  if ((!combat || combat.outcome) && intent.spellId === 'light')
    return castLightOutsideCombat(ctx, intent);
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const caster = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== caster.id)
    fail('not_your_turn', `Ce n’est pas le tour de ${caster.name}.`);
  if (!canAct(caster)) fail('not_allowed', `${caster.name} ne peut pas agir.`);
  // Lot 7, étape 3 : parchemin ou baguette du sac.
  const item = intent.itemId ? itemSpellSource(ctx, caster, intent.itemId, intent.spellId) : null;
  const rank = item ? item.rank : castRank(ctx.world, caster, intent.spellId, intent.rank);
  if (rank === null)
    fail(
      'not_allowed',
      intent.rank !== undefined
        ? `Aucun emplacement de rang ${intent.rank} pour ce sort.`
        : (spellAvailability(ctx.world, caster, intent.spellId).reason ?? 'Sort indisponible.'),
    );
  const r = resolveSpell(
    ctx.s,
    ctx.world,
    caster,
    intent.spellId,
    intent.actions,
    intent.targetIds ?? [],
    intent.point,
    true,
    rank,
    !!item,
    !!intent.turned,
  );
  if (!r.ok) fail(r.reasonCode ?? 'not_allowed', r.reason ?? 'Sort impossible.');
  const spell = empowered(ctx.s, caster, r.spell);
  if (spell.reaction) fail('not_allowed', `${spell.name} est une réaction.`);
  // Lot 7 : la créature convoquée doit être permise à ce rang (vérifié avant de rien dépenser).
  if (spell.summon && !summonChoices(spell, rank).some((t) => t.id === intent.summonId))
    fail('invalid_target', `Choisissez une créature convocable au rang ${rank}.`);
  // Lot 11 : une composition par tour ; Composition persistante possible.
  checkComposition(ctx, caster, spell, !!intent.lingering);
  const resource = item ? spendItem(ctx, caster, item) : spendResource(ctx, caster, spell.id, rank);
  const cost = castCost(ctx.world, caster, spell, intent.actions, rank);
  combat.actionsLeft -= cost;
  delete caster.firstWord;
  // Pacte « Encre de sang » : chaque emplacement se paie en sang (jamais jusqu'à la mort).
  if (
    caster.id === ctx.s.survival?.heroId &&
    /emplacement/.test(resource) &&
    hasPact(ctx.s, 'encre')
  ) {
    const lost = Math.min(3, caster.hp - 1);
    if (lost > 0) {
      caster.hp -= lost;
      ctx.events.push({
        type: 'damage',
        creatureId: caster.id,
        amount: lost,
        critical: false,
        blocked: 0,
      });
      log(ctx, 'damage', `Encre de sang : ${caster.name} perd ${lost} PV.`);
    }
  }
  if (spell.composition) caster.compositionRound = combat.round;
  // Lot 7, étape 3 : la métamagie en attente est consommée par ce sort.
  const shape = caster.spellshape ?? null;
  if (shape) {
    const name = SPELLSHAPES[shape].name;
    const used =
      shape === 'quicken'
        ? quickenable(ctx.world, caster, spell, rank)
        : shape === 'arrival'
          ? !!spell.summon
          : shape === 'bond'
            ? resource === 'objet lié' && rank > 2
            : shape === 'overwhelm' || shape === 'ablate'
              ? !!energyOf(spell)
              : !!r.shaped;
    if (used && shape === 'quicken') caster.quickenedUsed = true;
    if (used && shape === 'bond' && caster.spellcasting) {
      caster.spellcasting.bondExtra = { maxRank: rank - 2, endsRound: combat.round + 1 };
      log(
        ctx,
        'info',
        `Conservation du lien : un second drain, pour un sort de rang ${rank - 2} au plus, avant la fin du prochain tour.`,
      );
    }
    if (!used) log(ctx, 'info', `${name} n’a pas d’effet sur ${spell.name}.`);
    caster.spellshape = null;
  }
  const first = r.targets[0];
  if (first && first.id !== caster.id) face(caster, first.pos);
  else if (intent.point) face(caster, intent.point);
  ctx.events.push({
    type: 'spellCast',
    creatureId: caster.id,
    spellId: spell.id,
    cells: r.cells,
    targetIds: r.targets.map((t) => t.id),
  });
  const heightened = spell.rank === 0 || rank > spell.rank ? ` au rang ${rank}` : '';
  const shapedText =
    r.shaped === 'reach' ? ' (Allonge de sort)' : r.shaped === 'widen' ? ' (Élargissement)' : '';
  log(
    ctx,
    'info',
    `${caster.name} lance ${spell.name}${heightened}${shapedText}${spell.actions.length > 1 ? ` (${intent.actions} action${intent.actions > 1 ? 's' : ''})` : ''} — ${resource}.`,
  );
  // Une action de manipulation (ou une attaque de sort) à l'allonge déclenche une Frappe réactive.
  if (
    spell.manipulate &&
    !tryReactiveStrikes(ctx, caster, `lance ${spell.name} (manipulation) à son contact`)
  ) {
    log(ctx, 'info', `Le sort de ${caster.name} échoue.`);
    return;
  }
  // Lot 10, étape 2 : Contresort d'un magicien ennemi qui a préparé ce sort.
  if (tryCounterspell(ctx, caster, spell, rank)) return;
  // Lot 7 : convocation.
  if (spell.summon) {
    const known = new Set(ctx.s.creatures);
    summonCreature(ctx, caster, spell, rank, intent.summonId, intent.point);
    const came = ctx.s.creatures.find((c) => !known.has(c));
    if (shape === 'arrival' && came)
      explosiveArrival(ctx, caster, came, rank, r.dc, basicSaveFactor);
    bespell(ctx, caster, spell);
    return;
  }
  // Les cibles relues dans l'état courant (une réaction a pu les modifier).
  let targets = r.targets.map((t) => getCreature(ctx.s, t.id)).filter((t) => !t.dead);
  const missed = new Set<string>();
  // Lot 8, étape 2 : test nu contre chaque cible masquée ou cachée (pas pour les zones).
  if (!AREA_TARGETING.has(spell.targeting))
    targets = targets.filter((t, i) => {
      // Plusieurs projectiles sur la même cible : un seul test nu.
      const before = targets.indexOf(t);
      if (before < i) return !missed.has(t.id);
      const ok = passFlatCheck(ctx, caster, t, detectionOf(ctx.s, ctx.world, caster, t));
      if (!ok) missed.add(t.id);
      return ok;
    });
  if (targets.length === 0 && r.targets.length > 0) {
    log(ctx, 'info', `${spell.name} n’affecte personne.`);
    return;
  }
  // Lot 10 : immunité temporaire (une fois par combat sur une même cible).
  if (spell.oncePerCombat)
    for (const t of targets)
      t.spellImmunities = [...(t.spellImmunities ?? []).filter((x) => x !== spell.id), spell.id];
  // Lot 10, étape 2 : les effets posés par ce sort en gardent le rang et le DD (contre-action).
  const already = new Set(ctx.s.creatures.flatMap((c) => c.effects ?? []));
  // Lot 11 : Puissance ensorcelée (sorts lancés depuis un emplacement de l'ensorceleur).
  const fromSlot = !item && resource.startsWith('emplacement');
  const potency = fromSlot && templateOf(ctx.world, caster).abilities.sorcerousPotency ? rank : 0;
  const anthemRounds =
    spell.composition && intent.lingering
      ? lingeringRounds(ctx, caster, targets, spell.id === 'dirgeOfDoom')
      : undefined;
  // Relique « Dent de givre » : PV des ennemis avant le sort.
  const frost =
    caster.id === ctx.s.survival?.heroId && hasRelic(ctx.s, 'givre')
      ? ctx.s.creatures
          .filter((c) => c.side === 'enemy' && !c.dead)
          .map((c) => ({ id: c.id, pool: c.hp + c.tempHp }))
      : [];
  if (shape === 'overwhelm') ctx.pierceEnergy = templateOf(ctx.world, caster).level;
  const energy = shape === 'ablate' ? energyOf(spell) : null;
  if (energy)
    addEffect(ctx, caster, {
      kind: 'resistance',
      value: rank,
      damageType: energy,
      label: `Résistance ${rank} (${DAMAGE_TYPE_LABELS[energy] ?? energy})`,
      sourceId: caster.id,
      endsRound: combat.round + 1,
      atTurnEnd: true,
    });
  applySpellEffect(ctx, caster, spell, intent.actions, targets, r, rank, {
    ...(intent.energy ? { energy: intent.energy } : {}),
    ...(potency > 0 ? { potency } : {}),
    ...(anthemRounds ? { anthemRounds } : {}),
  });
  delete ctx.pierceEnergy;
  bespell(ctx, caster, spell);
  for (const f of frost) {
    const c = alive(ctx, f.id);
    if (!c || c.hp + c.tempHp >= f.pool) continue;
    const known = (c.effects ?? []).find((e) => e.kind === 'speed' && e.label === FROST_LABEL);
    const value = Math.min(10, c.speedFeet - (known?.value ?? 0) - 5);
    if (value > 0)
      addEffect(ctx, c, {
        kind: 'speed',
        value: -value,
        label: FROST_LABEL,
        sourceId: caster.id,
        endsRound: combat.round + 1,
        atTurnEnd: true,
      });
  }
  // Lot 11 : magie du sang (ensorceleur) après un sort de lignage.
  if (fromSlot || resource === 'point de focalisation') bloodMagic(ctx, caster, spell, targets);
  for (const c of ctx.s.creatures)
    for (const e of c.effects ?? [])
      if (!already.has(e) && e.spellRank === undefined) {
        e.spellId = spell.id;
        e.spellRank = rank;
        e.dc ??= r.dc;
      }
}

function applySpellEffect(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  actions: number,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
  extra: SpellExtra = {},
): void {
  // Lot 11 : barde et ensorceleur.
  if (applyLot11Spell(ctx, caster, spell, targets, r, rank, extra)) return;
  if (applySpell24(ctx, caster, spell, targets, r, rank, extra)) return;
  const steps = heightenSteps(spell, rank);
  const dmgAt = spellDamageAt(spell, rank);
  const combat = ctx.s.combat;
  const round = combat?.round ?? 0;
  const dmgLabel = (type: string): string => DAMAGE_TYPE_LABELS[type] ?? type;
  switch (spell.id) {
    case 'divineLance':
    case 'telekineticProjectile': {
      const target = targets[0];
      const dmg = dmgAt;
      if (!target || !dmg) return;
      let ev = evaluateSpellAttack(ctx.s, ctx.world, caster, target, spell.range);
      const dodged = evaluateSpellAttack(ctx.s, ctx.world, caster, target, spell.range, {
        label: 'Esquive agile',
        value: 2,
      });
      const dodge: ModifierPart | null = tryNimbleDodge(ctx, target, caster, {
        without: ev.dc,
        with: dodged.dc,
      });
      if (dodge) ev = evaluateSpellAttack(ctx.s, ctx.world, caster, target, spell.range, dodge);
      let natural = ctx.dice.die(20);
      let total = natural + ev.modifier;
      let degree = degreeOf(total, ev.dc, natural);
      // Lot 9 : point d'héroïsme.
      if (
        offerReroll(
          ctx,
          caster,
          `${spell.name} contre ${target.name}`,
          `d20 ${natural} ${signed(ev.modifier)} = ${total} contre CA ${ev.dc}`,
          degree,
        )
      ) {
        natural = ctx.dice.die(20);
        total = natural + ev.modifier;
        degree = degreeOf(total, ev.dc, natural);
      }
      ctx.events.push({
        type: 'roll',
        creatureId: caster.id,
        targetId: target.id,
        detail: { label: spell.name, natural, modifier: ev.modifier, total, dc: ev.dc, degree },
      });
      logAttack(
        ctx,
        caster,
        target,
        `vise (${spell.name})`,
        natural,
        ev.modifierParts,
        total,
        ev.dc,
        ev.dcParts,
        degree,
      );
      if (isSuccess(degree)) {
        const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
        addSpellStatus(caster, extra, roll);
        const critical = degree === 'critSuccess';
        const amount = critical ? roll.total * 2 : roll.total;
        const physical = dmg.type === 'bludgeoning';
        const blocked = tryShieldBlock(ctx, target, amount, physical);
        log(
          ctx,
          'damage',
          `Dégâts : ${critical ? `2 × [${roll.text}]` : roll.text} ${dmgLabel(dmg.type)} = ${amount}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
        );
        applyDamage(ctx, target, amount - blocked, critical, blocked, dmg.type);
      }
      countAttack(ctx, caster, target);
      return;
    }
    case 'forceBarrage':
    case 'forceBolt': {
      const dmg = dmgAt;
      const last = targets[targets.length - 1];
      if (!last || !dmg) return;
      // Lot 7 : Projectile magique intensifié (+2) : un projectile de plus par action.
      const shards = spell.id === 'forceBarrage' ? barrageShards(spell, rank, actions) : 1;
      // Un projectile sans cible choisie suit le dernier ; ceux d'une cible manquée sont perdus.
      const free = Math.max(0, shards - r.targets.length);
      const share = new Map<Creature, number>();
      for (const t of [...targets.slice(0, shards), ...Array<Creature>(free).fill(last)])
        share.set(t, (share.get(t) ?? 0) + 1);
      for (const [target, n] of share) {
        if (target.dead) continue;
        let amount = 0;
        const texts: string[] = [];
        for (let i = 0; i < n; i++) {
          const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
          // Lot 11 : le bonus de statut une seule fois par cible.
          if (i === 0) addSpellStatus(caster, extra, roll);
          amount += roll.total;
          texts.push(roll.text);
        }
        const blocked = tryShieldBlock(ctx, target, amount, false);
        log(
          ctx,
          'damage',
          `${spell.name} touche ${target.name} automatiquement : ${texts.join(' + ')} force = ${amount}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
        );
        applyDamage(ctx, target, amount - blocked, false, blocked, 'force');
      }
      return;
    }
    case 'electricArc':
    case 'causticBlast':
    case 'breatheFire':
    case 'fireball':
    case 'thunderstrike':
    case 'tempestSurge':
    case 'lightningBolt': {
      const dmg = dmgAt;
      if (!dmg) return;
      // Les dégâts d'un sort sont lancés une seule fois pour toutes les cibles.
      const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
      // Lot 10 : dégâts secondaires (Coup de tonnerre : son), intensifiés au même rythme.
      const second = spell.extraDamage
        ? rollDice(ctx, spell.extraDamage.count + steps, spell.extraDamage.sides)
        : null;
      if (second && spell.extraDamage)
        log(
          ctx,
          'damage',
          `${spell.name} : ${second.text} ${dmgLabel(spell.extraDamage.type)} = ${second.total} en plus.`,
        );
      // Lot 7, étape 3 : Brûle-le ! (gobelin) : bonus de statut aux dégâts de feu des sorts ;
      // lot 11 : sans cumul avec la Puissance ensorcelée ou l'Hymne de courage (le plus fort).
      const burn = burnItBonus(ctx, caster, dmg.type, rank);
      addSpellStatus(caster, extra, roll, burn, 'Brûle-le !');
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${dmgLabel(dmg.type)} = ${roll.total}.`);
      const area = spell.targeting !== 'enemy';
      for (const t of targets) {
        if (t.dead) continue;
        const cover = area
          ? spell.targeting === 'cone' || spell.targeting === 'burst'
            ? coverBetween(ctx.s, ctx.world, caster, t)
            : 'none'
          : 'none';
        const degree = rollCheck(
          ctx,
          t,
          saveParts(ctx.world, t, 'reflex', area ? areaCoverBonus(t, cover) : 0),
          r.dc,
          { label: `Réflexes contre ${spell.name}`, sourceId: caster.id },
        );
        const amount = Math.floor(roll.total * basicSaveFactor(degree));
        if (second && spell.extraDamage) {
          const more = Math.floor(second.total * basicSaveFactor(degree));
          if (more > 0)
            applyDamage(ctx, t, more, degree === 'critFailure', 0, spell.extraDamage.type);
        }
        if (amount > 0) {
          const blocked = tryShieldBlock(ctx, t, amount, false);
          applyDamage(ctx, t, amount - blocked, degree === 'critFailure', blocked, dmg.type);
        } else {
          ctx.events.push({
            type: 'damage',
            creatureId: t.id,
            amount: 0,
            critical: false,
            blocked: 0,
          });
        }
        const still = ctx.s.creatures.find((x) => x.id === t.id);
        if (
          spell.id === 'tempestSurge' &&
          (degree === 'failure' || degree === 'critFailure') &&
          still &&
          !still.dead
        )
          addEffect(ctx, still, {
            kind: 'clumsy',
            value: 2,
            label: 'Maladroit 2',
            sourceId: caster.id,
            endsRound: round + 1,
          });
        if (spell.id === 'causticBlast' && degree === 'critFailure' && still && !still.dead) {
          // Lot 7 : intensifié (+2) : +1 acide persistant.
          const p = 1 + (spell.heighten?.persistent ?? 0) * steps;
          still.persistent.push({ amount: p, type: 'acid' });
          ctx.events.push({
            type: 'conditionChanged',
            creatureId: still.id,
            text: `${p} acide persistant`,
          });
        }
      }
      return;
    }
    case 'sleep': {
      for (const t of targets) {
        if (t.dead || t.unconscious || t.asleep) continue;
        // Lot 7 : morts-vivants et élémentaires sont immunisés au sommeil.
        if (templateOf(ctx.world, t).immunities?.includes('sleep')) {
          log(ctx, 'info', `${t.name} est immunisé au sommeil.`);
          continue;
        }
        const degree = rollCheck(ctx, t, saveParts(ctx.world, t, 'will'), r.dc, {
          label: 'Volonté contre Sommeil',
          incapacitationRank: 1,
          sourceId: caster.id,
        });
        if (degree === 'failure' || degree === 'critFailure') {
          t.asleep = true;
          t.cover = 'none';
          t.shieldRaised = false;
          ctx.events.push({ type: 'conditionChanged', creatureId: t.id, text: 'Endormi' });
          log(ctx, 'info', `${t.name} s’endort.`);
        } else if (degree === 'success') {
          ctx.events.push({ type: 'conditionChanged', creatureId: t.id, text: 'Somnolent' });
        }
      }
      return;
    }
    case 'grease': {
      ctx.s.zones.push({
        id: `graisse-${caster.id}-${round}-${ctx.s.rev}`,
        kind: 'grease',
        mapId: caster.mapId,
        cells: r.columns.map((c) => ({ x: c.x, y: c.y, layer: 0 })),
        dc: r.dc,
        casterId: caster.id,
        endsRound: round + (spell.durationRounds ?? 10),
        rank,
      });
      for (const t of targets) greaseCheck(ctx, t, r.dc);
      return;
    }
    case 'heal': {
      const t = templateOf(ctx.world, caster);
      const sides = t.abilities.healingHands ? 10 : 8;
      // Intensifié : un dé et, à 2 actions, 8 PV de plus par rang (Player Core).
      const roll = rollDice(ctx, rank, sides);
      const flat = actions === 2 ? 8 * rank : 0;
      const amount = roll.total + flat;
      log(ctx, 'damage', `Guérison : ${roll.text}${flat ? ` + ${flat}` : ''} = ${amount} PV.`);
      for (const target of targets) {
        if (target.dead) continue;
        heal(ctx, target, amount, 'Guérison', 'spell');
      }
      if (actions < 3 && targets[0])
        communalHealing(ctx, caster, targets[0], rank, actions === 1 ? 5 : 30);
      return;
    }
    case 'stabilize': {
      const target = targets[0];
      if (target) stabilize(ctx, target);
      return;
    }
    case 'healersBlessing': {
      const target = targets[0];
      if (!target) return;
      target.healersBlessingEnds = round + (spell.durationRounds ?? 10);
      ctx.events.push({ type: 'conditionChanged', creatureId: target.id, text: 'Béni (soins +2)' });
      return;
    }
    case 'shield': {
      caster.shieldSpell = true;
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: caster.id,
        text: 'Bouclier (+1 CA)',
      });
      if (steps > 0)
        log(
          ctx,
          'info',
          `Bouclier au rang ${rank} : Solidité ${5 + (spell.heighten?.hardness ?? 0) * steps}.`,
        );
      return;
    }
    case 'bless': {
      caster.bless = {
        radius: spell.range,
        endsRound: round + (spell.durationRounds ?? 10),
        sustainedRound: round,
      };
      ctx.events.push({
        type: 'conditionChanged',
        creatureId: caster.id,
        text: 'Bénédiction (15 ft)',
      });
      log(ctx, 'info', 'Bénédiction : +1 aux jets d’attaque des alliés dans un rayon de 15 ft.');
      return;
    }
    default:
      applyStage3Spell(ctx, caster, spell, targets, r, rank, extra);
  }
}

/** Lot 7, étape 3 : bonus de Brûle-le ! (moitié du rang, minimum 1) aux dégâts de feu. */
function burnItBonus(ctx: Ctx, caster: Creature, type: string, rank: number): number {
  if (type !== 'fire' || !templateOf(ctx.world, caster).abilities.burnIt) return 0;
  return Math.max(1, Math.floor(rank / 2));
}

/** Lot 7, étape 3 : jet d'attaque de sort (Esquive agile comprise), journal compris. */
export function spellAttackRoll(
  ctx: Ctx,
  caster: Creature,
  target: Creature,
  spell: SpellDef,
  range: number,
): Degree {
  let ev = evaluateSpellAttack(ctx.s, ctx.world, caster, target, range);
  const dodged = evaluateSpellAttack(ctx.s, ctx.world, caster, target, range, {
    label: 'Esquive agile',
    value: 2,
  });
  const dodge = tryNimbleDodge(ctx, target, caster, { without: ev.dc, with: dodged.dc });
  if (dodge) ev = evaluateSpellAttack(ctx.s, ctx.world, caster, target, range, dodge);
  let natural = ctx.dice.die(20);
  let total = natural + ev.modifier;
  let degree = degreeOf(total, ev.dc, natural);
  // Lot 9 : point d'héroïsme.
  if (
    offerReroll(
      ctx,
      caster,
      `${spell.name} contre ${target.name}`,
      `d20 ${natural} ${signed(ev.modifier)} = ${total} contre CA ${ev.dc}`,
      degree,
    )
  ) {
    natural = ctx.dice.die(20);
    total = natural + ev.modifier;
    degree = degreeOf(total, ev.dc, natural);
  }
  ctx.events.push({
    type: 'roll',
    creatureId: caster.id,
    targetId: target.id,
    detail: { label: spell.name, natural, modifier: ev.modifier, total, dc: ev.dc, degree },
  });
  logAttack(
    ctx,
    caster,
    target,
    `vise (${spell.name})`,
    natural,
    ev.modifierParts,
    total,
    ev.dc,
    ev.dcParts,
    degree,
  );
  return degree;
}

/** La créature, relue dans l'état courant, si elle est toujours là et vivante. */
export function alive(ctx: Ctx, id: string): Creature | null {
  const c = ctx.s.creatures.find((x) => x.id === id);
  return c && !c.dead ? c : null;
}

/** Points de vie (temporaires compris) perdus par une cible : pour Festin vampirique. */
function hpPool(ctx: Ctx, id: string): number {
  const c = alive(ctx, id);
  return c ? c.hp + c.tempHp : 0;
}

/** Jet de sauvegarde contre un sort. */
export function spellSave(
  ctx: Ctx,
  caster: Creature,
  t: Creature,
  spell: SpellDef,
  dc: number,
  coverBonus = 0,
): Degree {
  const save = spell.save ?? 'fortitude';
  const name = { fortitude: 'Vigueur', reflex: 'Réflexes', will: 'Volonté' }[save];
  // Lot 11 : Hymne de courage contre la terreur ; Contre-représentation (auditif, visuel).
  return rollCheck(
    ctx,
    t,
    spell.fearTrait
      ? marshalCourage(ctx.s, ctx.world, t, saveParts(ctx.world, t, save, coverBonus, false, true))
      : saveParts(ctx.world, t, save, coverBonus),
    dc,
    {
      label: `${name} contre ${spell.name}`,
      sourceId: caster.id,
      ...(spell.auditory
        ? { sense: 'auditory' as const }
        : spell.visual
          ? { sense: 'visual' as const }
          : {}),
    },
  );
}

/** Lot 7, étape 3 : les nouveaux sorts (Player Core, Remaster). */
function applyStage3Spell(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
  extra: SpellExtra = {},
): void {
  const dmg = spellDamageAt(spell, rank);
  const round = ctx.s.combat?.round ?? 0;
  const dmgLabel = (type: string): string => DAMAGE_TYPE_LABELS[type] ?? type;
  const bleed = spellBleedAt(spell, rank);
  const first = targets[0];
  switch (spell.id) {
    case 'gougingClaw': {
      if (!first || !dmg) return;
      const degree = spellAttackRoll(ctx, caster, first, spell, r.range);
      if (isSuccess(degree)) {
        const crit = degree === 'critSuccess';
        const roll = rollDice(ctx, dmg.count, dmg.sides);
        const amount = crit ? roll.total * 2 : roll.total;
        const blocked = tryShieldBlock(ctx, first, amount, true);
        log(
          ctx,
          'damage',
          `Dégâts : ${crit ? `2 × [${roll.text}]` : roll.text} ${dmgLabel(dmg.type)} = ${amount}${blocked ? ` (−${blocked} bloqués)` : ''}.`,
        );
        applyDamage(ctx, first, amount - blocked, crit, blocked, dmg.type);
        const still = alive(ctx, first.id);
        if (still) addPersistent(ctx, still, crit ? bleed * 2 : bleed, 'bleed');
      }
      countAttack(ctx, caster, first);
      return;
    }
    case 'tangleVine': {
      if (!first) return;
      const degree = spellAttackRoll(ctx, caster, first, spell, r.range);
      if (isSuccess(degree)) {
        // 1 round ; intensifié au rang 2 : 2 rounds ; au rang 4 : 1 minute.
        const endsRound = round + (rank >= 4 ? 10 : rank >= 2 ? 2 : 1);
        addEffect(ctx, first, {
          kind: 'speed',
          value: -10,
          label: 'Liane : −10 ft',
          sourceId: caster.id,
          endsRound,
        });
        if (degree === 'critSuccess') {
          addEffect(ctx, first, {
            kind: 'immobilized',
            value: 1,
            label: 'Immobilisé (liane)',
            sourceId: caster.id,
            endsRound,
            dc: r.dc,
          });
        }
      }
      countAttack(ctx, caster, first);
      return;
    }
    case 'voidWarp':
    case 'vampiricFeast': {
      if (!first || !dmg) return;
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      addSpellStatus(caster, extra, roll);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${dmgLabel(dmg.type)} = ${roll.total}.`);
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      const amount = Math.floor(roll.total * basicSaveFactor(degree));
      const before = hpPool(ctx, first.id);
      if (amount > 0) applyDamage(ctx, first, amount, degree === 'critFailure', 0, dmg.type);
      const lost = Math.max(0, before - hpPool(ctx, first.id));
      if (spell.id === 'voidWarp' && degree === 'critFailure') {
        const still = alive(ctx, first.id);
        if (still)
          addEffect(ctx, still, {
            kind: 'enfeebled',
            value: 1,
            label: 'Affaibli 1',
            sourceId: caster.id,
            endsRound: round + 1,
          });
      }
      if (spell.id === 'vampiricFeast' && lost > 0) {
        const gain = Math.floor(lost / 2);
        if (gain > caster.tempHp) {
          caster.tempHp = gain;
          ctx.events.push({
            type: 'conditionChanged',
            creatureId: caster.id,
            text: `${gain} PV temporaires`,
          });
          log(ctx, 'info', `${caster.name} gagne ${gain} PV temporaires (Festin vampirique).`);
        }
      }
      return;
    }
    case 'mysticArmor': {
      addEffect(ctx, caster, { kind: 'itemAc', value: 1, label: 'Armure mystique (+1 CA)' });
      if ((templateOf(ctx.world, caster).acItemBonus ?? 0) >= 1)
        log(ctx, 'info', 'Armure mystique ne se cumule pas avec une armure magique +1.');
      return;
    }
    case 'grimTendrils': {
      if (!dmg) return;
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${dmgLabel(dmg.type)} = ${roll.total}.`);
      for (const t of targets) {
        if (t.dead) continue;
        const degree = spellSave(ctx, caster, t, spell, r.dc);
        const factor = basicSaveFactor(degree);
        const amount = Math.floor(roll.total * factor);
        if (amount > 0) applyDamage(ctx, t, amount, degree === 'critFailure', 0, dmg.type);
        const still = alive(ctx, t.id);
        if (still && (degree === 'failure' || degree === 'critFailure'))
          addPersistent(ctx, still, degree === 'critFailure' ? bleed * 2 : bleed, 'bleed');
      }
      return;
    }
    case 'spiderSting': {
      if (!first || !dmg) return;
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      if (degree === 'critSuccess') return;
      const pierce = rollDice(ctx, dmg.count, dmg.sides);
      log(ctx, 'damage', `${spell.name} : ${pierce.text} perforants.`);
      applyDamage(ctx, first, pierce.total, false, 0, dmg.type);
      const still = alive(ctx, first.id);
      if (!still) return;
      if (templateOf(ctx.world, still).immunities?.includes('poison')) {
        log(ctx, 'info', `${still.name} est immunisé au poison.`);
        return;
      }
      if (degree === 'success') {
        const p = rollDice(ctx, 1, 4);
        log(ctx, 'damage', `Venin : ${p.text} poison.`);
        applyDamage(ctx, still, p.total, false, 0, 'poison');
        return;
      }
      const by = degree === 'critFailure' ? 2 : 1;
      const cur = still.afflictions.find((a) => a.id === 'spider-sting-venom');
      if (cur) {
        cur.dc = Math.max(cur.dc ?? 0, r.dc);
        setAfflictionStage(ctx, still, cur, cur.stage + by);
      } else {
        const a = { id: 'spider-sting-venom', stage: 0, roundsLeft: 4, dc: r.dc };
        still.afflictions.push(a);
        setAfflictionStage(ctx, still, a, by);
      }
      return;
    }
    case 'fear': {
      if (!first) return;
      if ((templateOf(ctx.world, first).traits ?? []).includes('mindless')) {
        log(ctx, 'info', `${first.name}, sans esprit, est immunisé à la terreur.`);
        return;
      }
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      const value = { critSuccess: 0, success: 1, failure: 2, critFailure: 3 }[degree];
      if (value > first.frightened && !fearless(ctx.s, first)) {
        first.frightened = value;
        ctx.events.push({
          type: 'conditionChanged',
          creatureId: first.id,
          text: `Effrayé ${value}`,
        });
        log(ctx, 'info', `${first.name} est effrayé ${value}.`);
      }
      return;
    }
    case 'slow': {
      if (!first) return;
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      if (degree === 'critSuccess') return;
      const value = degree === 'critFailure' ? 2 : 1;
      addEffect(ctx, first, {
        kind: 'slowed',
        value,
        label: `Lent ${value}`,
        sourceId: caster.id,
        endsRound: round + (degree === 'success' ? 1 : 10),
      });
      log(ctx, 'info', `${first.name} est lent ${value}.`);
      return;
    }
    case 'light': {
      // Lot 8 : orbe de lumière ; sur la case d'un allié, il le suit. 4 au plus par lanceur.
      const col = r.columns[0];
      if (!col) return;
      const holder = targets.find((t) => t.side === caster.side && !t.structure);
      let lights = ctx.s.lights ?? [];
      const mine = lights.filter((l) => l.casterId === caster.id);
      if (mine.length >= 4) lights = lights.filter((l) => l !== mine[0]);
      let n = 1;
      while (lights.some((l) => l.id === `lumiere-${n}`)) n++;
      const layer = ctx.world.maps[caster.mapId]?.cellsAt(col.x, col.y)[0]?.layer ?? 0;
      ctx.s.lights = [
        ...lights,
        {
          id: `lumiere-${n}`,
          casterId: caster.id,
          mapId: caster.mapId,
          pos: holder ? { ...holder.pos } : { x: col.x, y: col.y, layer },
          ...(holder ? { attachedTo: holder.id } : {}),
          brightFeet: rank >= 4 ? 60 : 20,
        },
      ];
      log(
        ctx,
        'info',
        holder
          ? `Un orbe de lumière flotte près de ${holder.name}.`
          : `Un orbe de lumière éclaire la case (${col.x}, ${col.y}).`,
      );
      return;
    }
    case 'fortifySummoning': {
      if (!first) return;
      addEffect(ctx, first, { kind: 'fortified', value: 1, label: 'Fortifié (+1)' });
      log(ctx, 'info', `${first.name} est fortifié : +1 à tous ses tests et DD.`);
      return;
    }
    case 'scrambleBody': {
      if (!first) return;
      const degree = spellSave(ctx, caster, first, spell, r.dc);
      if (isSuccess(degree)) return;
      const value = degree === 'critFailure' ? 2 : 1;
      addEffect(ctx, first, {
        kind: 'sickened',
        value,
        label: `Nauséeux ${value}`,
        sourceId: caster.id,
        dc: r.dc,
      });
      if (degree === 'critFailure')
        addEffect(ctx, first, {
          kind: 'slowed',
          value: 1,
          label: 'Lent 1 (tant qu’il est nauséeux)',
          sourceId: caster.id,
          whileSickened: true,
        });
      log(ctx, 'info', `${first.name} est nauséeux ${value}.`);
      return;
    }
    default:
      applyLot10Spell(ctx, caster, spell, targets, r, rank, extra);
  }
}

/** Lot 7, étape 3 : parchemin ou baguette d'où lancer le sort. */
interface ItemSpellSource {
  itemId: string;
  kind: 'scroll' | 'wand';
  rank: number;
}

function itemSpellSource(
  ctx: Ctx,
  caster: Creature,
  itemId: string,
  spellId: string,
): ItemSpellSource {
  const stack = caster.inventory.find((i) => i.itemId === itemId && i.qty > 0);
  if (!stack) fail('not_allowed', `${caster.name} n’a pas cet objet.`);
  const def = itemById(itemId);
  const src = def.scroll ?? def.wand;
  if (!src || src.spellId !== spellId)
    fail('not_allowed', `${def.name} ne permet pas de lancer ce sort.`);
  const sc = templateOf(ctx.world, caster).spellcasting;
  // Lot 10 : il faut que le sort figure dans la liste de la tradition du lanceur.
  if (!sc || !spellById(spellId).traditions.includes(sc.tradition))
    fail(
      'not_allowed',
      `${caster.name} ne peut pas lancer ce sort : il n’est pas dans sa liste (${sc ? TRADITION_LABELS[sc.tradition] : 'aucune'}).`,
    );
  if (def.wand && (caster.wandsUsed ?? []).includes(itemId))
    fail('not_allowed', `${def.name} a déjà servi depuis les derniers préparatifs.`);
  return { itemId, kind: def.wand ? 'wand' : 'scroll', rank: src.rank };
}

function spendItem(ctx: Ctx, caster: Creature, src: ItemSpellSource): string {
  const def = itemById(src.itemId);
  if (src.kind === 'wand') {
    caster.wandsUsed = [...(caster.wandsUsed ?? []), src.itemId];
  } else {
    const stack = caster.inventory.find((i) => i.itemId === src.itemId);
    if (stack) stack.qty -= 1;
    caster.inventory = caster.inventory.filter((i) => i.qty > 0);
  }
  ctx.events.push({ type: 'itemsChanged', creatureId: caster.id, text: def.name });
  return src.kind === 'wand' ? `${def.name} (une fois par jour)` : `${def.name} (consommé)`;
}

/**
 * Lot 7, étape 3 : métamagie (1 action) : Allonge de sort (concentration) ou Élargissement de
 * sort (manipulation). Le bénéfice est perdu si l'action suivante n'est pas de lancer un sort.
 */
type ShapeAbility =
  | 'reachSpell'
  | 'widenSpell'
  | 'quickenedCasting'
  | 'overwhelmingEnergy'
  | 'energyAblation'
  | 'explosiveArrival'
  | 'bondConservation';

/** Métamagies : nom, prix en actions, don requis. */
export const SPELLSHAPES: Readonly<
  Record<SpellshapeKind, { name: string; cost: 0 | 1; ability: ShapeAbility }>
> = {
  reach: { name: 'Allonge de sort', cost: 1, ability: 'reachSpell' },
  widen: { name: 'Élargissement de sort', cost: 1, ability: 'widenSpell' },
  quicken: { name: 'Incantation accélérée', cost: 0, ability: 'quickenedCasting' },
  overwhelm: { name: 'Énergie écrasante', cost: 1, ability: 'overwhelmingEnergy' },
  ablate: { name: 'Ablation d’énergie', cost: 1, ability: 'energyAblation' },
  arrival: { name: 'Arrivée explosive', cost: 0, ability: 'explosiveArrival' },
  bond: { name: 'Conservation du lien', cost: 1, ability: 'bondConservation' },
};

const ENERGY_DAMAGE: readonly string[] = [
  'acid',
  'cold',
  'electricity',
  'fire',
  'force',
  'sonic',
  'vitality',
  'void',
];

/** Énergie des dégâts du sort, ou null. */
function energyOf(spell: SpellDef): string | null {
  const type = spell.damage?.type;
  return type && ENERGY_DAMAGE.includes(type) ? type : null;
}

export function spellshape(ctx: Ctx, intent: Extract<Intent, { type: 'spellshape' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  const shape = SPELLSHAPES[intent.kind];
  if (!shape) fail('not_allowed', 'Métamagie inconnue.');
  const { name, cost } = shape;
  if (combat.actionsLeft < cost + 1)
    fail('no_actions_left', 'Il faut une action pour la métamagie et au moins une pour le sort.');
  if (intent.kind === 'quicken' && c.quickenedUsed)
    fail('not_allowed', 'Incantation accélérée : déjà utilisée pendant cette vague.');
  if (!templateOf(ctx.world, c).abilities[shape.ability])
    fail('not_allowed', `${c.name} n’a pas le don ${name}.`);
  if (c.spellshape) fail('not_allowed', 'Une métamagie est déjà prête.');
  combat.actionsLeft -= cost;
  c.spellshape = intent.kind;
  ctx.events.push({ type: 'conditionChanged', creatureId: c.id, text: name });
  log(ctx, 'info', `${c.name} prépare ${name} pour son prochain sort.`);
}

/** Défaire une métamagie tant que rien n'a suivi : la suivante l'aurait consommée ou perdue. */
export function undoSpellshape(
  ctx: Ctx,
  intent: Extract<Intent, { type: 'undoSpellshape' }>,
): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!c.spellshape) fail('not_allowed', 'Aucune métamagie à défaire.');
  const { name, cost } = SPELLSHAPES[c.spellshape];
  combat.actionsLeft += cost;
  c.spellshape = null;
  log(ctx, 'info', `${c.name} renonce à ${name} : l’action revient.`);
}

/** Jet contre la Graisse : Réflexes ou Acrobaties (le meilleur), échec = à terre. */
export function greaseCheck(ctx: Ctx, t: Creature, dc: number): void {
  if (t.dead || t.prone || t.unconscious) return;
  const degree = rollCheck(ctx, t, saveParts(ctx.world, t, 'reflex', 0, true), dc, {
    label: 'Équilibre sur la graisse',
  });
  if (degree === 'failure' || degree === 'critFailure') setProne(ctx, t, 'graisse');
}

/** La case est-elle couverte par une zone de Graisse ? */
export function greaseAt(s: GameState, mapId: string, p: { x: number; y: number }): number | null {
  const z = s.zones.find(
    (zone) =>
      zone.kind === 'grease' &&
      zone.mapId === mapId &&
      zone.cells.some((c) => c.x === p.x && c.y === p.y),
  );
  return z ? z.dc : null;
}

/** Maintenir Bénédiction : +10 ft de rayon, une fois par round, pas le round où il a été lancé. */
export function sustainSpell(ctx: Ctx, intent: Extract<Intent, { type: 'sustain' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const c = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== c.id) fail('not_your_turn', `Ce n’est pas le tour de ${c.name}.`);
  if (!canAct(c)) fail('not_allowed', `${c.name} ne peut pas agir.`);
  if (combat.actionsLeft < 1) fail('no_actions_left', `${c.name} n’a plus d’action.`);
  // Lot 7 : maintenir une convocation fait agir la créature.
  if (spellById(intent.spellId).summon) {
    sustainSummon(ctx, c, intent.summonId);
    return;
  }
  if (c.id && ctx.s.zones.some((z) => z.casterId === c.id && z.spellId === intent.spellId)) {
    sustainZone(ctx, c, intent.spellId);
    return;
  }
  if (c.dread && sustainDread(ctx, c, intent.spellId)) return;
  if (intent.spellId !== 'bless' || !c.bless) fail('not_allowed', 'Aucun sort à maintenir.');
  if (c.bless.sustainedRound >= combat.round)
    fail('not_allowed', 'Bénédiction a déjà été lancée ou maintenue ce round-ci.');
  combat.actionsLeft -= 1;
  c.bless.radius += 10;
  c.bless.sustainedRound = combat.round;
  ctx.events.push({
    type: 'conditionChanged',
    creatureId: c.id,
    text: `Bénédiction (${c.bless.radius} ft)`,
  });
  log(ctx, 'info', `${c.name} maintient Bénédiction : rayon ${c.bless.radius} ft.`);
}

/** Libellé court d'un résultat de sauvegarde, pour le journal des tests. */
export const SAVE_RESULT = DEGREE_LABELS;
