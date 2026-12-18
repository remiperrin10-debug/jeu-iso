/**
 * Lancer un sort (Player Core, chapitre 7) : emplacements, focalisation, lien arcanique,
 * choix des cibles et des zones, jets d'attaque de sort, jets de sauvegarde, soins.
 * resolveSpell() sert à la fois à la résolution, à l'aperçu de l'interface et à l'IA.
 */
import type { SpellDef } from '../data/spells.ts';
import {
  DAMAGE_TYPE_LABELS,
  autoHeightenRank,
  heightenSteps,
  spellById,
  spellDamageAt,
} from '../data/spells.ts';
import type { Pos } from '../grid/types.ts';
import { DEGREE_LABELS, degreeOf, isSuccess } from '../rules/checks.ts';
import type { Column } from '../rules/areas.ts';
import {
  burstColumns,
  coneColumns,
  columnsToCells,
  emanationColumns,
  inColumns,
} from '../rules/areas.ts';
import {
  canAct,
  coverBetween,
  coverOnLine,
  distanceFeet,
  inMeleeReach,
  mapOf,
  zOf,
} from '../rules/geometry.ts';
import type { Creature, GameState, Intent, RejectReason, World } from '../state/types.ts';
import type { Ctx, ModifierPart } from './core.ts';
import { summonCellProblem, summonChoices, summonCreature, sustainSummon } from './summons.ts';
import {
  applyDamage,
  areaCoverBonus,
  countAttack,
  evaluateSpellAttack,
  face,
  fail,
  getCreature,
  heal,
  log,
  logAttack,
  rollCheck,
  rollDice,
  saveParts,
  setProne,
  stabilize,
  templateOf,
  tryNimbleDodge,
  tryReactiveStrikes,
  tryShieldBlock,
} from './core.ts';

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
  const prepared = st.slots.filter(
    (x) => x.spellId === spellId && (rank === undefined || x.rank === rank),
  );
  if (prepared.some((x) => !x.used)) return { source: 'slot' };
  if (prepared.length > 0 && sc.bondedItem && !st.bondUsed) return { source: 'bond' };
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
  c.spellcasting.slots.forEach((x) => add(x.spellId));
  return out;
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
  const ranks = st.slots
    .filter((x) => x.spellId === spellId && !x.used)
    .map((x) => x.rank)
    .filter((r, i, a) => a.indexOf(r) === i)
    .sort((a, b) => a - b);
  if (ranks.length > 0) return ranks;
  // Lien arcanique : relance au rang d'un emplacement déjà dépensé.
  const used = st.slots.filter((x) => x.spellId === spellId).map((x) => x.rank);
  if (used.length > 0 && sc.bondedItem && !st.bondUsed) return [Math.max(...used)];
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
}

function spellDc(world: World, c: Creature): number {
  return (templateOf(world, c).spellcasting?.dc ?? 10) - c.frightened;
}

/**
 * Valide un sort et détermine ce qu'il touche, sans lancer de dé.
 * `checkResources` : vérifier les actions et les emplacements (faux pour l'aperçu d'une zone).
 */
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
): SpellResolution {
  const spell = spellById(spellId);
  const base: SpellResolution = {
    ok: false,
    spell,
    targets: [],
    cells: [],
    columns: [],
    dc: spellDc(world, caster),
  };
  const no = (reasonCode: RejectReason, reason: string): SpellResolution => ({
    ...base,
    reason,
    reasonCode,
  });
  const index = mapOf(world, caster);
  if (!spell.actions.includes(actions))
    return no('not_allowed', `${spell.name} ne se lance pas en ${actions} action(s).`);
  if (checkResources) {
    const combat = s.combat;
    if (combat && combat.actionsLeft < actions)
      return no('no_actions_left', `Il faut ${actions} action(s).`);
    const av = spellAvailability(world, caster, spellId);
    if (!av.source) return no('not_allowed', av.reason ?? 'Sort indisponible.');
    if (rank !== undefined && castRank(world, caster, spellId, rank) === null)
      return no('not_allowed', `Aucun emplacement de rang ${rank} pour ${spell.name}.`);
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

  // Lot 7 : les sorts visent des créatures : les ouvrages du fortin n'en sont pas (objets).
  const living = s.creatures.filter((c) => c.mapId === caster.mapId && !c.dead && !c.structure);
  const lineOk = (t: Creature): boolean =>
    t.id === caster.id || coverBetween(s, world, caster, t) !== 'blocked';

  // Sorts de zone
  let columns: Column[] | null = null;
  let originForCover: { pos: Pos; z: number } | null = null;
  if (spell.targeting === 'cone') {
    if (!point) return no('invalid_target', 'Choisissez une direction.');
    columns = coneColumns(caster.pos, point, spell.range);
    if (columns.length === 0) return no('invalid_target', 'Choisissez une direction.');
    originForCover = { pos: caster.pos, z: zOf(world, caster) };
  } else if (spell.targeting === 'burst2x2') {
    if (!point) return no('invalid_target', 'Choisissez où lancer le sort.');
    columns = burstColumns(point);
    const near = columns.reduce(
      (best, col) => Math.min(best, distanceFeet(caster.pos, { ...col, layer: 0 })),
      Infinity,
    );
    if (near > spell.range) return no('out_of_range', `Zone à plus de ${spell.range} ft.`);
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
    if (spellId === 'grease') {
      // Graisse ne couvre que le sol praticable.
      columns = cols.filter((col) => index.cellsAt(col.x, col.y).some((c) => c.walkable));
    }
    return {
      ...base,
      ok: true,
      targets,
      columns,
      cells: columnsToCells(index, columns),
    };
  }

  // Sorts à cible
  if (spell.targeting === 'self') return { ...base, ok: true, targets: [caster] };
  const maxTargets = spell.maxTargets ?? 1;
  if (targetIds.length === 0) return no('invalid_target', 'Choisissez une cible.');
  if (targetIds.length > maxTargets) return no('invalid_target', 'Trop de cibles.');
  if (new Set(targetIds).size !== targetIds.length)
    return no('invalid_target', 'Cibles en double.');
  const targets: Creature[] = [];
  for (const id of targetIds) {
    const t = s.creatures.find((c) => c.id === id);
    if (!t || t.dead || t.mapId !== caster.mapId) return no('invalid_target', 'Cible invalide.');
    if (t.structure)
      return no('invalid_target', `${t.name} est un objet : ce sort vise des créatures.`);
    // Lot 3 : un sort offensif peut viser un allié, un soin un ennemi ; seul soi-même est exclu
    // des sorts offensifs.
    if (spell.targeting === 'enemy' && t.id === caster.id)
      return no('invalid_target', `${spell.name} ne se lance pas sur soi-même.`);
    if (spell.targeting === 'dying' && t.dying === 0)
      return no('invalid_target', `${t.name} n’est pas mourant.`);
    // Portée : Guérison à 1 action = contact.
    if (spellId === 'heal' && actions === 1) {
      if (t.id !== caster.id && !inMeleeReach(world, caster, t))
        return no('out_of_range', 'Guérison à 1 action : il faut toucher la cible (case voisine).');
    } else if (distanceFeet(caster.pos, t.pos) > spell.range) {
      return no('out_of_range', `${t.name} est à plus de ${spell.range} ft.`);
    }
    if (!lineOk(t)) return no('no_line_of_sight', `Pas de ligne d’effet vers ${t.name}.`);
    if (spellId === 'healersBlessing' && t.side !== caster.side)
      return no('invalid_target', 'Bénédiction du guérisseur : cible consentante (un allié).');
    targets.push(t);
  }
  return { ...base, ok: true, targets };
}

function basicSaveFactor(degree: string): number {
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
    st.bondUsed = true;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Drainer l’objet lié' });
    log(
      ctx,
      'reaction',
      `${c.name} draine son objet lié pour relancer ${spellById(spellId).name}.`,
    );
    return 'objet lié';
  }
  return 'tour de magie';
}

export function castSpell(ctx: Ctx, intent: Extract<Intent, { type: 'castSpell' }>): void {
  const combat = ctx.s.combat;
  if (!combat || combat.outcome) fail('not_in_combat', 'Aucun combat en cours.');
  const caster = getCreature(ctx.s, intent.creatureId);
  if (combat.activeId !== caster.id)
    fail('not_your_turn', `Ce n’est pas le tour de ${caster.name}.`);
  if (!canAct(caster)) fail('not_allowed', `${caster.name} ne peut pas agir.`);
  const rank = castRank(ctx.world, caster, intent.spellId, intent.rank);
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
  );
  if (!r.ok) fail(r.reasonCode ?? 'not_allowed', r.reason ?? 'Sort impossible.');
  const spell = r.spell;
  // Lot 7 : la créature convoquée doit être permise à ce rang (vérifié avant de rien dépenser).
  if (spell.summon && !summonChoices(spell, rank).some((t) => t.id === intent.summonId))
    fail('invalid_target', `Choisissez une créature convocable au rang ${rank}.`);
  const resource = spendResource(ctx, caster, spell.id, rank);
  combat.actionsLeft -= intent.actions;
  const first = r.targets[0];
  if (first && first.id !== caster.id) face(caster, first.pos);
  else if (intent.point) face(caster, intent.point);
  ctx.events.push({ type: 'spellCast', creatureId: caster.id, spellId: spell.id, cells: r.cells });
  const heightened = spell.rank === 0 || rank > spell.rank ? ` au rang ${rank}` : '';
  log(
    ctx,
    'info',
    `${caster.name} lance ${spell.name}${heightened}${spell.actions.length > 1 ? ` (${intent.actions} action${intent.actions > 1 ? 's' : ''})` : ''} — ${resource}.`,
  );
  // Une action de manipulation (ou une attaque de sort) à l'allonge déclenche une Frappe réactive.
  if (
    spell.manipulate &&
    !tryReactiveStrikes(ctx, caster, `lance ${spell.name} (manipulation) à son contact`)
  ) {
    log(ctx, 'info', `Le sort de ${caster.name} échoue.`);
    return;
  }
  // Lot 7 : convocation.
  if (spell.summon) {
    summonCreature(ctx, caster, spell, rank, intent.summonId, intent.point);
    return;
  }
  // Les cibles relues dans l'état courant (une réaction a pu les modifier).
  const targets = r.targets.map((t) => getCreature(ctx.s, t.id)).filter((t) => !t.dead);
  applySpellEffect(ctx, caster, spell, intent.actions, targets, r, rank);
}

function applySpellEffect(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  actions: number,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
): void {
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
      const natural = ctx.dice.die(20);
      const total = natural + ev.modifier;
      const degree = degreeOf(total, ev.dc, natural);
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
      const target = targets[0];
      const dmg = dmgAt;
      if (!target || !dmg) return;
      // Lot 7 : Projectile magique intensifié (+2) : un projectile de plus par action.
      const shards =
        spell.id === 'forceBarrage' ? actions * (1 + (spell.heighten?.shards ?? 0) * steps) : 1;
      let amount = 0;
      const texts: string[] = [];
      for (let i = 0; i < shards; i++) {
        const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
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
      return;
    }
    case 'electricArc':
    case 'causticBlast':
    case 'breatheFire': {
      const dmg = dmgAt;
      if (!dmg) return;
      // Les dégâts d'un sort sont lancés une seule fois pour toutes les cibles.
      const roll = rollDice(ctx, dmg.count, dmg.sides, dmg.flat ?? 0);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${dmgLabel(dmg.type)} = ${roll.total}.`);
      const area = spell.targeting !== 'enemy';
      for (const t of targets) {
        if (t.dead) continue;
        const cover = area
          ? spell.targeting === 'cone'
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
      });
      for (const t of targets) greaseCheck(ctx, t, r.dc);
      return;
    }
    case 'heal': {
      const t = templateOf(ctx.world, caster);
      const sides = t.abilities.healingHands ? 10 : 8;
      const roll = rollDice(ctx, 1, sides);
      const amount = roll.total + (actions === 2 ? 8 : 0);
      log(ctx, 'damage', `Guérison : ${roll.text}${actions === 2 ? ' + 8' : ''} = ${amount} PV.`);
      for (const target of targets) {
        if (target.dead) continue;
        heal(ctx, target, amount, 'Guérison', true);
      }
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
      fail('not_allowed', `Effet de ${spell.name} non codé.`);
  }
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
