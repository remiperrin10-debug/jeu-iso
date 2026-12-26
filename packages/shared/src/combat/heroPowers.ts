/**
 * Pouvoirs des héros de la survie (26/12/2026, survival/heroes.ts) : le retour de Vesper, l'ombre de
 * Grisk, les serments d'Ost. Inventions du jeu, sauf la Frappe de représailles du champion
 * (Player Core 2 p. 92).
 */
import { buildHeroTemplate, HERO_TEMPLATE_ID, curriculumSpells } from '../survival/hero.ts';
import { hasKit, hasTrait, hasVariant } from '../survival/heroes.ts';
import { fearless, hasPact } from '../survival/relics.ts';
import { spellById } from '../data/spells.ts';
import { weaponById } from '../data/items.ts';
import type { WeaponDef } from '../data/items.ts';
import type { Pos } from '../grid/types.ts';
import { toPos } from '../grid/mapIndex.ts';
import {
  canAct,
  coverBetween,
  coverOnLine,
  distanceFeet,
  inMeleeReach,
  mapOf,
  zOf,
} from '../rules/geometry.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, Intent, World } from '../state/types.ts';
import { worldFor } from '../state/world.ts';
import { attacksOf } from '../inventory/hands.ts';
import { maxHpOf } from './conditions.ts';
import { addEffect } from './effects.ts';
import type { Ctx } from './core.ts';
import {
  applyDamage,
  decide,
  fail,
  log,
  occupant,
  performStrike,
  rollDice,
  templateOf,
} from './core.ts';

const heroOf = (s: GameState): Creature | undefined =>
  s.creatures.find((c) => c.id === s.survival?.heroId);

/** Profil du héros recalculé (niveau, cartes, serments, sorts oubliés) ; ses PV ne changent pas. */
export function remakeHero(ctx: Ctx): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.hero) return;
  const built = buildHeroTemplate(run.hero, run.level ?? 3);
  // Pacte « Chair offerte ».
  const t = hasPact(s, 'chair') ? { ...built, hpMax: Math.max(1, built.hpMax - 10) } : built;
  s.customTemplates = { ...(s.customTemplates ?? {}), [HERO_TEMPLATE_ID]: t };
  ctx.world = worldFor(ctx.world, s);
}

// --- Vesper ------------------------------------------------------------------------------------

/** Sorts préparés qu'elle peut encore oublier, avec le rang de l'emplacement (ceux d'école restent). */
function forgettable(s: GameState, hero: Creature): { id: string; rank: number }[] {
  const spec = s.survival?.hero;
  if (!spec) return [];
  const school = curriculumSpells(spec.school, 10);
  const out = new Map<string, number>();
  for (const x of hero.spellcasting?.slots ?? []) {
    if (x.kind !== 'normal' || !x.spellId || school.includes(x.spellId)) continue;
    if (spec.forgotten?.includes(x.spellId)) continue;
    out.set(x.spellId, Math.max(out.get(x.spellId) ?? 0, x.rank));
  }
  return [...out].map(([id, rank]) => ({ id, rank }));
}

/** Combien de fois elle peut encore se relever cette vague (affichage). */
export const returnsLeft = (s: GameState): number => {
  const hero = heroOf(s);
  if (!hero || !hasKit(s, 'vesper')) return 0;
  const free = hasTrait(s, 'heure') && !(s.survival?.returns ?? 0) ? 1 : 0;
  const n = forgettable(s, hero).length;
  return free + Math.ceil(n / (hasVariant(s, 'vesper', 'b') ? 2 : 1));
};

/** Vesper tombe à 0 PV : elle se relève, et oublie. Faux : elle n'a plus rien à oublier. */
export function comeBack(ctx: Ctx, hero: Creature): boolean {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.hero || hero.id !== run.heroId || !hasKit(s, 'vesper')) return false;
  const free = hasTrait(s, 'heure') && !(run.returns ?? 0);
  const left = forgettable(s, hero);
  if (!free && left.length === 0) return false;
  const gone: { id: string; rank: number }[] = [];
  const low = hasTrait(s, 'marge');
  for (let i = 0; !free && i < (hasVariant(s, 'vesper', 'b') ? 2 : 1) && left.length > 0; i++) {
    const rank = low ? Math.min(...left.map((x) => x.rank)) : Math.max(...left.map((x) => x.rank));
    const pool = left.filter((x) => x.rank === rank);
    const lost = pool[ctx.dice.die(pool.length) - 1];
    if (!lost) break;
    gone.push(lost);
    left.splice(left.indexOf(lost), 1);
  }
  run.returns = (run.returns ?? 0) + 1;
  if (gone.length > 0) {
    const ids = gone.map((x) => x.id);
    run.hero = { ...run.hero, forgotten: [...(run.hero.forgotten ?? []), ...ids] };
    for (const x of hero.spellcasting?.slots ?? []) if (ids.includes(x.spellId)) x.used = true;
    remakeHero(ctx);
  }
  const max = maxHpOf(ctx.world, hero);
  hero.hp = Math.max(
    1,
    hasTrait(s, 'cendre')
      ? Math.floor(max / 2)
      : hasVariant(s, 'vesper', 'a')
        ? 1
        : Math.floor(max / 3),
  );
  hero.persistent = [];
  const lost = gone.map((x) => spellById(x.id).name).join(', ');
  ctx.events.push({
    type: 'reaction',
    creatureId: hero.id,
    name: lost ? `Elle revient, et oublie : ${lost}` : 'Elle revient',
  });
  ctx.events.push({ type: 'healed', creatureId: hero.id, amount: hero.hp });
  log(
    ctx,
    'reaction',
    `${hero.name} se relève avec ${hero.hp} PV. ${
      gone.length > 0 ? `Elle a oublié : ${lost}.` : 'Elle n’a rien oublié, cette fois.'
    }`,
  );
  if (hasTrait(s, 'dernier-mot')) run.lastWord = true;
  if (hasTrait(s, 'sans-visage'))
    addEffect(ctx, hero, {
      kind: 'blur',
      value: 1,
      label: 'Sans visage (masquée)',
      sourceId: hero.id,
      endsRound: 999,
    });
  if (hasTrait(s, 'glas'))
    for (const c of s.creatures)
      if (c.side === 'party' && !c.dead && !c.structure && !c.summon && c.id !== hero.id)
        c.tempHp = Math.max(c.tempHp, 8);
  const near = (ft: number): Creature[] =>
    s.creatures.filter(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        !c.structure &&
        c.mapId === hero.mapId &&
        distanceFeet(c.pos, hero.pos) <= ft,
    );
  if (hasTrait(s, 'regard'))
    for (const c of near(15)) if (!fearless(s, c)) c.frightened = Math.max(c.frightened, 2);
  if (hasVariant(s, 'vesper', 'b') && gone.length > 0) {
    const roll = rollDice(
      ctx,
      gone.reduce((n, x) => n + 1 + x.rank, 0),
      6,
    );
    log(ctx, 'damage', `La page brûle : ${roll.text} = ${roll.total} de feu à 10 ft.`);
    for (const c of near(10)) applyDamage(ctx, c, roll.total, false, 0, 'fire');
  }
  return true;
}

/** Carnet sans auteur : dégâts ajoutés à ses sorts par ce qu'elle a oublié. */
export function forgottenDamage(s: GameState): number {
  if (!hasKit(s, 'vesper')) return 0;
  const n = (s.survival?.hero?.forgotten ?? []).length;
  return hasTrait(s, 'encre-nuit') ? Math.min(10, 2 * n) : Math.min(5, n);
}

// --- Grisk -------------------------------------------------------------------------------------

export const SHADE_RANGE = 30;

/** L'ombre de Grisk, si elle est sortie. */
export const shadeOf = (s: GameState): Creature | undefined =>
  hasKit(s, 'grisk') ? s.creatures.find((c) => c.shade && !c.dead) : undefined;

/** L'ombre montre les PV de son maître. */
export function syncShade(ctx: Ctx): void {
  const shade = shadeOf(ctx.s);
  const hero = heroOf(ctx.s);
  if (shade && hero) shade.hp = Math.max(1, hero.hp);
}

/** Case où l'ombre peut aller, ou la raison du refus. */
export function shadeProblem(s: GameState, world: World, hero: Creature, to: Pos): string | null {
  const cell = mapOf(world, hero).cellAtPos(to);
  if (!cell || !cell.walkable) return 'Case impraticable.';
  const there = occupant(s, hero.mapId, to);
  if (there) return there.shade ? 'L’ombre y est déjà.' : 'Case occupée.';
  const range = hasTrait(s, 'longue-nuit') ? 60 : SHADE_RANGE;
  if (distanceFeet(hero.pos, to) > range) return `Case à plus de ${range} ft.`;
  const line = coverOnLine(s, world, hero.mapId, hero.pos, zOf(world, hero), to, cell.z, [
    hero.id,
    shadeOf(s)?.id ?? '',
  ]);
  return line === 'blocked' ? 'Il ne voit pas cette case.' : null;
}

/** « L'ombre tenue » : le premier déplacement de l'ombre à chaque tour ne coûte rien. */
export const shadeIsFree = (s: GameState): boolean =>
  hasVariant(s, 'grisk', 'a') && !s.combat?.shadeMoved;

export function moveShade(
  ctx: Ctx,
  hero: Creature,
  intent: Extract<Intent, { type: 'shade' }>,
): void {
  const s = ctx.s;
  const combat = s.combat;
  if (!combat || hero.id !== s.survival?.heroId || !hasKit(s, 'grisk'))
    fail('not_allowed', `${hero.name} n’a pas d’ombre à envoyer.`);
  const shade = shadeOf(s);
  if (intent.swap) {
    if (!hasVariant(s, 'grisk', 'b')) fail('not_allowed', 'Son ombre ne le laisse pas faire.');
    if (!shade) fail('not_allowed', 'Son ombre n’est pas sortie.');
    const [a, b] = [toPos(hero.pos), toPos(shade.pos)];
    hero.pos = b;
    shade.pos = a;
    ctx.events.push({ type: 'teleported', creatureId: hero.id, from: a, to: b });
    ctx.events.push({ type: 'teleported', creatureId: shade.id, from: b, to: a });
    log(ctx, 'info', `${hero.name} et son ombre échangent leurs places.`);
    return;
  }
  const to = intent.to;
  if (!to) fail('invalid_target', 'Choisissez une case.');
  const problem = shadeProblem(s, ctx.world, hero, to);
  if (problem) fail('invalid_target', problem);
  combat.shadeMoved = true;
  const at = { ...toPos(to), layer: mapOf(ctx.world, hero).cellAtPos(to)?.layer ?? to.layer };
  if (shade) {
    const from = toPos(shade.pos);
    shade.pos = at;
    ctx.events.push({ type: 'teleported', creatureId: shade.id, from, to: at });
  } else {
    const c = newCreature(
      templateOf(ctx.world, hero),
      `ombre-${s.rev + 1}`,
      `Ombre de ${hero.name}`,
      hero.mapId,
      at,
    );
    c.shade = true;
    c.side = 'party';
    c.color = '#1c1a22';
    c.facing = hero.facing;
    // Ni tour, ni durée : elle s'en va avec la vague (dismissAllSummons).
    c.summon = {
      casterId: hero.id,
      spellId: 'ombre',
      rank: 0,
      endsRound: 9999,
      sustainedRound: 9999,
    };
    c.inventory = hero.inventory.map((i) => ({ ...i }));
    c.held = [...hero.held];
    combat.reactionAvailable[c.id] = false;
    s.creatures.push(c);
    ctx.events.push({ type: 'summoned', creatureId: c.id, casterId: hero.id });
  }
  syncShade(ctx);
  log(ctx, 'info', `L’ombre de ${hero.name} se poste.`);
  if (hasTrait(s, 'personne') && !(hero.effects ?? []).some((e) => e.kind === 'blur'))
    addEffect(ctx, hero, {
      kind: 'blur',
      value: 1,
      label: 'Il n’y a personne (masqué)',
      sourceId: hero.id,
      endsRound: 999,
    });
}

/** Un coup sur l'ombre : Grisk en prend sa part. */
export function hurtShade(ctx: Ctx, shade: Creature, amount: number): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run || !hero || hero.dead || amount <= 0) return;
  if (hasTrait(s, 'ombre-epaisse') && !run.spared) {
    run.spared = true;
    log(ctx, 'reaction', `Ombre épaisse : le coup passe à travers ${shade.name}.`);
    return;
  }
  const share = hasVariant(s, 'grisk', 'a') ? amount : Math.ceil(amount / 2);
  log(ctx, 'damage', `${hero.name} subit ${share} dégâts à travers son ombre.`);
  applyDamage(ctx, hero, share, false);
  const by = s.creatures.find((c) => c.id === s.combat?.activeId);
  if (
    hasTrait(s, 'rire') &&
    by &&
    by.side === 'enemy' &&
    !by.dead &&
    distanceFeet(by.pos, shade.pos) <= 5
  ) {
    const roll = rollDice(ctx, 1, 6);
    log(ctx, 'damage', `Rire dans le noir : ${by.name} subit ${roll.total} dégâts mentaux.`);
    applyDamage(ctx, by, roll.total, false, 0, 'mental');
  }
}

/** L'ombre au contact de la cible : Grisk la prend au dépourvu. */
export function shadeBehind(s: GameState, attacker: Creature, target: Creature): boolean {
  if (attacker.id !== s.survival?.heroId) return false;
  const shade = shadeOf(s);
  return !!shade && shade.mapId === target.mapId && distanceFeet(shade.pos, target.pos) <= 5;
}

/** D'où part la dague : de sa place ou de celle de l'ombre, au mieux. */
export function throwerOf(
  s: GameState,
  world: World,
  attacker: Creature,
  target: Creature,
  weapon: WeaponDef,
): Creature {
  const shade = attacker.id === s.survival?.heroId ? shadeOf(s) : undefined;
  if (!shade || shade.id === target.id) return attacker;
  const cost = (c: Creature): number => {
    const cover = coverBetween(s, world, c, target);
    if (cover === 'blocked') return Infinity;
    const inc = Math.max(
      1,
      Math.ceil(distanceFeet(c.pos, target.pos) / (weapon.rangeIncrement ?? 10)),
    );
    if (inc > 6) return Infinity;
    return (
      2 * (inc - 1) +
      (cover === 'greater' ? 4 : cover === 'standard' ? 2 : cover === 'lesser' ? 1 : 0) -
      (c.shade ? (hasTrait(s, 'deux-mains') ? 3 : 0.5) : 0)
    );
  };
  return cost(shade) < cost(attacker) ? shade : attacker;
}

// --- Ost ---------------------------------------------------------------------------------------

/** Un garde meurt. Vrai : il s'est relevé (« La garnison debout »). */
export function guardFalls(ctx: Ctx, c: Creature): boolean {
  const s = ctx.s;
  const run = s.survival;
  if (!run || !hasKit(s, 'ost') || c.side !== 'party') return false;
  if (hasVariant(s, 'ost', 'b') && !run.roseUp) {
    run.roseUp = true;
    c.hp = maxHpOf(ctx.world, c);
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'La garnison debout' });
    log(ctx, 'reaction', `${c.name} répond à l’appel, et se relève.`);
    return true;
  }
  run.fallen = (run.fallen ?? 0) + 1;
  run.oathDue = (run.oathDue ?? 0) + 1;
  const hero = heroOf(s);
  if (hero && !hero.dead) {
    log(ctx, 'reaction', `${c.name} laisse un serment à ${hero.name}.`);
    if (hasTrait(s, 'appel')) hero.tempHp = Math.max(hero.tempHp, 10);
  }
  return false;
}

/** « Voix sans bouche » : les gardes à 15 ft d'Ost. */
export function underCommand(s: GameState, c: Creature): boolean {
  if (!c.npcAlly || !hasTrait(s, 'commandement')) return false;
  const hero = heroOf(s);
  return !!hero && canAct(hero) && hero.mapId === c.mapId && distanceFeet(hero.pos, c.pos) <= 15;
}

/**
 * Frappe de représailles : un ennemi blesse un allié, tous deux à 15 ft : l'allié subit 2 + niveau
 * dégâts de moins ; si l'ennemi est à portée, une Frappe au corps à corps (Player Core 2 p. 92).
 * Hypothèse : seulement contre les Frappes ; un ouvrage n'est pas un allié.
 */
export function tryRetribution(
  ctx: Ctx,
  attacker: Creature,
  target: Creature,
  damage: number,
): { spared: number; strike: (() => void) | null } {
  const s = ctx.s;
  const combat = s.combat;
  const none = { spared: 0, strike: null };
  if (!combat || damage <= 0 || attacker.side === target.side || target.structure) return none;
  for (const c of s.creatures) {
    const t = templateOf(ctx.world, c);
    if (!t.abilities.retributiveStrike || c.shade || c.side !== target.side) continue;
    if (c.id === target.id || !canAct(c) || !combat.reactionAvailable[c.id]) continue;
    if (distanceFeet(c.pos, target.pos) > 15 || distanceFeet(c.pos, attacker.pos) > 15) continue;
    const spared = Math.min(damage, 2 + t.level);
    const melee = attacksOf(ctx.world, c).find((a) => weaponById(a.weaponId).kind === 'melee');
    const reach = !!melee && inMeleeReach(ctx.world, c, attacker);
    const use = decide(ctx, {
      creatureId: c.id,
      reaction: 'reactiveStrike',
      title: 'Frappe de représailles',
      text: `${attacker.name} va infliger ${damage} dégâts à ${target.name}. ${c.name} en évite ${spared}${reach ? ', et frappe en retour' : ' (l’ennemi est hors de sa portée)'}.`,
      defaultYes: c.reactions.reactiveStrike,
      otherId: attacker.id,
    });
    if (!use) continue;
    combat.reactionAvailable[c.id] = false;
    ctx.events.push({ type: 'reaction', creatureId: c.id, name: 'Frappe de représailles' });
    log(ctx, 'reaction', `${c.name} protège ${target.name} : ${spared} dégâts évités.`);
    return {
      spared,
      strike:
        reach && melee
          ? () => {
              if (!attacker.dead && canAct(c))
                performStrike(ctx, c, attacker, melee.weaponId, { reaction: true });
            }
          : null,
    };
  }
  return none;
}
