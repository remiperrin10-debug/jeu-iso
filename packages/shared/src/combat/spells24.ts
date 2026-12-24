/**
 * Sorts ajoutés le 24/12/2026 (Player Core et Player Core 2, relevés sur Archives of Nethys) :
 * rangs 2 et 3 : Brume, Flamme flottante, Poigne acide, Toile, Mur d'épines, Lien terrestre,
 * Paralysie ; rang 4 : Mur de feu, Tempête d'armes, Confusion, Vol, Translocation, Résilience de la
 * montagne ; rang 5 : Mur de pierre, Blizzard hurlant, Nuage toxique, Pointe d'empalement,
 * Invocation d'esprits. Les zones qui durent sont dans combat/zones.ts.
 */
import { DAMAGE_TYPE_LABELS, spellDamageAt } from '../data/spells.ts';
import type { SpellDef } from '../data/spells.ts';
import { WEAPONS } from '../data/items.ts';
import { isSuccess } from '../rules/checks.ts';
import { coverBetween, mapOf } from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, Zone } from '../state/types.ts';
import { forgetVision } from '../vision/view.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  areaCoverBonus,
  face,
  log,
  rollCheck,
  rollDice,
  saveParts,
  templateOf,
  tryShieldBlock,
} from './core.ts';
import { addEffect, dropEffect } from './effects.ts';
import { heldWeaponOf } from './spells10.ts';
import type { SpellResolution } from './spells.ts';
import { basicSaveFactor } from './spells.ts';
import type { SpellExtra } from './spells11.ts';
import { addSpellStatus } from './spells11.ts';
import { pushCreature } from './summons.ts';
import { burnZone, enterZones } from './zones.ts';

/** Profil d'une section du Mur de pierre (une case ; règle : 50 PV et Solidité 14 par section). */
export const STONE_WALL_TEMPLATE = 'mur-de-pierre';

const label = (type: string): string => DAMAGE_TYPE_LABELS[type] ?? type;

/** Applique le sort s'il est de ce lot. */
export function applySpell24(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: Creature[],
  r: SpellResolution,
  rank: number,
  extra: SpellExtra = {},
): boolean {
  const s = ctx.s;
  const round = s.combat?.round ?? 0;
  const dmg = spellDamageAt(spell, rank);
  const first = targets[0];
  const minute = { sourceId: caster.id, endsRound: round + 10 };
  const zone = (kind: Zone['kind'], more: Partial<Zone> = {}): Zone => {
    const z: Zone = {
      id: `${spell.id}-${caster.id}-${round}-${s.rev}-${s.zones.length}`,
      kind,
      spellId: spell.id,
      mapId: caster.mapId,
      cells: r.columns.map((c) => ({ x: c.x, y: c.y, layer: 0 })),
      dc: r.dc,
      casterId: caster.id,
      endsRound: round + (spell.durationRounds ?? 10),
      rank,
      ...more,
    };
    s.zones.push(z);
    return z;
  };
  const damageOf = (): NonNullable<Zone['damage']> => ({
    count: dmg?.count ?? 1,
    sides: dmg?.sides ?? 6,
    type: dmg?.type ?? 'fire',
  });
  const save = (t: Creature, incapacitation = false): ReturnType<typeof rollCheck> =>
    rollCheck(ctx, t, saveParts(ctx.world, t, spell.save ?? 'reflex'), r.dc, {
      label: `${{ fortitude: 'Vigueur', reflex: 'Réflexes', will: 'Volonté' }[spell.save ?? 'reflex']} contre ${spell.name}`,
      sourceId: caster.id,
      ...(incapacitation ? { incapacitationRank: rank } : {}),
    });

  switch (spell.id) {
    case 'mist':
      zone('mist');
      forgetVision(s);
      log(ctx, 'info', 'Une brume épaisse tombe : tout y est masqué, dans les deux sens.');
      return true;
    case 'web': {
      zone('web');
      log(ctx, 'info', 'Une toile collante couvre la zone (terrain difficile).');
      return true;
    }
    case 'floatingFlame': {
      const at = r.columns[0];
      const z = zone('flame', {
        damage: damageOf(),
        sustainedRound: round,
        ...(at ? { center: { x: at.x, y: at.y, layer: 0 } } : {}),
      });
      burnZone(ctx, z, true);
      return true;
    }
    case 'invokeSpirits': {
      const at = r.point;
      const z = zone('spirits', {
        damage: damageOf(),
        extraDamage: { ...damageOf(), type: 'void' },
        sustainedRound: round,
        ...(at ? { center: { x: at.x, y: at.y, layer: 0 } } : {}),
      });
      burnZone(ctx, z, true);
      return true;
    }
    case 'toxicCloud':
      zone('cloud', {
        damage: damageOf(),
        ...(r.point ? { center: { x: r.point.x, y: r.point.y, layer: 0 } } : {}),
      });
      forgetVision(s);
      log(ctx, 'info', 'Un nuage toxique roule sur la zone : qui y commence son tour suffoque.');
      return true;
    case 'wallOfThorns':
    case 'wallOfFire': {
      const thorns = spell.id === 'wallOfThorns';
      const cells = r.columns;
      const z = zone(thorns ? 'thorns' : 'fire', {
        damage: damageOf(),
        cells: cells.map((c) => ({ x: c.x, y: c.y, layer: 0 })),
      });
      log(ctx, 'info', `${spell.name} : ${cells.length} cases.`);
      // Qui se trouve déjà sur les cases du mur de feu est brûlé.
      if (!thorns)
        for (const t of s.creatures.filter((c) => !c.dead && !c.structure && c.mapId === z.mapId))
          if (z.cells.some((k) => k.x === t.pos.x && k.y === t.pos.y))
            enterZones(ctx, t, t.pos, null, new Set());
      return true;
    }
    case 'wallOfStone': {
      const cells = r.columns;
      const t = ctx.world.templates[STONE_WALL_TEMPLATE];
      if (!t) return true;
      const index = mapOf(ctx.world, caster);
      cells.forEach((p, i) => {
        const cell = index.cellsAt(p.x, p.y).find((c) => c.walkable);
        s.creatures.push(
          newCreature(
            t,
            `mur-${round}-${s.rev}-${i}`,
            t.name,
            caster.mapId,
            { x: p.x, y: p.y, layer: cell?.layer ?? 0 },
            'fortin',
          ),
        );
      });
      forgetVision(s);
      log(ctx, 'info', `Un mur de pierre sort du sol sur ${cells.length} cases.`);
      return true;
    }
    case 'acidGrip': {
      if (!first || !dmg) return true;
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      addSpellStatus(caster, extra, roll);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${label(dmg.type)} = ${roll.total}.`);
      const degree = save(first);
      if (degree === 'critSuccess') return true;
      const crit = degree === 'critFailure';
      applyDamage(ctx, first, Math.floor(roll.total * basicSaveFactor(degree)), crit, 0, dmg.type);
      if (first.dead || !s.creatures.includes(first)) return true;
      if (!isSuccess(degree)) {
        const slow = Math.min(10, first.speedFeet - 5);
        first.persistent.push({
          amount: 0,
          type: 'acid',
          dice: { count: 1 + Math.floor((rank - 2) / 2), sides: 6 },
          ...(slow > 0 ? { slowFeet: slow } : {}),
        });
        if (slow > 0) first.speedFeet -= slow;
        ctx.events.push({ type: 'conditionChanged', creatureId: first.id, text: 'Acide (−10 ft)' });
      }
      pushCreature(ctx, caster, first, crit ? 20 : degree === 'failure' ? 10 : 5);
      return true;
    }
    case 'earthbind': {
      if (!first) return true;
      const degree = save(first);
      if (degree === 'critSuccess') return true;
      const land = templateOf(ctx.world, first).landSpeedFeet ?? 5;
      // Réussite : ramenée au sol, elle pourra repartir à son tour ; échec : 1 round sans voler.
      const until =
        degree === 'success'
          ? { sourceId: first.id, endsRound: round }
          : { sourceId: caster.id, endsRound: round + (degree === 'critFailure' ? 10 : 1) };
      addEffect(ctx, first, { kind: 'grounded', value: 1, label: 'Cloué au sol', ...until });
      if (land < first.speedFeet)
        addEffect(ctx, first, {
          kind: 'speed',
          value: land - first.speedFeet,
          label: `Au sol (${land} ft)`,
          ...until,
        });
      log(ctx, 'info', `${first.name} est ramené au sol.`);
      return true;
    }
    case 'paralyze': {
      if (!first) return true;
      const t = templateOf(ctx.world, first);
      if (t.immunities?.includes('paralyzed') || (t.traits ?? []).includes('mindless')) {
        log(ctx, 'info', `${first.name} ne peut pas être paralysé.`);
        return true;
      }
      const degree = save(first, true);
      if (degree === 'critSuccess') return true;
      if (degree === 'success') {
        first.stunned = Math.max(first.stunned ?? 0, 1);
        ctx.events.push({ type: 'conditionChanged', creatureId: first.id, text: 'Étourdi 1' });
        return true;
      }
      const crit = degree === 'critFailure';
      addEffect(ctx, first, {
        kind: 'paralyzed',
        value: 1,
        label: 'Paralysé',
        sourceId: caster.id,
        endsRound: round + (crit ? 4 : 1),
        dc: r.dc,
        ...(crit ? { saveEnds: 'shorten' as const } : {}),
      });
      log(ctx, 'info', `${first.name} est paralysé pour ${crit ? '4 rounds' : '1 round'}.`);
      return true;
    }
    case 'confusion': {
      if (!first) return true;
      if ((templateOf(ctx.world, first).traits ?? []).includes('mindless')) {
        log(ctx, 'info', `${first.name}, sans esprit, ne peut pas être confus.`);
        return true;
      }
      const degree = save(first);
      if (degree === 'critSuccess') return true;
      if (degree === 'success') {
        first.stunned = Math.max(first.stunned ?? 0, 1);
        ctx.events.push({ type: 'conditionChanged', creatureId: first.id, text: 'Étourdi 1' });
        return true;
      }
      addEffect(ctx, first, {
        kind: 'confused',
        value: 1,
        label: 'Confus',
        ...minute,
        dc: r.dc,
        ...(degree === 'failure' ? { saveEnds: 'end' as const } : {}),
      });
      return true;
    }
    case 'fly': {
      if (!first) return true;
      addEffect(ctx, first, {
        kind: 'flying',
        value: 1,
        label: 'Vole',
        sourceId: caster.id,
        endsRound: round + (spell.durationRounds ?? 50),
      });
      if (first.speedFeet < 20)
        addEffect(ctx, first, {
          kind: 'speed',
          value: 20 - first.speedFeet,
          label: 'Vol (20 ft)',
          sourceId: caster.id,
          endsRound: round + (spell.durationRounds ?? 50),
        });
      log(ctx, 'info', `${first.name} s’élève : il passe au-dessus des murs et du relief.`);
      return true;
    }
    case 'translocate': {
      const p = r.point;
      if (!p) return true;
      const from = { ...caster.pos };
      caster.pos = { ...p };
      caster.cover = 'none';
      caster.restraint = null;
      face(caster, { x: p.x + (p.x - from.x), y: p.y + (p.y - from.y), layer: p.layer });
      ctx.events.push({ type: 'teleported', creatureId: caster.id, from, to: { ...p } });
      forgetVision(s);
      log(ctx, 'info', `${caster.name} se déplace d’un battement de cils.`);
      return true;
    }
    case 'mountainResilience': {
      if (!first) return true;
      for (const type of ['bludgeoning', 'piercing', 'slashing'])
        addEffect(ctx, first, {
          kind: 'resistance',
          value: 5,
          damageType: type,
          label: `Résistance 5 (${label(type)})`,
          sourceId: caster.id,
          endsRound: round + 200,
        });
      return true;
    }
    case 'weaponStorm': {
      const id = heldWeaponOf(caster);
      const w = id ? WEAPONS[id] : undefined;
      const sides = w
        ? w.twoHand && !(caster.oneHanded ?? []).includes(w.id)
          ? w.twoHand
          : w.die
        : 4;
      const type = w?.damageType ?? 'bludgeoning';
      areaDamage(ctx, caster, spell, targets, r, dmg?.count ?? 4, sides, type, extra);
      return true;
    }
    case 'howlingBlizzard': {
      if (!dmg) return true;
      areaDamage(ctx, caster, spell, targets, r, dmg.count, dmg.sides, dmg.type, extra);
      zone('snow', { endsRound: round + 1 });
      return true;
    }
    case 'impalingSpike': {
      if (!first || !dmg) return true;
      const roll = rollDice(ctx, dmg.count, dmg.sides);
      addSpellStatus(caster, extra, roll);
      log(ctx, 'damage', `${spell.name} : ${roll.text} ${label(dmg.type)} = ${roll.total}.`);
      const degree = save(first);
      const crit = degree === 'critFailure';
      const amount = Math.floor(roll.total * basicSaveFactor(degree));
      if (amount > 0) applyDamage(ctx, first, amount, crit, 0, dmg.type);
      if (isSuccess(degree) || first.dead || !s.creatures.includes(first)) return true;
      addEffect(ctx, first, {
        kind: 'immobilized',
        value: 1,
        label: 'Empalé',
        dc: r.dc,
        ...minute,
      });
      if (crit)
        addEffect(ctx, first, {
          kind: 'offGuard',
          value: 1,
          label: 'Empalé (au dépourvu)',
          ...minute,
        });
      return true;
    }
    default:
      return false;
  }
}

/** Dégâts de zone avec jet de Réflexes de base (un seul jet de dégâts pour tous). */
function areaDamage(
  ctx: Ctx,
  caster: Creature,
  spell: SpellDef,
  targets: Creature[],
  r: SpellResolution,
  count: number,
  sides: number,
  type: string,
  extra: SpellExtra,
): void {
  const roll = rollDice(ctx, count, sides);
  addSpellStatus(caster, extra, roll);
  log(ctx, 'damage', `${spell.name} : ${roll.text} ${label(type)} = ${roll.total}.`);
  for (const t of targets) {
    if (t.dead || t.id === caster.id) continue;
    const cover = coverBetween(ctx.s, ctx.world, caster, t);
    const degree = rollCheck(
      ctx,
      t,
      saveParts(ctx.world, t, 'reflex', areaCoverBonus(t, cover)),
      r.dc,
      { label: `Réflexes contre ${spell.name}`, sourceId: caster.id },
    );
    const amount = Math.floor(roll.total * basicSaveFactor(degree));
    if (amount <= 0) continue;
    const blocked = tryShieldBlock(ctx, t, amount, type !== 'cold');
    applyDamage(ctx, t, amount - blocked, degree === 'critFailure', blocked, type);
  }
}

/**
 * Fin du tour de `c` : nouveau jet contre une Paralysie (critique : 4 rounds) ou une Confusion.
 */
export function savesAtTurnEnd(ctx: Ctx, c: Creature): void {
  for (const e of [...(c.effects ?? [])]) {
    if (!e.saveEnds || c.dead) continue;
    const degree = rollCheck(ctx, c, saveParts(ctx.world, c, 'will'), e.dc ?? 15, {
      label: `Volonté contre ${e.label}`,
    });
    if (!isSuccess(degree)) continue;
    if (e.saveEnds === 'end' || degree === 'critSuccess') {
      dropEffect(ctx, c, e);
      log(ctx, 'info', `${c.name} se ressaisit.`);
    } else e.endsRound = (e.endsRound ?? 0) - 1;
  }
}
