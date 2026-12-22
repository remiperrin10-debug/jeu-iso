/**
 * Lot 7, étape 3 : l'écran entre deux vagues du mode survie.
 *
 *  - Création du magicien (phase « setup ») : intention configureHero.
 *  - Après chaque vague repoussée : de l'or (10 po + 5 po par vague), une récompense à choisir
 *    parmi trois (un consommable, un renfort, un objet permanent), et une montée de niveau après
 *    les vagues 3 (niveau 4) et 7 (niveau 5).
 *  - L'intendant du fortin vend potions, parchemins, baguettes, runes +1, chausse-trappes, et
 *    engage des gardes. Les chausse-trappes achetées se posent d'un clic sur la carte.
 *
 * Hypothèses (à revoir à l'étape 4, équilibrage) : un garde coûte 10 po pour toute la run (pas de
 * prix dans les règles) ; 6 gardes au plus ; 16 pièges posés au plus ; les baguettes et la
 * Férocité orque reviennent à chaque vague (« une fois par jour » : la vague tient lieu de journée,
 * comme le repos complet). La réparation du fortin reste gratuite et automatique.
 */
import { WEAPONS } from '../data/items.ts';
import { COMPANION_IDS, companionSpec, companionTemplateId } from '../data/pregens.ts';
import { etchProblem, runeById } from '../data/runes.ts';
import { wornById } from '../data/worn.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { formatMoney, itemById } from '../data/equipment.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature, preparableSpells, prepareSlots, slotLayout } from '../state/initialState.ts';
import type { Creature, GameState, Intent, ItemStack } from '../state/types.ts';
import { worldFor } from '../state/world.ts';
import { moveToMap } from './field.ts';
import type { HeroSpec, LevelUpChoices, Reward } from './hero.ts';
import {
  DANGER_NAMES,
  PACTS,
  THREAT_THEMES,
  hasPact,
  pactById,
  repairedHp,
  themeById,
} from './threats.ts';
import type { Danger, PactOffer, Threat } from './threats.ts';
import { WAVE_COUNT } from './waves.ts';
import { forgetVision } from '../vision/view.ts';
import {
  ANCESTRIES,
  HERO_TEMPLATE_ID,
  SCHOOLS,
  buildHeroTemplate,
  heroSpecProblem,
} from './hero.ts';

export const GUARD_TEMPLATE = 'garde-fortin';
/** Hypothèse : engager un garde pour la run. */
export const GUARD_PRICE = 1000;
export const CALTROPS_PRICE = 30;
export const MAX_GUARDS = 6;
export const MAX_TRAPS = 16;
/** Lot 11 : un renfort (personnage joué, au niveau du magicien) : 80 po pour la run (hypothèse). */
export const COMPANION_PRICE = 8000;
/** Lot 11 : deux renforts au plus en même temps, en plus des gardes. */
export const MAX_COMPANIONS = 2;
/** Lot 11 : vagues après lesquelles la récompense « renfort » propose un personnage. */
export const COMPANION_REWARD_WAVES: readonly number[] = [2, 5, 8];
/** Vague repoussée → niveau atteint. */
export const LEVEL_UPS: Readonly<Record<number, number>> = { 3: 4, 7: 5 };

/** Or gagné en repoussant la vague (pièces de cuivre). */
export function waveGold(wave: number): number {
  return (10 + 5 * wave) * 100;
}

export interface ShopEntry {
  id: string;
  kind: 'item' | 'guard' | 'caltrops' | 'companion';
  name: string;
  description: string;
  price: number;
  /** Proposé à partir de cette vague repoussée. */
  minWave: number;
  category: 'consumable' | 'reinforcement' | 'permanent' | 'trap';
}

const itemEntry = (id: string, minWave: number): ShopEntry => {
  const def = itemById(id);
  return {
    id,
    kind: 'item',
    name: def.name,
    description: def.description,
    price: def.price,
    minWave,
    category: def.wand || def.permanent || def.rune || def.worn ? 'permanent' : 'consumable',
  };
};

/** Lot 11 : « renfort-kael » → « kael ». */
export function companionOfEntry(id: string): string | null {
  const c = id.startsWith('renfort-') ? id.slice('renfort-'.length) : '';
  return (COMPANION_IDS as readonly string[]).includes(c) ? c : null;
}

const companionEntry = (id: string): ShopEntry => {
  const spec = companionSpec(id);
  return {
    id: `renfort-${id}`,
    kind: 'companion',
    name: `${spec.name}, ${spec.summary.split(', ').slice(1).join(', ')}`,
    description: `${spec.summary} : renfort joué par vous, au niveau du magicien, pour la run. Mort, il ne revient pas ; à terre à la fin de la vague, il se relève à 1 PV. Prix : hypothèse du jeu.`,
    price: COMPANION_PRICE,
    minWave: 0,
    category: 'reinforcement',
  };
};

/** Catalogue de l'intendant. */
export const SHOP: readonly ShopEntry[] = [
  itemEntry('potion-soins-mineure', 0),
  itemEntry('potion-soins-inferieure', 3),
  itemEntry('parchemin-terreur', 0),
  itemEntry('parchemin-graisse', 0),
  itemEntry('parchemin-sommeil', 0),
  itemEntry('parchemin-armure-mystique', 0),
  itemEntry('parchemin-vrilles', 0),
  itemEntry('parchemin-piqure', 0),
  itemEntry('parchemin-elementaire', 3),
  itemEntry('parchemin-animal-2', 3),
  itemEntry('parchemin-boule-de-feu', 6),
  itemEntry('parchemin-lenteur', 6),
  itemEntry('baguette-projectile', 0),
  itemEntry('baguette-terreur', 0),
  itemEntry('baguette-souffle', 0),
  itemEntry('baguette-elementaire', 4),
  // Lot 10, étape 1 : nouveaux sorts arcaniques.
  itemEntry('parchemin-injonction', 0),
  itemEntry('parchemin-affaiblissement', 0),
  itemEntry('parchemin-couleurs', 0),
  itemEntry('parchemin-tonnerre', 0),
  itemEntry('parchemin-frappe-assuree', 0),
  itemEntry('parchemin-arme-runique', 0),
  itemEntry('parchemin-flou', 3),
  itemEntry('parchemin-explosion-sonore', 3),
  itemEntry('parchemin-resistance', 3),
  itemEntry('parchemin-rapidite', 6),
  itemEntry('parchemin-eclair', 6),
  itemEntry('parchemin-cecite', 6),
  itemEntry('baguette-tonnerre', 0),
  itemEntry('baguette-arme-runique', 0),
  itemEntry('baguette-flou', 4),
  // Lot 10, étape 2 : vision et contre-magie.
  itemEntry('parchemin-invisibilite', 3),
  itemEntry('parchemin-voir-invisible', 3),
  itemEntry('parchemin-vision-noir', 3),
  itemEntry('parchemin-tenebres', 3),
  itemEntry('parchemin-dissipation', 3),
  // Lot 10, étape 3 : runes (à graver depuis le sac), potions et élixirs. Les anciennes « rune
  // d'arme +1 » et « habits d'explorateur +1 » restent valables dans les parties en cours.
  itemEntry('rune-puissance-arme-1', 0),
  itemEntry('rune-frappe', 0),
  itemEntry('rune-puissance-armure-1', 0),
  itemEntry('rune-resilience', 3),
  itemEntry('rune-ombre', 3),
  itemEntry('rune-glissante', 3),
  itemEntry('rune-resistance-energie', 3),
  itemEntry('rune-effroyable', 3),
  itemEntry('rune-vitalisante', 3),
  itemEntry('rune-sanglante', 3),
  itemEntry('rune-enflammee', 4),
  itemEntry('rune-glaciale', 4),
  itemEntry('rune-electrique', 4),
  itemEntry('rune-tonnerre', 4),
  itemEntry('rune-corrosive', 4),
  itemEntry('rune-puissance-arme-2', 6),
  itemEntry('rune-puissance-armure-2', 6),
  itemEntry('potion-soins-moderee', 3),
  itemEntry('potion-invisibilite', 3),
  itemEntry('elixir-vie-mineur', 0),
  itemEntry('elixir-vie-inferieur', 3),
  itemEntry('elixir-vision-noir', 0),
  itemEntry('antidote-inferieur', 0),
  // Lot 10, étape 4 : objets portés.
  itemEntry('bracelets-deviation', 0),
  itemEntry('bracelet-vitesse', 0),
  itemEntry('gants-guerisseur', 2),
  itemEntry('ceinture-levage', 2),
  itemEntry('masque-demon', 2),
  itemEntry('bottes-bond', 4),
  {
    id: 'garde',
    kind: 'guard',
    name: 'Engager un garde',
    description:
      'Un garde du fortin (niveau 1, matraque et arbalète) rejoint la défense pour la run. Prix : hypothèse du jeu.',
    price: GUARD_PRICE,
    minWave: 0,
    category: 'reinforcement',
  },
  // Lot 11 : les renforts (deux au plus en même temps).
  ...COMPANION_IDS.map(companionEntry),
  {
    id: 'chausse-trappes',
    kind: 'caltrops',
    name: 'Chausse-trappes',
    description:
      'À poser d’un clic dans la cour ou devant les murs : Acrobaties DD 14, sinon 1d4 perforants, saignement 1 et −5 ft (Player Core p. 287).',
    price: CALTROPS_PRICE,
    minWave: 0,
    category: 'trap',
  },
];

/** Case du cœur à défendre. */
function heartPos(s: GameState): Pos {
  const [x, y] = survivalMapOf(s).heart;
  return { x, y, layer: 0 };
}

function heroOf(s: GameState): Creature | undefined {
  const run = s.survival;
  return run ? s.creatures.find((c) => c.id === run.heroId) : undefined;
}

function owns(s: GameState, itemId: string): boolean {
  const hero = heroOf(s);
  return (
    !!hero?.inventory.some((i) => i.itemId === itemId) ||
    !!s.survival?.hero?.permanent?.includes(itemId) ||
    !!runeUseless(s, itemId)
  );
}

/** Lot 10, étape 3 : pourquoi cette rune ne servirait à rien au magicien (déjà gravée…), ou null. */
function runeUseless(s: GameState, itemId: string): string | null {
  const def = itemById(itemId);
  const rune = def.rune ? runeById(def.rune) : undefined;
  const hero = heroOf(s);
  if (!rune || !hero) return null;
  const weaponId = hero.held.find((id) => !!WEAPONS[id] && !WEAPONS[id]?.natural);
  const problem = etchProblem(hero, rune, weaponId);
  // Une rune de propriété en attente d'une rune de puissance reste en vente.
  return problem && !problem.startsWith('Il faut') && !problem.includes('il faut') ? problem : null;
}

function aliveGuards(s: GameState): number {
  return s.creatures.filter((c) => c.npcAlly && !c.dead && c.mapId === survivalMapOf(s).id).length;
}

/** Lot 11 : renforts encore en vie. */
export function aliveCompanions(s: GameState): Creature[] {
  return s.creatures.filter((c) => !!c.companion && !c.dead);
}

/** Lot 11 : pourquoi ce renfort ne peut pas rejoindre la défense, ou null. */
function companionProblem(s: GameState, id: string): string | null {
  const c = s.creatures.find((x) => x.companion === id);
  const name = companionSpec(id).name;
  if (c?.dead) return `${name} est mort : il ne reviendra pas.`;
  if (c) return `${name} défend déjà ${survivalMapOf(s).the}.`;
  if (aliveCompanions(s).length >= MAX_COMPANIONS) return `${MAX_COMPANIONS} renforts au plus.`;
  return null;
}

/** Lot 11 : niveau des renforts : celui du magicien. */
function companionLevel(ctx: Ctx): number {
  const run = ctx.s.survival;
  const hero = heroOf(ctx.s);
  return run?.level ?? (hero ? templateOf(ctx.world, hero).level : 3);
}

/** Raison pour laquelle l'entrée n'est pas en vente maintenant, ou null. */
export function shopProblem(s: GameState, e: ShopEntry): string | null {
  const run = s.survival;
  if (!run) return 'Pas de run de survie.';
  if (run.wave < e.minWave) return `Disponible après la vague ${e.minWave}.`;
  if (e.kind === 'guard' && aliveGuards(s) >= MAX_GUARDS) return `${MAX_GUARDS} gardes au plus.`;
  if (e.kind === 'companion') {
    const problem = companionProblem(s, companionOfEntry(e.id) ?? '');
    if (problem) return problem;
  }
  if (e.kind === 'item') {
    const def = itemById(e.id);
    const useless = runeUseless(s, e.id);
    if (useless) return useless;
    if ((def.wand || def.permanent || def.rune || def.worn) && owns(s, e.id))
      return 'Déjà possédé.';
    if (def.permanent && !run.hero) return 'Pas pour le magicien de l’essai de l’étape 2.';
  }
  if (s.money < priceOf(s, e)) return 'Pas assez d’or.';
  return null;
}

/** Prix du moment (pacte « Marché noir » : moitié plus cher). */
export function priceOf(s: GameState, e: ShopEntry): number {
  return hasPact(s, 'marche-noir') ? Math.ceil((e.price * 1.5) / 10) * 10 : e.price;
}

/** Or de la vague repoussée : moitié pour une menace prudente, moitié avec la « Dette de sang ». */
export function goldOf(s: GameState, wave: number): number {
  let gold = waveGold(wave);
  if (s.survival?.threat?.danger === 1) gold /= 2;
  if (hasPact(s, 'dette')) gold /= 2;
  return Math.round(gold / 10) * 10;
}

// ---------------------------------------------------------------------------------------------
// Récompenses
// ---------------------------------------------------------------------------------------------

function pick<T>(ctx: Ctx, list: readonly T[]): T | undefined {
  if (list.length === 0) return undefined;
  return list[ctx.dice.die(list.length) - 1];
}

const itemReward = (kind: Reward['kind'], id: string, qty = 1): Reward => {
  const def = itemById(id);
  return {
    kind,
    id,
    qty,
    label: qty > 1 ? `${def.name} ×${qty}` : def.name,
    description: def.description,
  };
};

const goldReward = (kind: Reward['kind'], po: number): Reward => ({
  kind,
  id: 'or',
  qty: po * 100,
  label: `Bourse de ${po} po`,
  description: 'De l’or pour l’intendant.',
});

/**
 * Lot 10, étape 4 : butin des ennemis d'une vague, mis dans le sac du magicien : un consommable
 * (potion ou élixir, selon la vague) ; et, si un ennemi d'élite est tombé, le coffre du chef : une
 * rune ou un objet porté de niveau au plus égal à celui du magicien + 1, qu'il n'a pas déjà.
 */
export function dropWaveLoot(ctx: Ctx, wave: number, fallen: readonly Creature[]): void {
  const s = ctx.s;
  const hero = heroOf(s);
  if (!hero) return;
  const tier =
    wave >= 7
      ? [
          'potion-soins-moderee',
          'elixir-vie-inferieur',
          'potion-invisibilite',
          'antidote-inferieur',
        ]
      : wave >= 4
        ? [
            'potion-soins-inferieure',
            'potion-invisibilite',
            'elixir-vie-mineur',
            'elixir-vision-noir',
          ]
        : ['potion-soins-mineure', 'elixir-vie-mineur', 'antidote-inferieur', 'elixir-vision-noir'];
  const got: string[] = [];
  const first = pick(ctx, tier);
  if (first) {
    addItem(ctx, hero, first, 1);
    got.push(itemById(first).name);
  }
  if (fallen.some((c) => c.templateId.endsWith('-elite'))) {
    const level = templateOf(ctx.world, hero).level + 1;
    const pool = SHOP.filter((e) => {
      if (e.kind !== 'item') return false;
      const def = itemById(e.id);
      const lvl = def.rune
        ? runeById(def.rune)?.level
        : def.worn
          ? wornById(def.worn)?.level
          : null;
      return lvl !== null && lvl !== undefined && lvl <= level && !owns(s, e.id);
    });
    const chest = pick(ctx, pool);
    if (chest) {
      addItem(ctx, hero, chest.id, 1);
      got.push(`${itemById(chest.id).name} (coffre du chef)`);
    }
  }
  if (got.length > 0) log(ctx, 'info', `Butin de la vague ${wave} : ${got.join(', ')}.`);
}

/** Trois récompenses (une par catégorie) après la vague `wave`. */
export function rollRewards(ctx: Ctx, wave: number): Reward[] {
  const s = ctx.s;
  const consumables: Reward[] = [
    itemReward('consumable', wave >= 3 ? 'potion-soins-inferieure' : 'potion-soins-mineure', 2),
    ...SHOP.filter((e) => e.id.startsWith('parchemin-') && wave >= e.minWave).map((e) =>
      itemReward('consumable', e.id),
    ),
    {
      kind: 'consumable',
      id: 'chausse-trappes',
      qty: 4,
      label: 'Chausse-trappes ×4',
      description: 'Quatre pièges à poser d’un clic avant la prochaine vague.',
    },
  ];
  const room = MAX_GUARDS - aliveGuards(s);
  const recruits = Math.min(room, wave >= 6 ? 2 : 1);
  // Lot 11 : après les vagues 2, 5 et 8, la récompense « renfort » est un personnage.
  const companions = COMPANION_REWARD_WAVES.includes(wave)
    ? COMPANION_IDS.filter((id) => !companionProblem(s, id))
    : [];
  const companion = pick(ctx, companions);
  const reinforcement: Reward = companion
    ? {
        kind: 'reinforcement',
        id: `renfort-${companion}`,
        qty: 1,
        label: `${companionSpec(companion).name} rejoint la défense`,
        description: `${companionSpec(companion).summary} : un renfort joué par vous, au niveau du magicien.`,
      }
    : recruits > 0
      ? {
          kind: 'reinforcement',
          id: 'garde',
          qty: recruits,
          label: recruits > 1 ? 'Deux recrues' : 'Une recrue',
          description: `${recruits > 1 ? 'Deux gardes' : 'Un garde'} du fortin (niveau 1, matraque et arbalète) rejoi${recruits > 1 ? 'gnent' : 'nt'} la défense.`,
        }
      : goldReward('reinforcement', 25);
  const permanents = SHOP.filter(
    (e) => e.category === 'permanent' && wave >= e.minWave && !owns(s, e.id),
  )
    .filter((e) => !itemById(e.id).permanent || !!s.survival?.hero)
    .map((e) => itemReward('permanent', e.id));
  return [
    pick(ctx, consumables) ?? goldReward('consumable', 10),
    reinforcement,
    pick(ctx, permanents) ?? goldReward('permanent', 30),
  ];
}

// ---------------------------------------------------------------------------------------------
// Effets d'un achat ou d'une récompense
// ---------------------------------------------------------------------------------------------

function addItem(ctx: Ctx, hero: Creature, itemId: string, qty: number): void {
  const stack = hero.inventory.find((i: ItemStack) => i.itemId === itemId);
  if (stack) stack.qty += qty;
  else hero.inventory.push({ itemId, qty });
  ctx.events.push({ type: 'itemsChanged', creatureId: hero.id, text: itemById(itemId).name });
  const def = itemById(itemId);
  const run = ctx.s.survival;
  if (def.permanent && run?.hero) {
    run.hero = { ...run.hero, permanent: [...(run.hero.permanent ?? []), itemId] };
    rebuildHero(ctx, false);
  }
}

/** Un garde de plus, à son poste s'il est libre, sinon dans la cour près du cœur. */
function recruitGuard(ctx: Ctx): void {
  const s = ctx.s;
  const t = ctx.world.templates[GUARD_TEMPLATE];
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!t || !index) fail('not_allowed', 'Garde introuvable.');
  const taken = (p: Pos): boolean =>
    s.creatures.some(
      (c) => c.mapId === survivalMapOf(s).id && !c.dead && c.pos.x === p.x && c.pos.y === p.y,
    ) || (s.traps ?? []).some((tr) => tr.pos.x === p.x && tr.pos.y === p.y);
  const spot = cellsByDistance(
    index,
    heartPos(s),
    (cell) => cell.walkable && cell.layer === 0 && survivalMapOf(s).inside(cell) && !taken(cell),
  ).map(toPos)[0];
  if (!spot) fail('not_allowed', 'Plus de place dans la cour.');
  let n = 1;
  while (s.creatures.some((c) => c.id === `garde-${n}`)) n++;
  const g = newCreature(t, `garde-${n}`, `${t.name} ${n}`, survivalMapOf(s).id, spot);
  s.creatures.push(g);
  log(ctx, 'info', `${g.name} rejoint la défense ${survivalMapOf(s).of}.`);
}

/**
 * Lot 11 : un renfort rejoint la défense, au niveau du magicien, dans la cour près du cœur. Il est
 * joué par le joueur (pas par l'IA, contrairement aux gardes).
 */
function recruitCompanion(ctx: Ctx, entryId: string): void {
  const s = ctx.s;
  const id = companionOfEntry(entryId);
  if (!id) fail('not_allowed', 'Renfort inconnu.');
  const problem = companionProblem(s, id);
  if (problem) fail('not_allowed', problem);
  const t = ctx.world.templates[companionTemplateId(id, companionLevel(ctx))];
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!t || !index) fail('not_allowed', 'Renfort introuvable.');
  const taken = (p: Pos): boolean =>
    s.creatures.some(
      (c) => c.mapId === survivalMapOf(s).id && !c.dead && c.pos.x === p.x && c.pos.y === p.y,
    ) || (s.traps ?? []).some((tr) => tr.pos.x === p.x && tr.pos.y === p.y);
  const spot = cellsByDistance(
    index,
    heartPos(s),
    (cell) => cell.walkable && cell.layer === 0 && survivalMapOf(s).inside(cell) && !taken(cell),
  ).map(toPos)[0];
  if (!spot) fail('not_allowed', 'Plus de place dans la cour.');
  const c = newCreature(t, id, companionSpec(id).name, survivalMapOf(s).id, spot);
  c.companion = id;
  s.creatures.push(c);
  log(ctx, 'info', `${c.name} (${t.summary}) rejoint la défense ${survivalMapOf(s).of}.`);
}

/** Lot 11 : les renforts suivent le niveau du magicien (montée de niveau). */
function levelCompanions(ctx: Ctx, level: number): void {
  for (const c of ctx.s.creatures) {
    if (!c.companion || c.dead) continue;
    const t = ctx.world.templates[companionTemplateId(c.companion, level)];
    if (!t) continue;
    const before = maxHpOf(ctx.world, c);
    c.templateId = t.id;
    c.speedFeet = t.speedFeet;
    c.hp = Math.max(1, Math.min(maxHpOf(ctx.world, c), c.hp + maxHpOf(ctx.world, c) - before));
    c.spellcasting = t.spellcasting
      ? {
          slots: prepareSlots(t, t.spellcasting.defaultPrepared),
          focusPoints: t.spellcasting.focus?.points ?? 0,
          bondUsed: false,
        }
      : null;
  }
}

function grant(
  ctx: Ctx,
  kind: 'item' | 'guard' | 'caltrops' | 'gold' | 'companion',
  id: string,
  qty: number,
) {
  const run = ctx.s.survival;
  const hero = heroOf(ctx.s);
  if (!run || !hero) fail('not_allowed', 'Pas de magicien.');
  if (kind === 'gold') {
    ctx.s.money += qty;
    ctx.events.push({ type: 'moneyChanged', delta: qty });
    return;
  }
  if (kind === 'guard') {
    for (let i = 0; i < qty; i++) recruitGuard(ctx);
    return;
  }
  if (kind === 'companion') {
    recruitCompanion(ctx, id);
    return;
  }
  if (kind === 'caltrops') {
    run.stock = { caltrops: (run.stock?.caltrops ?? 0) + qty };
    log(ctx, 'info', `Chausse-trappes à poser : ${run.stock.caltrops}.`);
    return;
  }
  addItem(ctx, hero, id, qty);
}

function requirePrep(ctx: Ctx): NonNullable<GameState['survival']> {
  const run = ctx.s.survival;
  if (!run) fail('not_allowed', 'Pas de run de survie en cours.');
  if (ctx.s.combat) fail('in_combat', 'Pendant une vague, on se bat.');
  if (run.phase !== 'prep') fail('not_allowed', 'Pas entre deux vagues.');
  return run;
}

// ---------------------------------------------------------------------------------------------
// Intentions
// ---------------------------------------------------------------------------------------------

export function chooseReward(ctx: Ctx, intent: Extract<Intent, { type: 'chooseReward' }>): void {
  const run = requirePrep(ctx);
  const r = run.offer?.[intent.index];
  if (!r) fail('not_allowed', 'Aucune récompense à choisir.');
  run.offer = null;
  giveReward(ctx, r);
  log(ctx, 'info', `Récompense choisie : ${r.label}.`);
}

function giveReward(ctx: Ctx, r: Reward): void {
  const run = ctx.s.survival;
  if (r.id === 'pieces') {
    if (run?.works) run.works = { ...run.works, points: run.works.points + r.qty };
    return;
  }
  const kind =
    r.id === 'or'
      ? 'gold'
      : r.id === 'garde'
        ? 'guard'
        : r.id === 'chausse-trappes'
          ? 'caltrops'
          : companionOfEntry(r.id)
            ? 'companion'
            : 'item';
  grant(ctx, kind, r.id, r.qty);
}

/**
 * Gain promis plus tôt (prime d'une menace, gain d'un pacte). S'il n'a plus d'objet (garnison
 * pleine, objet acheté entre-temps), de l'or à la place.
 */
export function grantReward(ctx: Ctx, r: Reward, why: string): void {
  const s = ctx.s;
  const stale =
    (r.id === 'garde' && aliveGuards(s) + r.qty > MAX_GUARDS) ||
    (r.kind === 'permanent' && r.id !== 'or' && owns(s, r.id));
  const given = stale ? goldReward(r.kind, r.id === 'garde' ? 10 * r.qty : 30) : r;
  giveReward(ctx, given);
  log(ctx, 'info', `${why} : ${given.label}.`);
}

// ---------------------------------------------------------------------------------------------
// Prochaine menace et pactes (deuxième version, étape A)
// ---------------------------------------------------------------------------------------------

const piecesReward = (qty: number): Reward => ({
  kind: 'reinforcement',
  id: 'pieces',
  qty,
  label: `${qty} pièces de construction`,
  description: 'Pour bâtir barricades, palissades, braseros et chausse-trappes.',
});

const guardReward = (qty: number): Reward => ({
  kind: 'reinforcement',
  id: 'garde',
  qty,
  label: qty > 1 ? 'Deux recrues' : 'Une recrue',
  description: 'Gardes de niveau 1 : matraque et arbalète.',
});

/** Un gain de valeur 1 (petit) à 3 (gros). */
function rollGain(ctx: Ctx, size: Danger, wave: number): Reward {
  const s = ctx.s;
  const room = MAX_GUARDS - aliveGuards(s);
  const permanents = SHOP.filter(
    (e) =>
      e.category === 'permanent' &&
      wave >= e.minWave &&
      !owns(s, e.id) &&
      !runeUseless(s, e.id) &&
      (!itemById(e.id).permanent || !!s.survival?.hero),
  ).map((e) => itemReward('permanent', e.id));
  const potion = wave >= 6 ? 'potion-soins-moderee' : 'potion-soins-inferieure';
  const options: Reward[] =
    size === 1
      ? [goldReward('consumable', 25), piecesReward(5), itemReward('consumable', potion, 1)]
      : size === 2
        ? [
            goldReward('consumable', 45),
            piecesReward(9),
            itemReward('consumable', potion, 2),
            ...(room >= 1 ? [guardReward(1)] : []),
          ]
        : [
            goldReward('consumable', 80),
            ...(room >= 2 ? [guardReward(2)] : []),
            ...[pick(ctx, permanents)].filter((r) => r !== undefined),
          ];
  return pick(ctx, options) ?? goldReward('consumable', 25);
}

/** Trois menaces de thèmes différents (faible, moyen, élevé), ou null avant le chef. */
export function rollThreats(ctx: Ctx, wave: number): Threat[] | null {
  if (wave >= WAVE_COUNT) return null;
  const last = ctx.s.survival?.threat?.themeId;
  let left = THREAT_THEMES.filter((t) => t.from <= wave && wave <= t.to);
  // Pas deux fois de suite le même thème, s'il en reste assez.
  if (left.length > 3) left = left.filter((t) => t.id !== last);
  const out: Threat[] = [];
  for (const danger of [1, 2, 3] as const) {
    const theme = pick(ctx, left);
    if (!theme) break;
    left = left.filter((t) => t.id !== theme.id);
    out.push({
      themeId: theme.id,
      danger,
      bonus: danger === 1 ? null : rollGain(ctx, danger === 2 ? 1 : 3, wave),
    });
  }
  return out.length > 0 ? out : null;
}

export function chooseThreat(ctx: Ctx, intent: Extract<Intent, { type: 'chooseThreat' }>): void {
  const run = requirePrep(ctx);
  const t = run.threats?.[intent.index];
  if (!t) fail('not_allowed', 'Aucune menace à choisir.');
  run.nextThreat = intent.index;
  const theme = themeById(t.themeId);
  log(ctx, 'info', `Prochaine menace : ${theme?.name ?? t.themeId} (${DANGER_NAMES[t.danger]}).`);
}

/** Pourquoi ce pacte n'a pas de sens dans cette run (déjà pris, sans effet…). */
function pactUseless(s: GameState, id: string): boolean {
  if (hasPact(s, id)) return true;
  const set = s.survival?.settings;
  if (id === 'nuit') return set?.light === 'day';
  if (id === 'brume') return !survivalMapOf(s).outdoor || !!set?.fog;
  return false;
}

export function rollPacts(ctx: Ctx): PactOffer[] | null {
  const s = ctx.s;
  let left = PACTS.filter((p) => !pactUseless(s, p.id));
  const out: PactOffer[] = [];
  while (out.length < 3) {
    const p = pick(ctx, left);
    if (!p) break;
    left = left.filter((x) => x.id !== p.id);
    out.push({ pactId: p.id, gain: rollGain(ctx, p.weight, s.survival?.wave ?? 0) });
  }
  return out.length > 0 ? out : null;
}

export function choosePact(ctx: Ctx, intent: Extract<Intent, { type: 'choosePact' }>): void {
  const run = requirePrep(ctx);
  const s = ctx.s;
  if (!run.pactOffer?.length) fail('not_allowed', 'Aucun pacte proposé.');
  if (intent.index === null) {
    run.pactOffer = null;
    log(ctx, 'info', 'Vous refusez tous les pactes.');
    return;
  }
  const o = run.pactOffer[intent.index];
  const pact = o ? pactById(o.pactId) : undefined;
  if (!o || !pact) fail('not_allowed', 'Pacte inconnu.');
  run.pactOffer = null;
  run.pacts = [...(run.pacts ?? []), pact.id];
  log(ctx, 'info', `Pacte « ${pact.name} » : ${pact.curse}`);
  if (pact.id === 'brume')
    run.settings = { light: 'night', ruined: false, ...run.settings, fog: true };
  // Les ouvrages déjà debout perdent leurs PV tout de suite.
  if (pact.id === 'coeur' || pact.id === 'vermoulu')
    for (const c of s.creatures)
      if (c.structure && !c.dead)
        c.hp = Math.min(c.hp, repairedHp(s, c.structure, templateOf(ctx.world, c).hpMax));
  forgetVision(s);
  grantReward(ctx, o.gain, 'Gain du pacte');
}

export function survivalBuy(ctx: Ctx, intent: Extract<Intent, { type: 'survivalBuy' }>): void {
  requirePrep(ctx);
  const e = SHOP.find((x) => x.id === intent.itemId);
  if (!e) fail('not_allowed', 'Article inconnu.');
  const problem = shopProblem(ctx.s, e);
  if (problem) fail('not_allowed', `${e.name} : ${problem}`);
  const price = priceOf(ctx.s, e);
  ctx.s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  grant(ctx, e.kind, e.id, 1);
  log(ctx, 'info', `Acheté : ${e.name} (${formatMoney(price)}).`);
}

export function placeTrap(ctx: Ctx, intent: Extract<Intent, { type: 'placeTrap' }>): void {
  const run = requirePrep(ctx);
  const s = ctx.s;
  if (intent.kind !== 'caltrops') fail('not_allowed', 'Piège inconnu.');
  if ((run.stock?.caltrops ?? 0) < 1) fail('not_allowed', 'Plus de chausse-trappes à poser.');
  if ((s.traps ?? []).length >= MAX_TRAPS) fail('not_allowed', `${MAX_TRAPS} pièges au plus.`);
  const index = ctx.world.maps[survivalMapOf(s).id];
  const p = intent.pos;
  const cell = index?.cellsAt(p.x, p.y)[0];
  if (!cell || !cell.walkable || cell.layer !== 0)
    fail('invalid_target', 'On pose les chausse-trappes sur le sol praticable.');
  if (
    s.creatures.some(
      (c) => c.mapId === survivalMapOf(s).id && !c.dead && c.pos.x === p.x && c.pos.y === p.y,
    )
  )
    fail('destination_occupied', 'La case est occupée.');
  if (
    (s.traps ?? []).some(
      (t) => t.mapId === survivalMapOf(s).id && t.pos.x === p.x && t.pos.y === p.y,
    )
  )
    fail('destination_occupied', 'Il y a déjà un piège ici.');
  let n = 1;
  while ((s.traps ?? []).some((t) => t.id === `piege-${n}`)) n++;
  s.traps = [
    ...(s.traps ?? []),
    {
      id: `piege-${n}`,
      kind: 'caltrops',
      mapId: survivalMapOf(s).id,
      pos: { x: p.x, y: p.y, layer: 0 },
    },
  ];
  run.stock = { caltrops: (run.stock?.caltrops ?? 0) - 1 };
  log(ctx, 'info', `Chausse-trappes posées en (${p.x}, ${p.y}).`);
}

/** Copie propre d'une fiche envoyée par le client (seulement les champs connus). */
function cleanSpec(x: HeroSpec): HeroSpec {
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
  return {
    name: String(x?.name ?? '').trim(),
    color: String(x?.color ?? ''),
    ancestry: x?.ancestry,
    school: x?.school,
    ancestryFeats: list(x?.ancestryFeats),
    classFeats: list(x?.classFeats),
    generalFeats: list(x?.generalFeats),
    cantrips: list(x?.cantrips),
    curriculumCantrip: String(x?.curriculumCantrip ?? ''),
    ...(typeof x?.innateCantrip === 'string' && x.innateCantrip
      ? { innateCantrip: x.innateCantrip }
      : {}),
    weapon: String(x?.weapon ?? ''),
    ...(x?.permanent ? { permanent: list(x.permanent) } : {}),
  };
}

function checkPrepared(t: ReturnType<typeof buildHeroTemplate>, prepared: unknown): string[] {
  const sc = t.spellcasting;
  if (!sc) fail('not_allowed', 'Profil sans sorts.');
  const layout = slotLayout(sc);
  if (!Array.isArray(prepared) || prepared.length !== layout.length)
    fail('not_allowed', `Préparez ${layout.length} sorts.`);
  layout.forEach((slot, i) => {
    const id = prepared[i];
    if (typeof id !== 'string' || !preparableSpells(sc, slot).includes(id))
      fail(
        'not_allowed',
        `Emplacement ${i + 1} (rang ${slot.rank}${slot.kind === 'curriculum' ? ', programme' : ''}) : sort non disponible.`,
      );
  });
  return prepared as string[];
}

/**
 * Le profil du magicien est recalculé (niveau, dons, runes) ; `refill` : PV et sorts au maximum
 * (création, montée de niveau).
 */
function rebuildHero(ctx: Ctx, refill: boolean, prepared?: string[]): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run?.hero || !hero) return;
  const t = buildHeroTemplate(run.hero, run.level ?? 3);
  s.customTemplates = { ...(s.customTemplates ?? {}), [HERO_TEMPLATE_ID]: t };
  ctx.world = worldFor(ctx.world, s);
  hero.templateId = t.id;
  hero.name = run.hero.name;
  hero.color = run.hero.color;
  hero.speedFeet = t.speedFeet;
  if (refill) {
    hero.hp = maxHpOf(ctx.world, hero);
    hero.spellcasting = {
      slots: prepareSlots(t, prepared ?? t.spellcasting?.defaultPrepared ?? []),
      focusPoints: t.spellcasting?.focus?.points ?? 0,
      bondUsed: false,
    };
  } else {
    hero.hp = Math.min(hero.hp, maxHpOf(ctx.world, hero));
  }
}

export function configureHero(ctx: Ctx, intent: Extract<Intent, { type: 'configureHero' }>): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || run.phase !== 'setup') fail('not_allowed', 'Le magicien est déjà créé.');
  const hero = heroOf(s);
  if (!hero) fail('not_allowed', 'Magicien introuvable.');
  const spec = cleanSpec(intent.spec);
  const problem = heroSpecProblem(spec, 3);
  if (problem) fail('not_allowed', problem);
  const t = buildHeroTemplate(spec, 3);
  const prepared = checkPrepared(t, intent.prepared);
  if (intent.mapId || intent.settings) moveToMap(ctx, intent.mapId ?? 'fortin', intent.settings);
  const fresh = newCreature(t, hero.id, spec.name, hero.mapId, hero.pos);
  Object.assign(hero, fresh, { facing: hero.facing });
  run.hero = spec;
  run.level = 3;
  run.pendingLevel = null;
  run.offer = null;
  run.stock = { caltrops: 0 };
  run.phase = 'prep';
  rebuildHero(ctx, true, prepared);
  const anc = ANCESTRIES[spec.ancestry];
  log(
    ctx,
    'turn',
    `${spec.name}, ${anc.name.toLowerCase()} magicien de niveau 3 (${SCHOOLS[spec.school].name}), prend la défense ${survivalMapOf(s).of}.`,
  );
}

export function levelUp(ctx: Ctx, intent: Extract<Intent, { type: 'levelUp' }>): void {
  const run = requirePrep(ctx);
  const level = run.pendingLevel;
  if (!level || !run.hero) fail('not_allowed', 'Pas de montée de niveau en attente.');
  const c: LevelUpChoices = intent.choices;
  const base = run.hero;
  const spec = cleanSpec({
    ...base,
    classFeats: c.classFeat ? [...base.classFeats, c.classFeat] : base.classFeats,
    ancestryFeats: c.ancestryFeat ? [...base.ancestryFeats, c.ancestryFeat] : base.ancestryFeats,
    generalFeats: c.generalFeat ? [...base.generalFeats, c.generalFeat] : base.generalFeats,
    ...(c.cantrips ? { cantrips: c.cantrips } : {}),
    ...(c.innateCantrip ? { innateCantrip: c.innateCantrip } : {}),
  });
  const problem = heroSpecProblem(spec, level);
  if (problem) fail('not_allowed', problem);
  const t = buildHeroTemplate(spec, level);
  const prepared = checkPrepared(t, c.prepared);
  run.hero = spec;
  run.level = level;
  run.pendingLevel = null;
  rebuildHero(ctx, true, prepared);
  // Lot 11 : les renforts montent avec le magicien.
  levelCompanions(ctx, level);
  const hero = heroOf(ctx.s);
  const rank3 = level === 5 ? ' Sorts de rang 3 !' : '';
  log(ctx, 'turn', `${hero?.name ?? 'Le magicien'} passe au niveau ${level}.${rank3}`);
}
