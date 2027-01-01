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
import { rawSkill } from '../data/wornOut.ts';
import { OFF_ROAD_COMPANIONS, ROAD_ONLY_COMPANIONS } from '../data/pregensMonte.ts';
import { ROAD_MAP } from '../road/layout.ts';
import { ROAD_SETTINGS, boardHero } from '../road/setup.ts';
import {
  DRILL_FROM,
  GUARD_SPECS,
  anyExpert,
  expertFits,
  expertReward,
  giveExpert,
  isPlainGuard,
  specOfReward,
} from './drill.ts';
import { soulTemplates, takeHeart, plantEmber } from '../combat/heroPowers3.ts';
import { fillHand } from '../combat/heroPowers2.ts';
import { freeLaw, offerOmen, pardon } from './omens.ts';
import { planSides } from './sides.ts';
import { CHALLENGER_TIERS, TIER, challengerTier, hasTier } from './tiers.ts';
import { BOSSES } from '../data/bosses.ts';
import type { BossDef } from '../data/bosses.ts';
import { gainHeroPoints, heroPointsOf } from '../combat/heroPoints.ts';
import type { World } from '../state/types.ts';
import {
  CHECK_NAMES,
  EVENTS,
  EVENT_DEGREE_NAMES,
  boonLine,
  eventById,
  eventChoiceProblem,
  eventDc,
  eventFaces,
  eventFits,
  outcomeOf,
  scarLine,
} from './events.ts';
import type { EffectLine, EventCheck, EventChoice, EventDef, EventEffects } from './events.ts';
import { addScar, hasScar, scarDef } from './scars.ts';
import { PROVISIONS_MAX, hasLegend, reveal } from './region.ts';
import { growHeart } from './works.ts';
import type { Scar } from './scars.ts';
import { CHALLENGER_BANNED, challengerTemplates } from './challenger.ts';
import {
  hasMinor,
  hasRelic,
  hasUpgrade,
  isChallenger,
  maxRelics,
  relicById,
  relicsLeft,
} from './relics.ts';
import { WEAPONS } from '../data/items.ts';
import {
  COMPANION_IDS,
  COMPANION_LEVELS,
  companionSpec,
  companionTemplateId,
} from '../data/pregens.ts';
import { BANDOLIER, armorRunesOf, etchProblem, runeById, weaponRunesOf } from '../data/runes.ts';
import { wieldBlocker } from '../inventory/hands.ts';
import type { RuneDef } from '../data/runes.ts';
import { athleticsOf } from '../combat/climb.ts';
import { spellById } from '../data/spells.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import { wornById } from '../data/worn.ts';
import { maxHpOf } from '../combat/conditions.ts';
import type { Ctx } from '../combat/core.ts';
import { fail, log, signed, templateOf } from '../combat/core.ts';
import { ITEMS, formatMoney, itemById } from '../data/equipment.ts';
import { toPos } from '../grid/mapIndex.ts';
import type { Pos } from '../grid/types.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { cellsByDistance } from '../state/formation.ts';
import { newCreature, preparableSpells, prepareSlots, slotLayout } from '../state/initialState.ts';
import type { Creature, EventRoll, GameState, Intent, ItemStack } from '../state/types.ts';
import { worldFor } from '../state/world.ts';
import { dailyChallenge, withRunDice } from './daily.ts';
import { curseCount } from './second.ts';
import { contractById, drawCards, minorById, rerollPrice, upgradeById } from './cards.ts';
import { moveToMap } from './field.ts';
import {
  heroCasts,
  hasKit,
  hasTrait,
  hasVariant,
  kitById,
  kitOf,
  kitSpec,
  traitsLeft,
  unhealable,
} from './heroes.ts';
import { gainTrait, keepsForgotten, offerOath, recallSpells } from './heroRun.ts';
import { remakeHero } from '../combat/heroPowers.ts';
import type { HeroSpec, LevelUpChoices, Reward } from './hero.ts';
import {
  DANGER_NAMES,
  PACTS,
  POWER_PACTS,
  SIEGE_FROM,
  THREAT_THEMES,
  hasPact,
  pactById,
  repairedHp,
  themeById,
  themeFits,
  usefulEngines,
} from './threats.ts';
import type { Danger, PactDef, PactOffer, Threat } from './threats.ts';
import { WAVE_COUNT } from './waves.ts';
import { pathChoices } from './paths.ts';
import { HEART_PER_LEVEL } from './works.ts';
import type { EngineKind } from './waves.ts';
import { forgetVision } from '../vision/view.ts';
import {
  ANCESTRIES,
  HERO_TEMPLATE_ID,
  SCHOOLS,
  buildHeroTemplate,
  heroSpecProblem,
} from './hero.ts';

export const GUARD_TEMPLATE = 'garde-fortin';
/**
 * Valeur d'un garde dans un gain (il n'est plus en vente depuis le 25/12/2026, décision de Rémi : on
 * l'obtient en récompense, par un événement, une prime ou un pacte).
 */
export const GUARD_PRICE = 1000;
export const MAX_GUARDS = 6;

/** Gardes au plus (pacte « Désertion » : trois). */
export function maxGuards(s: GameState): number {
  const most = hasPact(s, 'desertion') ? 3 : hasPact(s, 'legion') ? 10 : MAX_GUARDS;
  // Ost, « Rôle d'appel » (et « Le commandant »).
  const roll = hasKit(s, 'ost') ? (hasVariant(s, 'ost', 'a') ? 1 : 2) : 0;
  return most + roll + (hasUpgrade(s, 'caserne') ? 3 : 0);
}

/** Or donné pour chaque recrue qui ne trouve pas de place. */
export const GUARD_REFUND = 10;

/** Ce que deviennent `qty` recrues : celles qui entrent, et celles que la garnison ne peut loger. */
export function guardRoom(s: GameState, qty: number): { join: number; over: number } {
  const join = Math.max(0, Math.min(qty, maxGuards(s) - aliveGuards(s)));
  return { join, over: qty - join };
}

/** Avertissement avant de recruter au-delà du maximum, ou null si tout le monde a sa place. */
export function guardWarning(s: GameState, qty: number): string | null {
  const { join, over } = guardRoom(s, qty);
  if (qty <= 0 || over === 0) return null;
  const now = `Garnison ${aliveGuards(s)}/${maxGuards(s)}`;
  return join === 0
    ? `${now} : pleine. Pas de recrue, mais ${GUARD_REFUND * over} po à la place.`
    : `${now} : place pour ${join === 1 ? 'une seule recrue' : `${join} recrues`} sur ${qty}. ${GUARD_REFUND * over} po pour ${over === 1 ? 'l’autre' : 'les autres'}.`;
}

/** Gardes compris dans une récompense. */
export function guardsIn(r: Reward | null | undefined): number {
  if (!r) return 0;
  return [r, ...(r.more ?? [])].reduce((n, x) => n + (x.id === 'garde' ? x.qty : 0), 0);
}

/** En vente ou en récompense dans cette run ? Le mode Challenger écarte le prêtre et les soins. */
export function offered(s: GameState, id: string): boolean {
  const recruit = id.replace(/^renfort-/, '');
  if (!s.road && ROAD_ONLY_COMPANIONS.includes(recruit)) return false;
  if (s.road && OFF_ROAD_COMPANIONS.includes(recruit)) return false;
  return !(isChallenger(s) && CHALLENGER_BANNED.includes(id));
}
export const MAX_TRAPS = 16;
/** Lot 11 : un renfort (personnage joué, au niveau du magicien) : 80 po pour la run (hypothèse). */
export const COMPANION_PRICE = 8000;
/** Lot 11 : deux renforts au plus en même temps, en plus des gardes. */
export const MAX_COMPANIONS = 2;

/** Renforts au plus en même temps (palier « Seuls au monde » : un). */
export function maxCompanions(s: GameState): number {
  if (hasPact(s, 'ermite')) return 0;
  return (hasTier(s, TIER.alone) ? 1 : MAX_COMPANIONS) + (s.survival?.extraCrew ?? 0);
}
/** Lot 11 : vagues après lesquelles la récompense « renfort » propose un personnage. */
export const COMPANION_REWARD_WAVES: readonly number[] = [5, 8];
/** Vague repoussée → niveau atteint. Au-delà de la 10e : mode sans fin, un niveau toutes les trois. */
export const LEVEL_UPS: Readonly<Record<number, number>> = {
  3: 4,
  7: 5,
  12: 6,
  15: 7,
  18: 8,
  21: 9,
  24: 10,
};

/** Or gagné en repoussant la vague (pièces de cuivre). */
export function waveGold(wave: number): number {
  return (10 + 5 * wave) * 100;
}

export interface ShopEntry {
  id: string;
  kind: 'item' | 'companion';
  name: string;
  description: string;
  price: number;
  /** Proposé à partir de cette vague repoussée. */
  minWave: number;
  category: 'consumable' | 'reinforcement' | 'permanent' | 'weapon';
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
    description: `${spec.summary} : renfort joué par vous, pour la run. Mort, il ne revient pas.`,
    price: COMPANION_PRICE,
    minWave: 0,
    category: 'reinforcement',
  };
};

/** Convocations et boules de feu d'un rang que l'équipe ne sait pas encore lancer. */
export const MIGHTY_SCROLLS: Readonly<Record<3 | 4 | 5, readonly string[]>> = {
  // Un rang qui n'amène pas de créature plus forte ne se vend pas.
  3: ['parchemin-boule-de-feu', 'parchemin-mort-vivant-3', 'parchemin-elementaire-3'],
  4: [
    'parchemin-boule-de-feu-4',
    'parchemin-animal-4',
    'parchemin-mort-vivant-4',
    'parchemin-elementaire-4',
  ],
  5: ['parchemin-boule-de-feu-5', 'parchemin-animal-5', 'parchemin-elementaire-5'],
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
  // Un rang d'avance sur l'équipe : rares, chers, et d'un seul usage.
  ...MIGHTY_SCROLLS[3].slice(1).map((id) => itemEntry(id, 3)),
  ...MIGHTY_SCROLLS[4].map((id) => itemEntry(id, 7)),
  ...MIGHTY_SCROLLS[5].map((id) => itemEntry(id, 11)),
  itemEntry('baguette-projectile', 0),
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
  // Lot 10, étape 2 : vision et contre-magie.
  itemEntry('parchemin-invisibilite', 3),
  itemEntry('parchemin-voir-invisible', 3),
  itemEntry('parchemin-vision-noir', 3),
  itemEntry('parchemin-tenebres', 3),
  itemEntry('parchemin-dissipation', 3),
  // 24/12/2026 : rangs 2 à 5.
  itemEntry('parchemin-brume', 3),
  itemEntry('parchemin-poigne-acide', 3),
  itemEntry('parchemin-toile', 3),
  itemEntry('parchemin-paralysie', 6),
  itemEntry('parchemin-mur-epines', 6),
  itemEntry('parchemin-mur-feu', 11),
  itemEntry('parchemin-vol', 11),
  itemEntry('parchemin-mur-pierre', 15),
  itemEntry('parchemin-blizzard', 15),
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
  // Objets de niveau 10 et 11 : pas avant la vague 10 (décision du 26/12/2026).
  itemEntry('rune-puissance-arme-2', 10),
  itemEntry('rune-puissance-armure-2', 10),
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
  // Pousser demande une main libre ou une arme au trait poussée : celle-ci va avec un bouclier.
  // 26/12/2026 : le rayon « Armes », toujours ouvert (prix du Player Core et du GM Core).
  ...[
    'javelin',
    'spear',
    'dagger',
    'hatchet',
    'fronde',
    'arbaletePoing',
    'shortbow',
    'arbalete',
    'longbow',
    'compositeShortbow',
    'compositeLongbow',
    'rune-retour',
    'bandouliere-lanceur',
  ].map((id): ShopEntry => ({ ...itemEntry(id, 0), category: 'weapon' })),
  {
    ...itemEntry('warhammer', 0),
    description:
      'Une main, 1d8 contondants, trait poussée : on peut Pousser avec, même un bouclier au bras. À donner à un combattant depuis le sac.',
    category: 'weapon',
  },
  // Lot 11 : les renforts (deux au plus en même temps).
  ...COMPANION_IDS.map(companionEntry),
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

export function owns(s: GameState, itemId: string): boolean {
  const hero = heroOf(s);
  return (
    !!hero?.inventory.some((i) => i.itemId === itemId) ||
    aliveCompanions(s).some((c) => c.inventory.some((i) => i.itemId === itemId)) ||
    !!s.survival?.hero?.permanent?.includes(itemId) ||
    !!runeUseless(s, itemId)
  );
}

/** Héros en vie que l'intendant peut équiper : le magicien et ses renforts. */
function equipped(s: GameState): Creature[] {
  const hero = heroOf(s);
  return [...(hero && !hero.dead ? [hero] : []), ...aliveCompanions(s)];
}

/** Ceux à qui cette rune servirait, tout de suite ou après une rune de puissance. */
export function runeUsers(s: GameState, itemId: string): Creature[] {
  const rune = runeOf(itemId);
  if (!rune) return [];
  return equipped(s).filter((c) =>
    rune.slot === 'armor'
      ? !hopeless(etchProblem(c, rune))
      : c.held.some((id) => !!WEAPONS[id] && !hopeless(etchProblem(c, rune, id))),
  );
}

const runeOf = (itemId: string) => {
  const id = itemById(itemId).rune;
  return id ? runeById(id) : undefined;
};

/** Un refus définitif, par opposition à « il faut d'abord une rune de puissance ». */
const hopeless = (problem: string | null): boolean => !!problem && !/il faut/i.test(problem);

/** Exemplaires de cet objet déjà dans les sacs, pas encore gravés. */
function inBags(s: GameState, itemId: string): number {
  return equipped(s).reduce(
    (n, c) => n + (c.inventory.find((i) => i.itemId === itemId)?.qty ?? 0),
    0,
  );
}

/** « Sert à Kael » : les héros à qui cet article va, ou null quand il va à tout le monde. */
export function servesWhom(s: GameState, world: World, itemId: string): string[] | null {
  const def = WEAPONS[itemId] ? null : itemById(itemId);
  const team = equipped(s);
  if (def?.rune) return runeUsers(s, itemId).map((c) => c.name);
  const spellId = def?.scroll?.spellId ?? def?.wand?.spellId;
  if (spellId)
    return team
      .filter((c) => {
        const sc = templateOf(world, c).spellcasting;
        return !!sc && spellById(spellId).traditions.includes(sc.tradition);
      })
      .map((c) => c.name);
  const weapon = WEAPONS[itemId];
  if (weapon)
    return team
      .filter((c) => {
        // Il sait la manier, a les mains pour, et ne vit pas de ses sorts (sauf pour tirer de loin).
        const t = templateOf(world, c);
        const trained = (t.weaponProficiency?.[weapon.category] ?? 0) > 0;
        return (
          trained &&
          !wieldBlocker(world, c, itemId) &&
          !(weapon.hands === '1+' && t.shieldId) &&
          (!t.spellcasting || (weapon.kind === 'ranged' && !weapon.thrown))
        );
      })
      .map((c) => c.name);
  if (itemId === BANDOLIER)
    return team
      .filter((c) => c.inventory.some((i) => WEAPONS[i.itemId]?.thrown))
      .map((c) => c.name);
  const skill = def?.worn ? wornById(def.worn)?.skill?.skill : undefined;
  if (skill) {
    const mod = (c: Creature): number => {
      const t = templateOf(world, c);
      return skill === 'athletics'
        ? athleticsOf(world, c)
        : skill === 'intimidation'
          ? t.intimidation
          : ((t.skills as Record<string, number | undefined> | undefined)?.[skill] ?? -9);
    };
    const best = Math.max(...team.map(mod));
    return team.filter((c) => mod(c) === best).map((c) => c.name);
  }
  return null;
}

/** Ce qui empêche le magicien de graver cette rune maintenant, ou null. */
export function runeProblem(s: GameState, itemId: string): string | null {
  const def = itemById(itemId);
  const rune = def.rune ? runeById(def.rune) : undefined;
  const hero = heroOf(s);
  if (!rune || !hero) return null;
  const weaponId = hero.held.find((id) => !!WEAPONS[id] && !WEAPONS[id]?.natural);
  return etchProblem(hero, rune, weaponId);
}

/** Pourquoi cette rune ne servirait à aucun héros (déjà gravée, ou déjà dans un sac), ou null. */
export function runeUseless(s: GameState, itemId: string): string | null {
  // Une rune de propriété en attente d'une rune de puissance reste en vente ; une par héros.
  if (!runeOf(itemId)) return null;
  const users = runeUsers(s, itemId);
  if (users.length === 0) return 'Ne sert plus à aucun de vos héros.';
  return inBags(s, itemId) >= users.length ? 'Déjà dans un sac : gravez-la d’abord.' : null;
}

export function aliveGuards(s: GameState): number {
  return s.creatures.filter((c) => c.npcAlly && !c.dead && c.mapId === survivalMapOf(s).id).length;
}

/** Lot 11 : renforts encore en vie. */
export function aliveCompanions(s: GameState): Creature[] {
  return s.creatures.filter((c) => !!c.companion && !c.dead);
}

/** Lot 11 : pourquoi ce renfort ne peut pas rejoindre la défense, ou null. */
function companionProblem(s: GameState, id: string): string | null {
  if (!offered(s, `renfort-${id}`)) return 'Pas de prêtre en mode Challenger.';
  const c = s.creatures.find((x) => x.companion === id);
  const name = companionSpec(id).name;
  if (c?.dead) return `${name} est mort : il ne reviendra pas.`;
  if (c) return `${name} défend déjà ${survivalMapOf(s).the}.`;
  const most = maxCompanions(s);
  if (most === 0) return 'Vœu de l’ermite : plus aucun renfort.';
  if (aliveCompanions(s).length >= most) return `${most} renfort${most > 1 ? 's' : ''} au plus.`;
  return null;
}

/** Niveau d'un renfort, lu dans son profil (« renfort-kael-4 »). */
export function levelOfCompanion(c: Creature): number {
  return Number(/-(\d+)$/.exec(c.templateId)?.[1] ?? COMPANION_LEVELS[0]);
}

/**
 * Niveau que les renforts ne dépassent pas en Challenger : un de moins que le magicien, montée en
 * attente comprise (décision du 26/12/2026 : le magicien reste le premier rôle).
 */
export function companionCap(s: GameState): number {
  const run = s.survival;
  return Math.max(COMPANION_LEVELS[0], Math.max(run?.level ?? 3, run?.pendingLevel ?? 0) - 1);
}

/** Challenger : renforts en vie qui peuvent encore gagner un niveau, le plus en retard d'abord. */
export function traineesOf(s: GameState): Creature[] {
  if (!isChallenger(s)) return [];
  return aliveCompanions(s)
    .filter((c) => levelOfCompanion(c) < companionCap(s))
    .sort((a, b) => levelOfCompanion(a) - levelOfCompanion(b));
}

/** Entraînement jusqu'au niveau `level`, en cuivre : 30 po pour le 4, 40 po pour le 5… (hypothèse). */
export function trainingPrice(s: GameState, level: number): number {
  const k = (hasPact(s, 'solde') ? 2 : 1) * (hasPact(s, 'marche-noir') ? 1.5 : 1);
  return Math.round((level - 1) * 10 * k * (hasRelic(s, 'comptes') ? 0.8 : 1)) * 100;
}

function trainOne(ctx: Ctx, c: Creature): void {
  const level = levelOfCompanion(c) + 1;
  setCompanionLevel(ctx, c, level);
  log(ctx, 'info', `${c.name} s’entraîne et passe au niveau ${level}.`);
}

export function trainCompanion(
  ctx: Ctx,
  intent: Extract<Intent, { type: 'trainCompanion' }>,
): void {
  requirePrep(ctx);
  const s = ctx.s;
  const c = traineesOf(s).find((x) => x.companion === intent.companionId);
  if (!c) fail('not_allowed', 'Un renfort reste un niveau sous votre héros.');
  const price = trainingPrice(s, levelOfCompanion(c) + 1);
  if (s.money < price) fail('not_allowed', `Pas assez d’or : il faut ${formatMoney(price)}.`);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  trainOne(ctx, c);
}

/** Lot 11 : niveau d'un renfort qui arrive : celui du magicien ; en Challenger, le niveau 3. */
function companionLevel(ctx: Ctx): number {
  if (isChallenger(ctx.s)) return COMPANION_LEVELS[0];
  const run = ctx.s.survival;
  const hero = heroOf(ctx.s);
  return run?.level ?? (hero ? templateOf(ctx.world, hero).level : 3);
}

/** Raison pour laquelle l'entrée n'est pas en vente maintenant, ou null. */
export function shopProblem(s: GameState, e: ShopEntry, qty = 1): string | null {
  const run = s.survival;
  if (!run) return 'Pas de run de survie.';
  if (!offered(s, e.id)) return 'Pas en mode Challenger.';
  if (!onSale(s, e)) return 'Pas à l’étal cette fois.';
  if (run.wave < e.minWave) return `Disponible après la vague ${e.minWave}.`;
  if (e.kind === 'companion') {
    const problem = companionProblem(s, companionOfEntry(e.id) ?? '');
    if (problem) return problem;
  }
  if (e.kind === 'item') {
    const def = itemById(e.id);
    const useless = runeUseless(s, e.id);
    if (useless) return useless;
    if ((def.wand || def.permanent || def.worn) && owns(s, e.id)) return 'Déjà possédé.';
    if (def.permanent && !run.hero) return 'Pas pour votre héros de l’essai de l’étape 2.';
  }
  if (s.money < priceOf(s, e) * qty) return 'Pas assez d’or.';
  return null;
}

/** Remises et hausses sur toute la boutique : pactes, renommée, reliques. */
export function haggle(s: GameState): number {
  return (
    (hasPact(s, 'marche-noir') ? 1.5 : 1) *
    (hasScar(s, 'mauvais-renom') ? 1.25 : 1) *
    (hasScar(s, 'bon-renom') ? 0.8 : 1) *
    (hasLegend(s, 'cassette') ? 0.8 : 1) *
    (hasRelic(s, 'comptes') ? 0.8 : 1)
  );
}

/** Prix du moment : pactes « Marché noir » et « Solde doublée », relique « Livre de comptes ». */
export function priceOf(s: GameState, e: ShopEntry): number {
  let k = haggle(s);
  if (hasPact(s, 'solde') && e.kind === 'companion') k *= 2;
  if (s.survival?.voucher && e.kind === 'companion') k *= 0.5;
  if (s.survival?.market?.promo === e.id) k *= PROMO;
  // Des pièces d'or entières, sauf pour ce qui vaut moins d'une pièce.
  const unit = e.price >= 100 ? 100 : 10;
  return Math.max(unit, Math.round((e.price * k) / unit) * unit);
}

/** Or de la vague repoussée : moitié pour une menace prudente, moitié avec la « Dette de sang ». */
export function goldOf(s: GameState, wave: number): number {
  let gold = waveGold(wave);
  if (s.survival?.threat?.danger === 1) gold /= 2;
  if (hasPact(s, 'dette')) gold /= 2;
  if (hasTier(s, TIER.poor)) gold *= 0.75;
  if (hasLegend(s, 'cassette')) gold *= 1.5;
  gold *= 1 - 0.15 * curseCount(s, 'coffre');
  // Traces des événements : 15 po de plus ou de moins.
  if (hasMinor(s, 'gousset')) gold += 1000;
  gold += (hasScar(s, 'tribut') ? 1500 : 0) - (hasScar(s, 'dette') ? 1500 : 0);
  return Math.max(0, Math.round(gold / 100) * 100);
}

// ---------------------------------------------------------------------------------------------
// Récompenses
// ---------------------------------------------------------------------------------------------

export function pick<T>(ctx: Ctx, list: readonly T[]): T | undefined {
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

export const goldReward = (kind: Reward['kind'], po: number): Reward => ({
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
  if (fallen.some((c) => c.templateId.endsWith('-elite') && !c.leader)) {
    const level = templateOf(ctx.world, hero).level + 1;
    const pool = SHOP.filter((e) => {
      if (e.kind !== 'item' || !offered(s, e.id)) return false;
      const def = itemById(e.id);
      const lvl = def.rune
        ? runeById(def.rune)?.level
        : def.worn
          ? wornById(def.worn)?.level
          : null;
      return (
        lvl !== null && lvl !== undefined && lvl <= level && !owns(s, e.id) && !runeProblem(s, e.id)
      );
    });
    const chest = pick(ctx, pool);
    if (chest) {
      addItem(ctx, hero, chest.id, 1);
      got.push(`${itemById(chest.id).name} (coffre du chef)`);
    }
  }
  if (got.length > 0) log(ctx, 'info', `Butin de la vague ${wave} : ${got.join(', ')}.`);
}

/**
 * Un renfort est mort : ce qu'il portait en plus de son équipement de départ, et les runes gravées
 * sur ses armes et son armure, reviennent au magicien. Renvoie les noms des morts concernés.
 */
export function recoverBags(ctx: Ctx): string[] {
  const s = ctx.s;
  const hero = heroOf(s);
  if (!hero) return [];
  const names: string[] = [];
  for (const c of s.creatures) {
    if (!c.companion || !c.dead || c.bagTaken) continue;
    c.bagTaken = true;
    const kit = new Map(
      (templateOf(ctx.world, c).kit?.items ?? []).map((i) => [i.itemId, i.qty] as const),
    );
    const got = c.inventory
      .map((i) => ({ itemId: i.itemId, qty: i.qty - (kit.get(i.itemId) ?? 0) }))
      .filter((i) => i.qty > 0);
    for (const e of SHOP) {
      const rune = e.kind === 'item' ? runeOf(e.id) : undefined;
      if (rune && carries(c, rune)) got.push({ itemId: e.id, qty: 1 });
    }
    if (got.length === 0) continue;
    for (const i of got) addItem(ctx, hero, i.itemId, i.qty);
    c.inventory = [];
    delete c.runes;
    names.push(c.name);
    log(ctx, 'info', `Le sac de ${c.name} revient à ${hero.name}.`);
  }
  return names;
}

/** Cette rune est-elle gravée sur une arme ou l'armure de la créature ? */
function carries(c: Creature, rune: RuneDef): boolean {
  if (rune.slot === 'armor') {
    const a = armorRunesOf(c);
    return rune.kind === 'potency'
      ? a.potency === (rune.value ?? 1)
      : rune.kind === 'resilient'
        ? a.resilient === (rune.value ?? 1)
        : a.property.includes(rune.id);
  }
  return Object.keys(c.runes?.weapons ?? {}).some((id) => {
    const w = weaponRunesOf(c, id);
    return rune.kind === 'potency'
      ? w.potency === (rune.value ?? 1)
      : rune.kind === 'striking'
        ? w.striking === (rune.value ?? 1)
        : w.property.includes(rune.id);
  });
}

/** Valeur d'une pièce de construction dans une récompense (la forge en vend 9 pour 20 po). */
const PIECE_WORTH = 250;

/** Valeur en boutique (cuivre) que visent les trois récompenses d'une vague : elles se valent. */
export function rewardWorth(wave: number, companion: boolean): number {
  return companion ? COMPANION_PRICE : (25 + 5 * wave) * 100;
}

/** Complète un lot trop maigre avec de l'or, par tranches de 5 po. */
function topUp(r: Reward, worth: number, target: number): Reward {
  const gold = Math.max(0, Math.round((target - worth) / 500) * 500);
  if (gold === 0) return { ...r, worth };
  return { ...r, label: `${r.label} et ${gold / 100} po`, gold, worth: worth + gold };
}

/** Potions ou parchemins, en nombre selon la valeur visée. */
function consumableReward(ctx: Ctx, wave: number, target: number): Reward {
  const s = ctx.s;
  if (ctx.dice.die(2) === 1) {
    const id =
      wave >= 6
        ? 'potion-soins-moderee'
        : wave >= 2
          ? 'potion-soins-inferieure'
          : 'potion-soins-mineure';
    const { price } = itemById(id);
    const qty = Math.max(2, Math.min(5, Math.floor(target / price)));
    return topUp(itemReward('consumable', id, qty), qty * price, target);
  }
  // Personne pour lire un parchemin : des pièces à la place.
  if (!canRead(s)) return piecesReward(Math.max(2, Math.round(target / PIECE_WORTH)));
  return scrollReward(ctx, wave, target);
}

/** Quelqu'un de la défense lance-t-il des sorts ? */
const canRead = (s: GameState): boolean =>
  heroCasts(s) || aliveCompanions(s).some((c) => (c.spellcasting?.slots.length ?? 0) > 0);

/** Parchemins tous différents, du plus haut rang utile à cette vague. */
function scrollReward(ctx: Ctx, wave: number, target: number): Reward {
  const above = [...MIGHTY_SCROLLS[4], ...MIGHTY_SCROLLS[5]];
  let left = SHOP.filter(
    (e) => e.id.startsWith('parchemin-') && wave + 1 >= e.minWave && !above.includes(e.id),
  );
  const price = Math.max(...left.map((e) => e.price));
  left = left.filter((e) => e.price === price);
  const lot: ShopEntry[] = [];
  const count = Math.max(2, Math.min(4, Math.round(target / price)));
  while (lot.length < count) {
    const e = pick(ctx, left);
    if (!e) break;
    left = left.filter((x) => x !== e);
    lot.push(e);
  }
  const [first, ...rest] = lot;
  if (!first) return goldReward('consumable', target / 100);
  return topUp(
    {
      kind: 'consumable',
      id: first.id,
      qty: 1,
      label: `${lot.length} parchemins`,
      description: `${lot.map((e) => e.name.replace(/^Parchemin (de |d’|du )?/, '')).join(', ')}.`,
      more: rest.map((e) => ({ id: e.id, qty: 1 })),
    },
    lot.length * price,
    target,
  );
}

/** « entrainement-kael » → « kael ». */
export function trainingOfEntry(id: string): string | null {
  return id.startsWith('entrainement-') ? id.slice('entrainement-'.length) : null;
}

const trainingReward = (c: Creature): Reward => ({
  kind: 'reinforcement',
  id: `entrainement-${c.companion ?? ''}`,
  qty: 1,
  label: `Entraînement : ${c.name} passe au niveau ${levelOfCompanion(c) + 1}`,
  description: 'Un niveau de plus pour ce renfort, sans rien payer.',
});

/** Un personnage après les vagues 5 et 8 ; sinon des gardes et des pièces de construction. */
function reinforcementReward(
  s: GameState,
  wave: number,
  target: number,
  companion: string | undefined,
): Reward {
  if (companion)
    return {
      kind: 'reinforcement',
      id: `renfort-${companion}`,
      qty: 1,
      label: `${companionSpec(companion).name} rejoint la défense`,
      description: `${companionSpec(companion).summary} : un renfort joué par vous, ${isChallenger(s) ? 'de niveau 3' : 'au niveau de votre héros'}.`,
      worth: COMPANION_PRICE,
    };
  // Challenger : un renfort en retard s'entraîne, à la place des gardes.
  const [late] = traineesOf(s);
  if (late)
    return topUp(trainingReward(late), trainingPrice(s, levelOfCompanion(late) + 1), target);
  const recruits = Math.min(Math.max(0, maxGuards(s) - aliveGuards(s)), wave >= 5 ? 3 : 2);
  const pieces = s.survival?.works
    ? Math.max(0, Math.round((target - recruits * GUARD_PRICE) / PIECE_WORTH))
    : 0;
  const worth = recruits * GUARD_PRICE + pieces * PIECE_WORTH;
  if (recruits < 1)
    return pieces > 0
      ? { ...piecesReward(pieces), worth }
      : { ...goldReward('reinforcement', target / 100), worth: target };
  const r = guardReward(recruits);
  return pieces > 0
    ? {
        ...r,
        label: `${r.label} et ${pieces} pièces`,
        description: `${r.description} Et de quoi bâtir ou réparer.`,
        more: [{ id: 'pieces', qty: pieces }],
        worth,
      }
    : topUp(r, worth, target);
}

/** Un objet qui dure, utilisable tout de suite, dont le prix est proche de la valeur visée. */
function permanentReward(ctx: Ctx, wave: number, target: number): Reward {
  const all = permanentRewards(ctx.s, wave).map((r) => ({ r, price: itemById(r.id).price }));
  const near = all.filter((x) => x.price >= target * 0.6 && x.price <= target * 1.35);
  const gap = (x: { price: number }): number => Math.abs(x.price - target);
  const got =
    pick(ctx, near) ??
    all.filter((x) => x.price <= target * 1.35).sort((x, y) => gap(x) - gap(y))[0];
  return got
    ? topUp(got.r, got.price, target)
    : { ...goldReward('permanent', target / 100), worth: target };
}

/** Carte « Objet » : un objet qui dure deux fois sur trois, sinon des potions ou des parchemins. */
export function objectReward(ctx: Ctx, wave: number, target: number): Reward {
  return ctx.dice.die(3) === 1
    ? consumableReward(ctx, wave, target)
    : permanentReward(ctx, wave, target);
}

/** Carte « Recrues » : des gardes, l'entraînement d'un renfort en retard, ou des pièces. */
export function recruitReward(ctx: Ctx, wave: number, target: number): Reward {
  // Une fois sur deux, dès la vague 2 : une seule recrue, mais déjà formée.
  if (wave >= DRILL_FROM && expertFits(ctx.s) && ctx.dice.die(2) === 1) {
    const r = expertReward(ctx.s, anyExpert(ctx));
    return topUp(r, r.worth ?? 0, target);
  }
  return reinforcementReward(ctx.s, wave, target, undefined);
}

/**
 * Trois cartes après la vague `wave` (survival/cards.ts). Après les vagues 5 et 8, l'une d'elles est
 * toujours un renfort.
 */
export function rollRewards(ctx: Ctx, wave: number): Reward[] {
  const s = ctx.s;
  const companion = COMPANION_REWARD_WAVES.includes(wave)
    ? pick(
        ctx,
        COMPANION_IDS.filter((id) => !companionProblem(s, id)),
      )
    : undefined;
  const forced = companion
    ? {
        ...reinforcementReward(s, wave, rewardWorth(wave, true), companion),
        family: 'recrues' as const,
        rarity: 3 as const,
      }
    : undefined;
  return drawCards(ctx, wave, forced);
}

// ---------------------------------------------------------------------------------------------
// L'étal (26/12/2026) : les soins et les renforts toujours là, le reste tiré à chaque vague
// ---------------------------------------------------------------------------------------------

export const MARKET_SIZE = 6;
/** L'article du jour : 40 % moins cher. */
export const PROMO = 0.6;

/** Toujours en vente : potions de soins, élixirs, antidotes, armes, et les renforts. */
export function alwaysSold(e: ShopEntry): boolean {
  return (
    e.kind === 'companion' ||
    e.category === 'weapon' ||
    /^(potion-soins|elixir|antidote)/.test(e.id)
  );
}

/** En vente maintenant ? (Une partie d'avant l'étal vend encore tout.) */
export function onSale(s: GameState, e: ShopEntry): boolean {
  const market = s.survival?.market;
  return !market || alwaysSold(e) || market.ids.includes(e.id);
}

/** Six articles qui servent à quelqu'un, dont deux qui durent au moins, et un en promotion. */
export function openMarket(ctx: Ctx, rolls = 0): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  const before = rolls > 0 ? (run.market?.ids ?? []) : [];
  delete run.market;
  let left = SHOP.filter(
    (e) =>
      !alwaysSold(e) &&
      offered(s, e.id) &&
      run.wave >= e.minWave &&
      !owns(s, e.id) &&
      // Une relance ne remontre pas les mêmes.
      !before.includes(e.id),
  );
  const ids: string[] = [];
  const take = (from: readonly ShopEntry[]): void => {
    const e = pick(ctx, from);
    if (!e) return;
    left = left.filter((x) => x !== e);
    ids.push(e.id);
  };
  // Des affaires pour toutes les bourses : trois objets qui durent, le reste au hasard.
  for (let i = 0; i < 3; i++) take(left.filter((e) => e.category === 'permanent'));
  while (ids.length < MARKET_SIZE && left.length > 0) take(left);
  const promo = pick(ctx, ids) ?? null;
  run.market = { ids, promo, rolls };
}

/** Payer pour un autre étal. */
export function rerollMarket(ctx: Ctx): void {
  const run = requirePrep(ctx);
  const s = ctx.s;
  const rolls = run.market?.rolls ?? 0;
  const price = rerollPrice(s, rolls);
  if (s.money < price) fail('not_allowed', `Pas assez d’or : il faut ${formatMoney(price)}.`);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  withRunDice(ctx, `étal ${run.wave} ${rolls + 1}`, () => openMarket(ctx, rolls + 1));
  log(ctx, 'info', `L’intendant renouvelle son étal (${formatMoney(price)}).`);
}

// ---------------------------------------------------------------------------------------------
// Effets d'un achat ou d'une récompense
// ---------------------------------------------------------------------------------------------

export function addItem(ctx: Ctx, hero: Creature, itemId: string, qty: number): void {
  const stack = hero.inventory.find((i: ItemStack) => i.itemId === itemId);
  if (stack) stack.qty += qty;
  else hero.inventory.push({ itemId, qty });
  ctx.events.push({ type: 'itemsChanged', creatureId: hero.id, text: itemById(itemId).name });
  const def = itemById(itemId);
  const run = ctx.s.survival;
  if (def.permanent && run?.hero) {
    run.hero = { ...run.hero, permanent: [...(run.hero.permanent ?? []), itemId] };
    rebuildHero(ctx, 'keep');
  }
}

/** Case libre du rez-de-chaussée, dans l'enceinte, la plus proche du magicien. */
function spotNearMage(s: GameState, index: MapIndex, taken: (p: Pos) => boolean): Pos | undefined {
  const mage = heroOf(s);
  return cellsByDistance(
    index,
    mage && survivalMapOf(s).inside(mage.pos) ? mage.pos : heartPos(s),
    (cell) => cell.walkable && cell.layer === 0 && survivalMapOf(s).inside(cell) && !taken(cell),
  ).map(toPos)[0];
}

/** Cottes de mailles, Légion des perdus : ce que chaque garde a de PV en plus ou en moins. */
function outfit(s: GameState, g: Creature): void {
  const bonus = (hasUpgrade(s, 'cottes') ? 10 : 0) - (hasPact(s, 'legion') ? 6 : 0);
  const change = bonus - (g.bonusHp ?? 0);
  if (change === 0) return;
  g.bonusHp = bonus;
  g.hp = Math.max(1, g.hp + change);
}

/** Un garde de plus, à son poste s'il est libre, sinon dans la cour près du cœur. */
export function recruitGuard(ctx: Ctx): Creature {
  const s = ctx.s;
  const t = ctx.world.templates[GUARD_TEMPLATE];
  const index = ctx.world.maps[survivalMapOf(s).id];
  if (!t || !index) fail('not_allowed', 'Garde introuvable.');
  const taken = (p: Pos): boolean =>
    s.creatures.some(
      (c) => c.mapId === survivalMapOf(s).id && !c.dead && c.pos.x === p.x && c.pos.y === p.y,
    ) || (s.traps ?? []).some((tr) => tr.pos.x === p.x && tr.pos.y === p.y);
  // Un poste libre, sinon à côté du magicien : une recrue se voit arriver.
  const post = survivalMapOf(s)
    .guards.map(([x, y]): Pos => ({ x, y, layer: 0 }))
    .find((p) => index.cellAtPos(p)?.walkable && !taken(p));
  const spot = post ?? spotNearMage(s, index, taken);
  if (!spot) fail('not_allowed', 'Plus de place dans la cour.');
  let n = 1;
  while (s.creatures.some((c) => c.id === `garde-${n}`)) n++;
  const g = newCreature(t, `garde-${n}`, `${t.name} ${n}`, survivalMapOf(s).id, spot);
  outfit(s, g);
  s.creatures.push(g);
  log(ctx, 'info', `${g.name} rejoint la défense ${survivalMapOf(s).of}.`);
  return g;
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
  const spot = spotNearMage(s, index, taken);
  if (!spot) fail('not_allowed', 'Plus de place dans la cour.');
  const c = newCreature(t, id, companionSpec(id).name, survivalMapOf(s).id, spot);
  c.companion = id;
  if (isChallenger(s)) c.frail = true;
  s.creatures.push(c);
  log(ctx, 'info', `${c.name} (${t.summary}) rejoint la défense ${survivalMapOf(s).of}.`);
}

/** Lot 11 : les renforts suivent le niveau du magicien (montée de niveau). */
function levelCompanions(ctx: Ctx, level: number): void {
  // Challenger : ils ne suivent pas ; chaque niveau se paie ou se gagne (décision du 25/12/2026).
  // Rogue Riders n'a pas d'or : les recrues y montent avec le héros (décision du 27/12/2026).
  if (isChallenger(ctx.s) && !ctx.s.road) return;
  for (const c of aliveCompanions(ctx.s)) setCompanionLevel(ctx, c, level);
}

function setCompanionLevel(ctx: Ctx, c: Creature, level: number): void {
  const t = c.companion ? ctx.world.templates[companionTemplateId(c.companion, level)] : undefined;
  if (!t) return;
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

function grant(
  ctx: Ctx,
  kind: 'item' | 'guard' | 'caltrops' | 'gold' | 'companion',
  id: string,
  qty: number,
) {
  const run = ctx.s.survival;
  const hero = heroOf(ctx.s);
  if (!run || !hero) fail('not_allowed', 'Pas de héros.');
  if (kind === 'gold') {
    ctx.s.money += qty;
    ctx.events.push({ type: 'moneyChanged', delta: qty });
    return;
  }
  if (kind === 'guard') {
    const { join, over } = guardRoom(ctx.s, qty);
    for (let i = 0; i < join; i++) recruitGuard(ctx);
    if (over > 0) {
      grant(ctx, 'gold', 'or', GUARD_REFUND * 100 * over);
      log(
        ctx,
        'info',
        `Garnison pleine (${maxGuards(ctx.s)}) : ${GUARD_REFUND * over} po à la place de ${over === 1 ? 'la recrue' : `${over} recrues`}.`,
      );
    }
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

/** Donner un article acheté : dans le sac du héros choisi, ou au magicien. */
export function deliver(ctx: Ctx, r: Reward, forId: string | undefined): void {
  const buyer = equipped(ctx.s).find((c) => c.id === forId);
  if (r.kind !== 'relic' && buyer && ITEMS[r.id]) addItem(ctx, buyer, r.id, r.qty);
  else giveReward(ctx, r);
}

/** Un objet lié à votre héros (permanent). */
export const grantItem = (ctx: Ctx, id: string): void => grant(ctx, 'item', id, 1);

function giveReward(ctx: Ctx, r: Reward): void {
  const run = ctx.s.survival;
  if (r.prize && run) {
    run.contract = { id: r.id.replace('contrat-', ''), prize: r.prize };
    log(ctx, 'info', `Contrat accepté : ${contractById(run.contract.id)?.effect ?? ''}`);
    return;
  }
  const relic = relicById(r.id);
  if (relic) {
    if (run) run.relics = [...(run.relics ?? []), relic.id];
    log(ctx, 'info', `Relique « ${relic.name} » : ${relic.effect}`);
    return;
  }
  giveOne(ctx, r.id, r.qty);
  for (const x of r.more ?? []) giveOne(ctx, x.id, x.qty);
  if (r.gold) giveOne(ctx, 'or', r.gold);
}

/** Cartes de vague sans objet : sort, don, amélioration, relique mineure. Vrai : c'en était une. */
function giveCard(ctx: Ctx, run: NonNullable<GameState['survival']>, id: string): boolean {
  const cut = id.indexOf('-');
  const what = id.slice(cut + 1);
  switch (id.slice(0, cut)) {
    case 'sort':
      if (!run.hero) return true;
      run.hero = { ...run.hero, extraSpells: [...(run.hero.extraSpells ?? []), what] };
      rebuildHero(ctx, 'keep');
      return true;
    case 'don':
      if (!run.hero) return true;
      run.hero = { ...run.hero, extraFeats: [...(run.hero.extraFeats ?? []), what] };
      rebuildHero(ctx, 'keep');
      return true;
    case 'ouvrage':
      if (!upgradeById(what)) return false;
      run.upgrades = [...(run.upgrades ?? []), what];
      if (what === 'cottes')
        for (const c of ctx.s.creatures) if (c.npcAlly && !c.dead) outfit(ctx.s, c);
      return true;
    case 'mineure':
      if (!minorById(what)) return false;
      run.minors = [...(run.minors ?? []), what];
      return true;
    case 'heros':
      // Déjà gagnée entre-temps (montée de niveau) : de l'or.
      if (!gainTrait(ctx, what)) grant(ctx, 'gold', 'or', 4000);
      return true;
    default:
      return false;
  }
}

/** Un élément d'une récompense : objet, garde, renfort, chausse-trappes, pièces ou or. */
function giveOne(ctx: Ctx, id: string, qty: number): void {
  const run = ctx.s.survival;
  if (id === 'pieces') {
    if (run?.works) run.works = { ...run.works, points: run.works.points + qty };
    return;
  }
  if (id === 'pouvoir') return;
  if (run && giveCard(ctx, run, id)) return;
  const expert = specOfReward(id);
  if (expert) return giveExpert(ctx, expert);
  const pupil = trainingOfEntry(id);
  if (pupil) {
    const c = traineesOf(ctx.s).find((x) => x.companion === pupil);
    // Mort ou déjà au niveau du magicien entre-temps : l'équivalent en or.
    if (c) trainOne(ctx, c);
    else grant(ctx, 'gold', 'or', 3000);
    return;
  }
  const kind =
    id === 'or'
      ? 'gold'
      : id === 'garde'
        ? 'guard'
        : id === 'chausse-trappes'
          ? 'caltrops'
          : companionOfEntry(id)
            ? 'companion'
            : 'item';
  grant(ctx, kind, id, qty);
}

/**
 * Gain promis plus tôt (prime d'une menace, gain d'un pacte). S'il n'a plus d'objet (acheté
 * entre-temps), de l'or à la place ; les recrues de trop aussi deviennent de l'or.
 */
export function grantReward(ctx: Ctx, r: Reward, why: string): void {
  const s = ctx.s;
  const stale = r.kind === 'permanent' && r.id !== 'or' && owns(s, r.id);
  // Relique déjà gagnée entre-temps : une autre. Maximum atteint : l'échanger contre l'une des
  // vôtres, ou prendre l'or ; de l'or tout de suite si un échange attend déjà.
  const run = s.survival;
  if (r.kind === 'relic' && r.id !== 'or' && run) {
    const full = (run.relics ?? []).length >= maxRelics(s);
    if (full && (run.relicOffer?.length || run.phase !== 'prep'))
      return grantReward(ctx, RELIC_GOLD, why);
    if (hasRelic(s, r.id)) return grantReward(ctx, relicReward(ctx) ?? RELIC_GOLD, why);
    if (full) {
      run.relicOffer = [r, RELIC_GOLD];
      run.relicWhy = why;
      log(ctx, 'info', `${why} : ${r.label}, contre l’une de vos reliques.`);
      return;
    }
  }
  const given = stale ? goldReward(r.kind, 30) : r;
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
  label: ['Une recrue', 'Deux recrues', 'Trois recrues'][qty - 1] ?? `${qty} recrues`,
  description: 'Gardes de niveau 1 : matraque et arbalète.',
});

/** Le trésor d'un boss quand on a déjà toutes ses reliques. */
export const RELIC_GOLD: Reward = goldReward('relic', 80);

/** Une relique que l'on n'a pas, ou null. Au maximum, elle s'échangera contre une des vôtres. */
export function relicReward(ctx: Ctx): Reward | null {
  const s = ctx.s;
  const r = pick(ctx, relicsLeft(s));
  return r
    ? { kind: 'relic', id: r.id, qty: 1, label: `Relique : ${r.name}`, description: r.effect }
    : null;
}

/** Boss vaincu : trois reliques parmi lesquelles choisir (au maximum, en échange d'une des vôtres). */
export function rollRelicOffer(ctx: Ctx): Reward[] {
  const out: Reward[] = [];
  while (out.length < 3) {
    const seen = out.map((r) => r.id);
    const r = pick(
      ctx,
      relicsLeft(ctx.s).filter((x) => !seen.includes(x.id)),
    );
    if (!r) break;
    out.push({ kind: 'relic', id: r.id, qty: 1, label: r.name, description: r.effect });
  }
  const full = (ctx.s.survival?.relics ?? []).length >= maxRelics(ctx.s);
  return out.length === 0 ? [RELIC_GOLD] : full ? [...out, RELIC_GOLD] : out;
}

/** Au maximum de reliques : rendre celle-ci pour en prendre une autre. */
export function tradeRelic(ctx: Ctx, drop: string | undefined): void {
  const run = requirePrep(ctx);
  const old = relicById(drop ?? '');
  if (!old || !hasRelic(ctx.s, old.id))
    fail('not_allowed', 'Choisissez la relique que vous rendez en échange.');
  run.relics = (run.relics ?? []).filter((id) => id !== old.id);
  log(ctx, 'info', `Vous rendez « ${old.name} ».`);
}

export function chooseRelic(ctx: Ctx, intent: Extract<Intent, { type: 'chooseRelic' }>): void {
  const run = requirePrep(ctx);
  const r = run.relicOffer?.[intent.index];
  if (!r) fail('not_allowed', 'Aucune relique à choisir.');
  if (relicById(r.id) && (run.relics ?? []).length >= maxRelics(ctx.s))
    tradeRelic(ctx, intent.drop);
  run.relicOffer = null;
  const why = run.relicWhy ?? 'Trésor du boss';
  delete run.relicWhy;
  grantReward(ctx, r, why);
}

/** Un gain de valeur 1 (petit) à 3 (gros) ; il grossit avec les vagues. */
function rollGain(ctx: Ctx, size: Danger, wave: number): Reward {
  const s = ctx.s;
  // Une fois sur deux, un gros gain est une relique.
  if (size === 3 && ctx.dice.die(2) === 1) {
    const relic = relicReward(ctx);
    if (relic) return relic;
  }
  const room = maxGuards(s) - aliveGuards(s);
  const permanents = permanentRewards(s, wave);
  const potion = wave >= 6 ? 'potion-soins-moderee' : 'potion-soins-inferieure';
  const options: Reward[] =
    size === 1
      ? [
          goldReward('consumable', 20 + wave),
          piecesReward(4 + Math.floor(wave / 3)),
          itemReward('consumable', potion, 1),
        ]
      : size === 2
        ? [
            goldReward('consumable', 45),
            piecesReward(9),
            itemReward('consumable', potion, 2),
            ...(room >= 1 ? [guardReward(1)] : []),
            ...traineesOf(s).slice(0, 1).map(trainingReward),
          ]
        : [
            goldReward('consumable', 70 + 5 * wave),
            piecesReward(14 + wave),
            ...(room >= 3 ? [guardReward(3)] : []),
            ...[pick(ctx, permanents)].filter((r) => r !== undefined),
          ];
  return pick(ctx, options) ?? goldReward('consumable', 25);
}

/** Objets permanents qui serviraient tout de suite au magicien (une rune doit pouvoir se graver). */
function permanentRewards(s: GameState, wave: number): Reward[] {
  return SHOP.filter(
    (e) =>
      e.category === 'permanent' &&
      offered(s, e.id) &&
      wave >= e.minWave &&
      !owns(s, e.id) &&
      !runeProblem(s, e.id) &&
      (!itemById(e.id).permanent || !!s.survival?.hero),
  ).map((e) => itemReward('permanent', e.id));
}

// ---------------------------------------------------------------------------------------------
// Événements (étape B)
// ---------------------------------------------------------------------------------------------

/** Un événement que cette run n'a pas encore vu, et ce qu'il peut donner (montré avant le choix). */
export function rollEvent(ctx: Ctx): void {
  prepareEvent(ctx, drawEvent(ctx));
}

/** Ouvre un événement et tire d'avance tout ce qu'il peut donner. */
export function prepareEvent(ctx: Ctx, id: string | null): void {
  const run = ctx.s.survival;
  if (!run) return;
  run.eventId = id;
  run.eventRoll = null;
  const ends = (eventById(id ?? '')?.choices ?? []).flatMap((c) => [
    c.success,
    c.failure,
    c.crit,
    c.fumble,
  ]);
  const gives = (fits: (o: EventEffects) => boolean): boolean => ends.some((o) => !!o && fits(o));
  run.eventGifts = {
    ...(gives((o) => !!o.relic) ? { relic: relicReward(ctx) ?? goldReward('relic', 80) } : {}),
    ...(gives((o) => !!o.permanent) ? { permanent: permanentGift(ctx) } : {}),
    ...(gives((o) => o.gift === 'rune') ? { rune: runeGift(ctx) } : {}),
    ...(gives((o) => o.gift === 'scrolls')
      ? { scrolls: scrollReward(ctx, run.wave, rewardWorth(run.wave, false)) }
      : {}),
    ...(gives((o) => o.gift === 0) ? { wares: rollWares(ctx, run.wave) } : {}),
  };
}

/** Une rune utile, la plus chère d'un tirage de deux ; sinon un autre objet qui dure. */
function runeGift(ctx: Ctx): Reward {
  const runes = permanentRewards(ctx.s, ctx.s.survival?.wave ?? 0).filter(
    (r) => itemById(r.id).rune,
  );
  const [a, b] = [pick(ctx, runes), pick(ctx, runes)];
  if (!a || !b) return permanentGift(ctx);
  return itemById(a.id).price >= itemById(b.id).price ? a : b;
}

/** Remise du marchand ambulant. */
export const WARE_DISCOUNT = 2 / 3;
/** Une relique ne se vend nulle part ailleurs : 70 po. */
export const RELIC_PRICE = 7000;

/** Étal du marchand ambulant : une relique, un objet cher, un lot de potions ou de parchemins. */
function rollWares(ctx: Ctx, wave: number): { reward: Reward; price: number }[] {
  const off = (worth: number): number => Math.round((worth * WARE_DISCOUNT) / 100) * 100;
  const relic = relicReward(ctx);
  // Des raretés : ce que la boutique ne vendra que deux vagues plus tard, à portée de bourse.
  const rare = permanentRewards(ctx.s, wave + 2).filter(
    (r) => itemById(r.id).price <= (60 + 15 * wave) * 100,
  );
  const things: Reward[] = [];
  while (things.length < (relic ? 1 : 2)) {
    const seen = things.map((r) => r.id);
    const dear = rare
      .filter((r) => !seen.includes(r.id))
      .sort((x, y) => itemById(y.id).price - itemById(x.id).price)
      .slice(0, 6);
    const r = pick(ctx, dear);
    if (!r) break;
    things.push(r);
  }
  const lot = consumableReward(ctx, wave, rewardWorth(wave, false));
  return [
    ...(relic ? [{ reward: relic, price: RELIC_PRICE }] : []),
    ...things.map((reward) => ({ reward, price: off(itemById(reward.id).price * reward.qty) })),
    { reward: lot, price: off(lot.worth ?? rewardWorth(wave, false)) },
  ].slice(0, 3);
}

function permanentGift(ctx: Ctx): Reward {
  return (
    pick(ctx, permanentRewards(ctx.s, ctx.s.survival?.wave ?? 0)) ?? goldReward('permanent', 60)
  );
}

/** La suite d'un ancien choix d'abord ; sinon un événement pas encore vu. */
function drawEvent(ctx: Ctx): string | null {
  const s = ctx.s;
  const run = s.survival;
  const guards = aliveGuards(s);
  const due = (run?.eventNext ?? []).find((id) => {
    const e = eventById(id);
    return !!e && eventFits(s, e, guards);
  });
  if (run && due) {
    run.eventNext = (run.eventNext ?? []).filter((id) => id !== due);
    return due;
  }
  const seen = run?.eventsSeen ?? [];
  const fits = EVENTS.filter((e) => !e.chained && eventFits(s, e, guards));
  const fresh = fits.filter((e) => !seen.includes(e.id));
  // Les siens passent devant une fois sur trois.
  const own = fresh.filter((e) => e.kit);
  if (own.length > 0 && ctx.dice.die(3) === 1) return pick(ctx, own)?.id ?? null;
  return pick(ctx, fresh.length > 0 ? fresh : fits)?.id ?? null;
}

const CHECK_ATTRIBUTE = {
  arcana: 'int',
  occultism: 'int',
  society: 'int',
  crafting: 'int',
  religion: 'wis',
  nature: 'wis',
  medicine: 'wis',
  diplomacy: 'cha',
  deception: 'cha',
  acrobatics: 'dex',
  stealth: 'dex',
} as const;

/** Bonus d'un héros au jet d'un événement ; compétence non entraînée : l'attribut seul. */
export function eventBonus(world: World, c: Creature, check: EventCheck): number {
  const t = templateOf(world, c);
  switch (check) {
    case 'perception':
    case 'will':
    case 'fortitude':
    case 'reflex':
    case 'intimidation':
      return t[check];
    case 'athletics':
      return athleticsOf(world, c);
    default: {
      // Représentation impressionnante, Médecine naturelle (survival/paths.ts).
      const swap =
        check === 'diplomacy' && t.abilities.performer
          ? t.skills?.performance
          : check === 'medicine' && t.abilities.naturalMedicine
            ? t.skills?.nature
            : undefined;
      return Math.max(t.skills?.[check] ?? rawSkill(t, CHECK_ATTRIBUTE[check]), swap ?? -Infinity);
    }
  }
}

/** Ceux qui peuvent tenter un jet, du plus doué au moins doué. */
export function eventHeroes(
  s: GameState,
  world: World,
  check: EventCheck,
): { hero: Creature; bonus: number }[] {
  return equipped(s)
    .map((hero) => ({
      hero,
      bonus:
        Math.max(
          eventBonus(world, hero, check),
          // Le Locataire répond avec la meilleure de ses trois âmes.
          ...(hero.id === s.survival?.heroId ? soulTemplates(s) : []).map((t) =>
            eventBonus({ ...world, templates: { ...world.templates, [t.id]: t } }, hero, check),
          ),
        ) + (hero.id === s.survival?.heroId && hasTrait(s, 'temoin') ? 3 : 0),
    }))
    .sort((a, b) => b.bonus - a.bonus);
}

export function chooseEvent(ctx: Ctx, intent: Extract<Intent, { type: 'chooseEvent' }>): void {
  const run = requirePrep(ctx);
  const s = ctx.s;
  const event = eventById(run.eventId ?? '');
  const choice = event?.choices[intent.index];
  if (!event || !choice) fail('not_allowed', 'Aucun événement en cours.');
  if (run.eventRoll) fail('not_allowed', 'Le jet est fait : relancez-le ou gardez-le.');
  const problem = eventChoiceProblem(s, choice);
  if (problem) fail('not_allowed', problem);
  const heroes = choice.check ? eventHeroes(s, ctx.world, choice.check) : [];
  const who = intent.heroId ? heroes.find((x) => x.hero.id === intent.heroId) : heroes[0];
  if (choice.check && !who) fail('not_allowed', 'Ce héros ne peut pas tenter sa chance.');
  const spent = (choice.cost?.gold ?? 0) * 100;
  if (spent) {
    s.money -= spent;
    ctx.events.push({ type: 'moneyChanged', delta: -spent });
  }
  if (choice.cost?.pieces && run.works)
    run.works = { ...run.works, points: run.works.points - choice.cost.pieces };
  if (choice.cost?.keys && run.region) run.region.keys -= choice.cost.keys;
  if (choice.cost?.provisions && run.region) run.region.provisions -= choice.cost.provisions;
  const ware =
    choice.cost?.ware === undefined ? undefined : run.eventGifts?.wares?.[choice.cost.ware];
  if (ware) {
    s.money -= ware.price;
    ctx.events.push({ type: 'moneyChanged', delta: -ware.price });
  }
  if (choice.stay) {
    applyOutcome(ctx, choice.success, run.heroId);
    if (ware) ware.sold = true;
    return;
  }
  if (!choice.check || !who) {
    endEvent(ctx, event, choice);
    return;
  }
  const natural = ctx.dice.die(20);
  const dc = eventDc(run.level ?? 3, choice);
  const roll: EventRoll = {
    heroId: who.hero.id,
    check: choice.check,
    natural,
    bonus: who.bonus,
    dc,
    faces: eventFaces(choice, who.bonus, dc),
  };
  const degree = roll.faces[natural - 1] ?? 'failure';
  // Raté, et un point d'héroïsme en poche : la décision revient au joueur (settleEvent).
  if ((degree === 'failure' || degree === 'critFailure') && heroPointsOf(who.hero) > 0) {
    run.eventRoll = { index: intent.index, roll };
    return;
  }
  endEvent(ctx, event, choice, roll);
}

/** Relancer le jet raté (le second résultat compte, même pire : Player Core) ou s'y tenir. */
export function settleEvent(ctx: Ctx, intent: Extract<Intent, { type: 'settleEvent' }>): void {
  const run = requirePrep(ctx);
  const event = eventById(run.eventId ?? '');
  const pending = run.eventRoll;
  const choice = pending ? event?.choices[pending.index] : undefined;
  if (!event || !pending || !choice) fail('not_allowed', 'Aucun jet en attente.');
  let { roll } = pending;
  if (intent.reroll) {
    const hero = ctx.s.creatures.find((c) => c.id === roll.heroId);
    if (!hero || heroPointsOf(hero) < 1) fail('not_allowed', 'Plus de point d’héroïsme.');
    hero.heroPoints = heroPointsOf(hero) - 1;
    log(
      ctx,
      'info',
      `${hero.name} dépense 1 point d’héroïsme et relance (premier jet : ${roll.natural}).`,
    );
    roll = { ...roll, natural: ctx.dice.die(20), first: roll.natural };
  } else roll = { ...roll, kept: true };
  run.eventRoll = null;
  endEvent(ctx, event, choice, roll);
}

/** Le dénouement : ses effets, son texte, et l'événement est clos. */
function endEvent(ctx: Ctx, event: EventDef, choice: EventChoice, roll?: EventRoll): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run) return;
  let out = choice.success;
  let told = '';
  if (roll) {
    const degree = roll.faces[roll.natural - 1] ?? 'failure';
    out = outcomeOf(choice, degree);
    const name = s.creatures.find((c) => c.id === roll.heroId)?.name ?? '';
    told = `${name}, ${CHECK_NAMES[roll.check]} : ${roll.natural} ${signed(roll.bonus)} = ${roll.natural + roll.bonus} contre DD ${roll.dc}. ${EVENT_DEGREE_NAMES[degree]}. `;
  }
  run.eventId = null;
  run.eventsSeen = [...(run.eventsSeen ?? []), event.id];
  log(ctx, 'info', `${event.title} — ${choice.label}. ${told}${out.text}`);
  const { got, lost } = applyOutcome(ctx, out, roll?.heroId ?? run.heroId);
  run.eventGifts = null;
  run.eventNote = {
    title: event.title,
    text: out.text,
    got,
    ...(lost.length ? { lost } : {}),
    ...(roll ? { roll } : {}),
  };
}

/** Applique un dénouement et renvoie ce qui a changé, en clair : gains d'un côté, pertes de l'autre. */
function applyOutcome(
  ctx: Ctx,
  o: EventEffects,
  heroId: string,
): { got: string[]; lost: string[] } {
  const s = ctx.s;
  const run = s.survival;
  const got: string[] = [];
  const lost: string[] = [];
  if (!run) return { got, lost };
  const tell = (line: EffectLine): void => {
    (line.good === false ? lost : got).push(line.text);
  };
  const give = (r: Reward): void => {
    const relics = run.relics?.length ?? 0;
    const money = s.money;
    const guards = aliveGuards(s);
    grantReward(ctx, r, 'Événement');
    // Ce qui a vraiment été donné (de l'or remplace un gain devenu impossible).
    const relic = (run.relics?.length ?? 0) > relics ? run.relics?.at(-1) : undefined;
    const def = relic ? relicById(relic) : undefined;
    const joined = aliveGuards(s) - guards;
    if (joined > 0)
      got.push(`${joined > 1 ? `${joined} recrues rejoignent` : 'Une recrue rejoint'} la garnison`);
    const missed = guardsIn(r) - joined;
    if (missed > 0)
      lost.push(
        `Garnison pleine : ${missed > 1 ? `${missed} recrues repartent` : 'une recrue repart'}`,
      );
    if (joined > 0 && s.money === money) return;
    got.push(
      def
        ? `Relique « ${def.name} » : ${def.effect}`
        : s.money > money
          ? `+${formatMoney(s.money - money)}`
          : r.label,
    );
  };
  if (o.gold && o.gold > 0) give(goldReward('consumable', o.gold));
  if (o.gold && o.gold < 0) {
    const loss = Math.min(s.money, -o.gold * 100);
    s.money -= loss;
    ctx.events.push({ type: 'moneyChanged', delta: -loss });
    lost.push(`−${formatMoney(loss)}`);
  }
  if (o.pieces && o.pieces > 0) give(piecesReward(o.pieces));
  if (o.pieces && o.pieces < 0 && run.works) {
    const loss = Math.min(run.works.points, -o.pieces);
    run.works = { ...run.works, points: run.works.points - loss };
    lost.push(`−${loss} pièces de construction`);
  }
  if (o.item) give(itemReward('consumable', o.item.id, o.item.qty));
  if (o.caltrops)
    give({
      kind: 'consumable',
      id: 'chausse-trappes',
      qty: o.caltrops,
      label: `Chausse-trappes à poser : +${o.caltrops}`,
      description: '',
    });
  if (o.relic) give(run.eventGifts?.relic ?? relicReward(ctx) ?? goldReward('relic', 80));
  if (o.permanent) give(run.eventGifts?.permanent ?? permanentGift(ctx));
  if (o.guards && o.guards > 0) give(guardReward(o.guards));
  if (o.expert) {
    const spec = o.expert === 'hasard' ? anyExpert(ctx) : o.expert;
    const money = s.money;
    grantReward(ctx, expertReward(s, spec), 'Événement');
    got.push(
      s.money > money
        ? `Garnison pleine : +${formatMoney(s.money - money)}`
        : `${GUARD_SPECS[spec].name} : ${GUARD_SPECS[spec].text}`,
    );
  }
  for (let i = 0; i < -(o.guards ?? 0); i++) {
    // Un garde ordinaire d'abord.
    const gone =
      s.creatures.filter(isPlainGuard).at(-1) ??
      s.creatures.filter((c) => c.npcAlly && !c.dead).at(-1);
    if (!gone) break;
    s.creatures = s.creatures.filter((c) => c.id !== gone.id);
    lost.push(`${gone.name} est perdu`);
  }
  if (o.heroPoint) {
    gainHeroPoints(ctx, 'événement');
    got.push('+1 point d’héroïsme');
  }
  if (o.boons?.length) {
    run.boons = [...new Set([...(run.boons ?? []), ...o.boons])];
    o.boons.map(boonLine).forEach(tell);
  }
  for (const id of o.scars ?? []) {
    const scar = addScar(s, id, heroId);
    const line = scarLine(id);
    const name = s.creatures.find((c) => c.id === scar?.heroId)?.name;
    tell(name ? { ...line, text: `${line.text} (${name})` } : line);
  }
  const r = run.region;
  if (o.gift !== undefined) {
    const g =
      typeof o.gift === 'number'
        ? run.eventGifts?.wares?.[o.gift]?.reward
        : run.eventGifts?.[o.gift];
    if (g) give(g);
  }
  if (o.rest)
    for (const c of s.creatures)
      if (c.side === 'party' && !c.structure && !c.summon && !c.dead && !unhealable(s, c.id))
        c.hp = maxHpOf(ctx.world, c);
  if (o.rest) got.push('Toute la défense a retrouvé ses PV.');
  if (o.cure) {
    run.scars = (run.scars ?? []).filter((x) => !x.heroId || scarDef(x.id).good);
    got.push('Plus aucune séquelle chez vos héros.');
  }
  if (o.heartUp) {
    if (growHeart(ctx)) got.push('+20 PV au maximum du cœur');
    else give(goldReward('permanent', 15));
  }
  if (o.trait) {
    const t = pick(ctx, traitsLeft(s));
    if (t && gainTrait(ctx, t.id)) got.push(`${t.name} : ${t.effect}`);
    else give(goldReward('permanent', 40));
  }
  if (o.oath) {
    run.oathDue = (run.oathDue ?? 0) + 1;
    offerOath(ctx);
    got.push('Un serment à choisir');
  }
  if (o.law) {
    const line = freeLaw(ctx);
    if (line) got.push(line);
    else give(goldReward('permanent', 30));
  }
  if (o.pardon) {
    if (pardon(ctx)) got.push('Son dernier revers est effacé.');
    else give(goldReward('permanent', 25));
  }
  if (o.recall && run.hero) {
    const back = recallSpells(ctx, o.recall);
    if (back.length > 0) got.push(`Retrouvés : ${back.join(', ')}`);
    else give(goldReward('permanent', 15 * o.recall));
  }
  if (o.voucher) {
    run.voucher = true;
    got.push('Le prochain renfort acheté est à moitié prix.');
  }
  if (o.key && r) {
    r.keys += o.key;
    got.push('Une clé de caveau');
  }
  if (o.provisions && r) {
    const before = r.provisions;
    r.provisions = Math.max(0, Math.min(PROVISIONS_MAX, r.provisions + o.provisions));
    got.push(`${signed(r.provisions - before)} provisions (${r.provisions} sur ${PROVISIONS_MAX})`);
  }
  if (o.reveal && r) {
    reveal(r, r.at, o.reveal + 1);
    got.push('La carte se dévoile autour de vous.');
  }
  if (o.next) {
    run.eventNext = [...(run.eventNext ?? []).filter((id) => id !== o.next), o.next];
    got.push('Cette histoire aura une suite, à la prochaine sortie.');
  }
  return { got, lost };
}

/** Pourquoi cette trace ne se soigne pas maintenant, ou null. */
export function cureProblem(s: GameState, scar: Scar): string | null {
  const care = scarDef(scar.id).care;
  if (!care) return 'Seul le repos en vient à bout.';
  if (scar.heroId && hasTier(s, TIER.noCare)) return 'L’infirmerie est fermée à ce palier.';
  if (care.gold && s.money < care.gold * 100) return 'Pas assez d’or.';
  if (care.pieces && (s.survival?.works?.points ?? 0) < care.pieces)
    return 'Pas assez de pièces de construction.';
  return null;
}

/** Se débarrasser d'une séquelle avant son terme. */
export function cureScar(ctx: Ctx, intent: Extract<Intent, { type: 'cureScar' }>): void {
  const run = requirePrep(ctx);
  const s = ctx.s;
  const scar = run.scars?.[intent.index];
  if (!scar || scarDef(scar.id).good) fail('not_allowed', 'Rien à soigner.');
  const problem = cureProblem(s, scar);
  if (problem) fail('not_allowed', problem);
  const { name, care } = scarDef(scar.id);
  if (care?.gold) {
    s.money -= care.gold * 100;
    ctx.events.push({ type: 'moneyChanged', delta: -care.gold * 100 });
  }
  if (care?.pieces && run.works)
    run.works = { ...run.works, points: run.works.points - care.pieces };
  run.scars = run.scars?.filter((x) => x !== scar);
  log(ctx, 'info', `${name} : c’est fini.`);
}

/** Boss possibles : un toutes les cinq vagues ; après la 25e, ceux des vagues 20 et plus. */
export function bossesAt(wave: number): readonly BossDef[] {
  if (wave % 5 !== 0) return [];
  const own = BOSSES.filter((b) => b.wave === wave);
  return own.length > 0 ? own : BOSSES.filter((b) => b.wave >= 20);
}

/** Engins d'une menace : un le plus souvent, deux parfois quand le danger est élevé. */
export function rollEngines(ctx: Ctx, wave: number, danger: Danger): EngineKind[] {
  if (wave < SIEGE_FROM) return [];
  let left = usefulEngines(ctx.s);
  const out: EngineKind[] = [];
  for (const chance of danger === 3 ? [70, 30] : danger === 2 ? [50] : [25]) {
    if (left.length === 0 || ctx.dice.die(100) > chance) break;
    const e = pick(ctx, left);
    if (!e) break;
    left = left.filter((x) => x !== e);
    out.push(e);
  }
  return out;
}

/** Une menace de ce danger, surtout parmi `local` (les habitués de la contrée). */
export function rollThreat(
  ctx: Ctx,
  wave: number,
  danger: Danger,
  local: readonly string[],
  /** Thèmes déjà annoncés ailleurs sur la carte : jamais deux fois la même vague au choix. */
  taken: readonly string[] = [],
): Threat | null {
  const last = ctx.s.survival?.threat?.themeId;
  const every = THREAT_THEMES.filter((t) => themeFits(t, wave));
  const free = every.filter((t) => !taken.includes(t.id));
  const all = free.length > 0 ? free : every;
  // Pas deux fois de suite le même thème, s'il en reste assez.
  const fits = all.length > 3 ? all.filter((t) => t.id !== last) : all;
  const near = fits.filter((t) => local.includes(t.id));
  const theme = pick(ctx, near.length > 0 && ctx.dice.die(5) > 1 ? near : fits);
  if (!theme) return null;
  const engines = theme.siege ? rollEngines(ctx, wave, danger) : [];
  return {
    themeId: theme.id,
    danger,
    ...(engines.length ? { engines } : {}),
    // La prime suit le danger : rien, une petite, une grosse (souvent une relique).
    bonus: danger === 1 ? null : rollGain(ctx, danger === 3 ? 3 : 1, wave),
  };
}

/** Runs commencées avant la carte de route : la menace déjà proposée se choisit encore. */
export function chooseThreat(ctx: Ctx, intent: Extract<Intent, { type: 'chooseThreat' }>): void {
  const run = requirePrep(ctx);
  const t = run.threats?.[intent.index];
  if (!t) fail('not_allowed', 'Aucune menace à choisir.');
  run.nextThreat = intent.index;
  const theme = themeById(t.themeId);
  log(ctx, 'info', `Prochaine menace : ${theme?.name ?? t.themeId} (${DANGER_NAMES[t.danger]}).`);
}

/** Pourquoi ce pacte n'a pas de sens dans cette run (déjà pris, sans effet…). */
function pactUseless(s: GameState, world: World, id: string): boolean {
  if (hasPact(s, id)) return true;
  const set = s.survival?.settings;
  if (['ermite', 'encre', 'page', 'source'].includes(id) && !heroCasts(s)) return true;
  if (id === 'nuit') return set?.light === 'day';
  if (id === 'brume') return !survivalMapOf(s).outdoor || !!set?.fog;
  // 25/12/2026 : seulement ce qui gêne cette équipe-là.
  const team = aliveCompanions(s);
  if (id === 'solde') return team.length >= maxCompanions(s) && traineesOf(s).length === 0;
  if (id === 'desertion') return aliveGuards(s) <= 3;
  if (id === 'fanatisme') return ![heroOf(s), ...team].some((c) => !!c && scares(world, c));
  if (id === 'corrosif')
    return aliveGuards(s) === 0 && !team.some((c) => !templateOf(world, c).spellcasting);
  if (id === 'vermoulu')
    return (
      s.creatures.filter(
        (c) => c.structure === 'gate' || c.structure === 'palisade' || c.structure === 'barricade',
      ).length < 2
    );
  if (id === 'nuit')
    return [heroOf(s), ...team].every((c) => !c || !!templateOf(world, c).senses?.darkvision);
  return false;
}

/** Ce héros sait-il effrayer ? (sort de terreur, ou Démoraliser avec une vraie Intimidation) */
function scares(world: World, c: Creature): boolean {
  const t = templateOf(world, c);
  const slots = c.spellcasting?.slots ?? [];
  return (
    slots.some((x) => !!x.spellId && spellById(x.spellId).fearTrait) ||
    [...(t.spellcasting?.cantrips ?? []), ...(t.spellcasting?.repertoire ?? [])].some(
      (id) => !!t.spellcasting?.spontaneous && spellById(id).fearTrait,
    ) ||
    t.intimidation >= t.level + 3 ||
    c.inventory.some((i) => i.itemId === 'masque-demon' || i.itemId === 'rune-effroyable')
  );
}

/** Valeur en or du gain d'un pacte, par poids du malus, quand il reste huit vagues à le porter. */
const PACT_WORTH: Readonly<Record<Danger, number>> = { 1: 2500, 2: 4500, 3: 8000 };

/** Un malus porté moins longtemps se paie moins cher. */
export function pactWorth(s: GameState, weight: Danger, wave: number): number {
  const left = s.survival?.endless ? 8 : Math.max(0, WAVE_COUNT - wave);
  return Math.round((PACT_WORTH[weight] * (0.3 + (0.7 * Math.min(8, left)) / 8)) / 500) * 500;
}

/** Gain d'un pacte : à poids égal, or, pièces, potions, recrues et objets valent le même prix. */
function pactGain(ctx: Ctx, weight: Danger, wave: number, seen: readonly string[]): Reward {
  const s = ctx.s;
  const worth = pactWorth(s, weight, wave);
  // Une fois sur deux, un gros malus offre une relique (sans prix : aucune n'est en vente).
  if (weight === 3 && ctx.dice.die(2) === 1) {
    const relic = relicReward(ctx);
    if (relic) return relic;
  }
  const potion = wave >= 6 ? 'potion-soins-moderee' : 'potion-soins-inferieure';
  const each = itemById(potion).price;
  const flasks = Math.floor(worth / each);
  const recruits = Math.min(maxGuards(s) - aliveGuards(s), Math.floor(worth / GUARD_PRICE), 3);
  const things = permanentRewards(s, wave).filter((r) => {
    const { price } = itemById(r.id);
    return price <= worth && price >= worth * 0.6;
  });
  const thing = pick(ctx, things);
  const options: Reward[] = [
    { ...goldReward('consumable', worth / 100), worth },
    { ...piecesReward(Math.round(worth / PIECE_WORTH)), worth },
    ...(flasks >= 1 ? [topUp(itemReward('consumable', potion, flasks), flasks * each, worth)] : []),
    ...(recruits >= 1 ? [topUp(guardReward(recruits), recruits * GUARD_PRICE, worth)] : []),
    ...(thing ? [topUp(thing, itemById(thing.id).price, worth)] : []),
  ];
  const fresh = options.filter((o) => !seen.includes(o.id));
  return pick(ctx, fresh.length > 0 ? fresh : options) ?? goldReward('consumable', worth / 100);
}

/** Pacte que le palier 5 peut imposer : il a un effet sur cette carte. */
function imposable(s: GameState, world: World, p: PactDef): boolean {
  return (
    !hasPact(s, p.id) && !['solde', 'desertion'].includes(p.id) && !pactUseless(s, world, p.id)
  );
}

/** Le pouvoir d'un pacte, à la place d'un gain. */
const powerGain = (p: PactDef): Reward => ({
  kind: 'permanent',
  id: 'pouvoir',
  qty: 1,
  label: p.power ?? '',
  description: '',
});

function powerFits(s: GameState, id: string): boolean {
  if (id === 'legion') return !hasPact(s, 'desertion');
  if (id === 'paille') return !!s.survival?.works;
  return true;
}

export function rollPacts(ctx: Ctx): PactOffer[] | null {
  const s = ctx.s;
  let left = PACTS.filter((p) => !pactUseless(s, ctx.world, p.id));
  // Un pacte de pouvoir deux fois sur trois, et un seul à la fois.
  const strong = pick(
    ctx,
    POWER_PACTS.filter((p) => !hasPact(s, p.id) && powerFits(s, p.id)),
  );
  const out: PactOffer[] =
    strong && ctx.dice.die(3) > 1 ? [{ pactId: strong.id, gain: powerGain(strong) }] : [];
  while (out.length < 3) {
    const p = pick(ctx, left);
    if (!p) break;
    left = left.filter((x) => x.id !== p.id);
    const kinds = out.map((o) => o.gain.id);

    out.push({ pactId: p.id, gain: pactGain(ctx, p.weight, s.survival?.wave ?? 0, kinds) });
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
        c.hp = Math.min(c.hp, repairedHp(s, c.structure, maxHpOf(ctx.world, c)));
  if (pact.id === 'chair') rebuildHero(ctx, 'keep');
  if (pact.id === 'desertion')
    for (const c of s.creatures.filter((x) => x.npcAlly && !x.dead).slice(maxGuards(s))) {
      s.creatures = s.creatures.filter((x) => x.id !== c.id);
      log(ctx, 'info', `${c.name} quitte la défense.`);
    }
  if (pact.id === 'legion') for (const c of s.creatures) if (c.npcAlly && !c.dead) outfit(s, c);
  if (pact.id === 'ermite') {
    const mage = heroOf(s);
    for (const c of aliveCompanions(s)) {
      // Leur sac reste : ce qu'on leur avait donné revient au magicien.
      c.dead = true;
      log(ctx, 'info', `${c.name} s’en va.`);
    }
    recoverBags(ctx);
    s.creatures = s.creatures.filter((c) => !(c.companion && c.dead));
    if (mage) s.selectedIds = [mage.id];
  }
  forgetVision(s);
  if (!pact.power) grantReward(ctx, o.gain, 'Gain du pacte');
}

/** Nombre d'exemplaires qu'on peut acheter d'un coup (un seul pour ce qui ne sert qu'une fois). */
export function maxQty(s: GameState, e: ShopEntry): number {
  if (e.kind === 'item' && itemById(e.id).rune)
    return Math.max(1, runeUsers(s, e.id).length - inBags(s, e.id));
  // Un lanceur en garde plusieurs sur lui.
  if (WEAPONS[e.id]?.thrown) return 5;
  return e.category === 'consumable' ? 20 : 1;
}

export function survivalBuy(ctx: Ctx, intent: Extract<Intent, { type: 'survivalBuy' }>): void {
  requirePrep(ctx);
  const e = SHOP.find((x) => x.id === intent.itemId);
  if (!e) fail('not_allowed', 'Article inconnu.');
  const qty = intent.qty ?? 1;
  if (!Number.isInteger(qty) || qty < 1 || qty > maxQty(ctx.s, e))
    fail('not_allowed', 'Quantité impossible.');
  const problem = shopProblem(ctx.s, e, qty);
  if (problem) fail('not_allowed', `${e.name} : ${problem}`);
  const price = priceOf(ctx.s, e) * qty;
  ctx.s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  // Dans le sac du héros choisi ; un objet permanent est lié au magicien.
  const buyer =
    e.kind === 'item' && !itemById(e.id).permanent
      ? equipped(ctx.s).find((c) => c.id === intent.forId)
      : undefined;
  if (e.kind === 'companion' && ctx.s.survival) delete ctx.s.survival.voucher;
  if (buyer) addItem(ctx, buyer, e.id, qty);
  else grant(ctx, e.kind, e.id, qty);
  log(
    ctx,
    'info',
    `Acheté : ${e.name}${qty > 1 ? ` ×${qty}` : ''} (${formatMoney(price)})${buyer ? `, dans le sac de ${buyer.name}` : ''}.`,
  );
}

/** Infirmerie : PV rendus pour 1 po (hypothèse du jeu). */
export const CARE_HP_PER_GOLD = 5;

/** En Challenger, 1 po ne rend qu'un PV à un héros, et trois à un garde (il en vaut dix). */
export const GUARD_CARE = 3;

export function careHpPerGold(s: GameState, c?: Creature): number {
  if (!isChallenger(s)) return CARE_HP_PER_GOLD;
  return c?.npcAlly ? GUARD_CARE : 1;
}

/** Défenseurs blessés : la vague leur rend la moitié des PV perdus, l'infirmerie rend le reste. */
export function woundedDefenders(s: GameState, world: World): Creature[] {
  return s.creatures.filter(
    (c) =>
      c.side === 'party' &&
      !c.structure &&
      !c.summon &&
      !c.dead &&
      !unhealable(s, c.id) &&
      c.hp < maxHpOf(world, c),
  );
}

/** Prix des soins complets (cuivre) ; le Marché noir les augmente comme le reste. */
export function carePrice(s: GameState, world: World, patients: readonly Creature[]): number {
  const gold = patients.reduce(
    (n, c) => n + Math.ceil((maxHpOf(world, c) - c.hp) / careHpPerGold(s, c)),
    0,
  );
  return gold * (hasPact(s, 'marche-noir') ? 150 : 100);
}

export function careFor(ctx: Ctx, intent: Extract<Intent, { type: 'careFor' }>): void {
  requirePrep(ctx);
  const s = ctx.s;
  const patients = woundedDefenders(s, ctx.world).filter(
    (c) => intent.patientId === null || c.id === intent.patientId,
  );
  if (hasTier(s, TIER.noCare)) fail('not_allowed', 'L’infirmerie est fermée à ce palier.');
  if (patients.length === 0) fail('not_allowed', 'Personne à soigner.');
  const price = carePrice(s, ctx.world, patients);
  if (s.money < price) fail('not_allowed', `Pas assez d’or : il faut ${formatMoney(price)}.`);
  s.money -= price;
  ctx.events.push({ type: 'moneyChanged', delta: -price });
  for (const c of patients) {
    const amount = maxHpOf(ctx.world, c) - c.hp;
    c.hp += amount;
    ctx.events.push({ type: 'healed', creatureId: c.id, amount });
  }
  log(
    ctx,
    'info',
    `Infirmerie : ${patients.map((c) => c.name).join(', ')} : PV au maximum (${formatMoney(price)}).`,
  );
}

/** Deux pièces de construction vendues rapportent 1 po (hypothèse du jeu). */
export const PIECE_PRICE = 50;

export function sellPieces(ctx: Ctx, intent: Extract<Intent, { type: 'sellPieces' }>): void {
  const run = requirePrep(ctx);
  const { qty } = intent;
  if (!run.works || !Number.isInteger(qty) || qty < 1 || qty > run.works.points)
    fail('not_allowed', 'Pas assez de pièces de construction.');
  run.works = { ...run.works, points: run.works.points - qty };
  ctx.s.money += qty * PIECE_PRICE;
  ctx.events.push({ type: 'moneyChanged', delta: qty * PIECE_PRICE });
  log(ctx, 'info', `${qty} pièces de construction vendues (${formatMoney(qty * PIECE_PRICE)}).`);
}

/** Copie propre d'une fiche envoyée par le client (seulement les champs connus). */
function cleanSpec(x: HeroSpec): HeroSpec {
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((i): i is string => typeof i === 'string') : [];
  const kit = kitById(x?.kit);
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
    ...(kit ? { kit: kit.id } : {}),
    ...(kit && (x.variant === 'a' || x.variant === 'b') ? { variant: x.variant } : {}),
  };
}

/** Lanceur spontané : rien à préparer. Héros sans choix de sorts : ceux de sa fiche. */
function ownPrepared(t: ReturnType<typeof buildHeroTemplate>, prepared: unknown): unknown {
  const sc = t.spellcasting;
  if (sc?.spontaneous) return [];
  return Array.isArray(prepared) && prepared.length > 0 ? prepared : (sc?.defaultPrepared ?? []);
}

function checkPrepared(t: ReturnType<typeof buildHeroTemplate>, prepared: unknown): string[] {
  const sc = t.spellcasting;
  if (!sc || sc.spontaneous) return [];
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
 * Le profil du magicien est recalculé (niveau, dons, runes). `new` : PV et sorts au maximum
 * (création) ; `level` : sorts préparés à neuf, les PV gagnés s'ajoutent (les blessures restent) ;
 * `keep` : rien ne revient.
 */
function rebuildHero(ctx: Ctx, mode: 'new' | 'level' | 'keep', prepared?: string[]): void {
  const s = ctx.s;
  const run = s.survival;
  const hero = heroOf(s);
  if (!run?.hero || !hero) return;
  const before = mode === 'new' ? 0 : maxHpOf(ctx.world, hero);
  remakeHero(ctx);
  const t = ctx.world.templates[HERO_TEMPLATE_ID];
  if (!t) return;
  hero.templateId = t.id;
  hero.name = run.hero.name;
  hero.color = run.hero.color;
  hero.speedFeet = t.speedFeet;
  const max = maxHpOf(ctx.world, hero);
  hero.hp = mode === 'new' ? max : Math.min(max, hero.hp + Math.max(0, max - before));
  if (mode !== 'keep' && t.spellcasting)
    hero.spellcasting = {
      slots: prepareSlots(t, prepared ?? t.spellcasting.defaultPrepared),
      focusPoints: t.spellcasting.focus?.points ?? 0,
      bondUsed: false,
    };
}

export function configureHero(ctx: Ctx, intent: Extract<Intent, { type: 'configureHero' }>): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run || run.phase !== 'setup') fail('not_allowed', 'Votre héros est déjà créé.');
  const hero = heroOf(s);
  if (!hero) fail('not_allowed', 'Héros introuvable.');
  const asked = cleanSpec(intent.spec);
  // Un héros prétiré est toujours le sien, quoi que le client envoie.
  const spec = asked.kit ? kitSpec(asked.kit, asked.variant) : asked;
  const problem = heroSpecProblem(spec, 3);
  if (problem) fail('not_allowed', problem);
  const t = buildHeroTemplate(spec, 3);
  const prepared = checkPrepared(t, spec.kit ? ownPrepared(t, intent.prepared) : intent.prepared);
  // Défi du jour : la carte, les réglages et le pacte viennent de la date.
  const daily = run.daily ? dailyChallenge(run.daily) : null;
  if (daily) {
    moveToMap(ctx, daily.mapId, daily.settings);
    run.pacts = [daily.pactId];
    if (daily.pactId === 'brume') run.settings = { ...daily.settings, fog: true };
    for (const c of s.creatures)
      if (c.structure) c.hp = Math.min(c.hp, repairedHp(s, c.structure, maxHpOf(ctx.world, c)));
  } else if (s.road) moveToMap(ctx, ROAD_MAP, ROAD_SETTINGS);
  else if (intent.mapId || intent.settings)
    moveToMap(ctx, intent.mapId ?? 'fortin', intent.settings);
  const cursed = hasTier(s, TIER.pact)
    ? pick(
        ctx,
        PACTS.filter((p) => imposable(s, ctx.world, p)),
      )
    : null;
  if (cursed) {
    run.pacts = [cursed.id];
    if (cursed.id === 'brume')
      run.settings = { light: 'night', ruined: false, ...run.settings, fog: true };
    for (const c of s.creatures)
      if (c.structure) c.hp = Math.min(c.hp, repairedHp(s, c.structure, maxHpOf(ctx.world, c)));
    log(ctx, 'info', `Pacte imposé, « ${cursed.name} » : ${cursed.curse}`);
  }
  if (isChallenger(s)) {
    s.customTemplates = { ...(s.customTemplates ?? {}), ...challengerTemplates(ctx.world) };
    // Le cœur du mode, un peu plus solide : la moitié des ennemis en veut maintenant aux héros.
    ctx.world = worldFor(ctx.world, s);
    const core = s.creatures.find((c) => c.id === run.heartId);
    if (core) core.hp = repairedHp(s, 'heart', maxHpOf(ctx.world, core));
  }
  if (hasPact(s, 'desertion')) {
    const extra = s.creatures.filter((c) => c.npcAlly).slice(maxGuards(s));
    s.creatures = s.creatures.filter((c) => !extra.includes(c));
  }
  const fresh = newCreature(t, hero.id, spec.name, hero.mapId, hero.pos);
  Object.assign(hero, fresh, { facing: hero.facing });
  run.hero = spec;
  run.level = 3;
  run.pendingLevel = null;
  run.offer = null;
  run.stock = { caltrops: 0 };
  run.phase = 'prep';
  if (s.road) {
    // Rogue Riders : ni étal, ni serment, ni prédiction ; on compose l'équipage.
    rebuildHero(ctx, 'new', prepared);
    if (hasVariant(s, 'decompte', 'a')) hero.noFate = true;
    fillHand(ctx);
    plantEmber(ctx);
    boardHero(ctx);
    return;
  }
  planSides(ctx);
  rebuildHero(ctx, 'new', prepared);
  if (spec.kit === 'ost') {
    // Rôle d'appel : un garde de plus ; « Le commandant » : deux serments à la place.
    if (spec.variant === 'a') run.oathDue = 2;
    else if (aliveGuards(s) < maxGuards(s)) recruitGuard(ctx);
    offerOath(ctx);
  }
  takeHeart(ctx);
  if (hasVariant(s, 'decompte', 'a')) hero.noFate = true;
  fillHand(ctx);
  offerOmen(ctx);
  withRunDice(ctx, 'étal 0', () => openMarket(ctx));
  const anc = ANCESTRIES[spec.ancestry];
  const kit = kitOf(s);
  const who = kit
    ? kit.title
    : `${anc.name.toLowerCase()} magicien de niveau 3 (${SCHOOLS[spec.school].name})`;
  log(
    ctx,
    'turn',
    `${spec.name}, ${who}, prend la défense ${survivalMapOf(s).of}.${isChallenger(s) ? ` Challenger, palier ${challengerTier(s)} sur ${CHALLENGER_TIERS.length}.` : ''}`,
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
  // Dons et sorts des cartes de vague : ils ne comptent pas dans ceux du niveau.
  if (base.extraFeats)
    spec.extraFeats = base.extraFeats.filter((f) => f !== c.classFeat && f !== c.generalFeat);
  if (base.extraSpells) spec.extraSpells = base.extraSpells;
  if (base.traits) spec.traits = base.traits;
  if (base.oaths) spec.oaths = base.oaths;
  if (base.laws) spec.laws = base.laws;
  if (base.lies) spec.lies = base.lies;
  if (base.soul !== undefined) spec.soul = base.soul;
  if (base.forgotten?.length && keepsForgotten(ctx.s)) spec.forgotten = base.forgotten;
  const own = run.levelTraits ?? [];
  if (own.length > 0 && !own.includes(c.trait ?? ''))
    fail('not_allowed', 'Choisissez une carte parmi les trois.');
  const paths = [...(base.paths ?? [])];
  for (const [kind, id] of [
    ['skill', c.skillFeat],
    ['path', c.pathFeat],
  ] as const) {
    const options = pathChoices({ ...base, paths: base.paths ?? [] }, level, kind);
    if (options.length === 0) continue;
    if (!options.some((f) => f.id === id))
      fail(
        'not_allowed',
        kind === 'skill' ? 'Choisissez un don de compétence.' : 'Choisissez un don d’archétype.',
      );
    if (id) paths.push(id);
  }
  if (paths.length > 0) spec.paths = paths;
  const t = buildHeroTemplate(spec, level);
  const prepared = checkPrepared(t, spec.kit ? ownPrepared(t, c.prepared) : c.prepared);
  run.hero = spec;
  run.level = level;
  run.pendingLevel = null;
  delete run.levelTraits;
  rebuildHero(ctx, 'level', prepared);
  if (own.length > 0 && c.trait) gainTrait(ctx, c.trait);
  // Mode sans fin : le cœur grandit avec lui.
  const heart = ctx.s.creatures.find((x) => x.id === run.heartId);
  if (heart && level > 5) {
    heart.bonusHp = (heart.bonusHp ?? 0) + HEART_PER_LEVEL;
    heart.hp += HEART_PER_LEVEL;
  }
  // Lot 11 : les renforts montent avec le magicien.
  levelCompanions(ctx, level);
  const hero = heroOf(ctx.s);
  const news = level % 2 === 1 && heroCasts(ctx.s) ? ` Sorts de rang ${(level + 1) / 2} !` : '';
  log(ctx, 'turn', `${hero?.name ?? 'Votre héros'} passe au niveau ${level}.${news}`);
}
