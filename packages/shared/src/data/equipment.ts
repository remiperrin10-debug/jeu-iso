/**
 * Lot 5 : tous les objets que l'on peut porter, ramasser, acheter ou vendre.
 * Prix du Player Core et du GM Core (Remaster), en pièces de cuivre (1 po = 10 pa = 100 pc).
 * Potions de soins : https://2e.aonprd.com/Equipment.aspx?ID=2943 (mineure 4 po, 1d8 ; inférieure
 * 12 po, 2d8+5 ; activation 1 action, manipulation, tenue en main).
 */
import { ARMORS, SHIELDS, WEAPONS, WEAPON_GROUP_LABELS, weaponTraitsText } from './items.ts';
import { RUNES, gamePrice } from './runes.ts';
import { WORN, WORN_CATEGORY_LABELS } from './worn.ts';

export type ItemKind = 'weapon' | 'shield' | 'armor' | 'consumable' | 'quest' | 'valuable';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  /** Prix d'achat en pièces de cuivre ; un marchand rachète à moitié prix. 0 : invendable. */
  price: number;
  description: string;
  /** Porté sur soi (armure, bouclier sanglé) : ne se donne ni ne se vend au lot 5. */
  fixed?: boolean;
  /** Potions : PV rendus (nombre de dés, taille, bonus). */
  heal?: { dice: number; die: 4 | 6 | 8 | 10; bonus: number };
  /** Lot 7, étape 3 : parchemin (consommé) : sort et rang. */
  scroll?: { spellId: string; rank: number };
  /** Lot 7, étape 3 : baguette (une fois par jour) : sort et rang. */
  wand?: { spellId: string; rank: number };
  /** Lot 7, étape 3 : objet permanent du mode survie (rune d'armure +1…). */
  permanent?: 'armor-potency' | 'weapon-potency';
  /** Lot 8 : tenu en main, l'objet éclaire : rayon de lumière vive en pieds (faible au double). */
  light?: number;
  /** Lot 10, étape 3 : rune à graver (identifiant dans data/runes.ts). */
  rune?: string;
  /** Lot 10, étape 4 : objet porté (identifiant dans data/worn.ts) : agit depuis le sac. */
  worn?: string;
  /**
   * Lot 10, étape 3 : effet d'une potion ou d'un élixir bu (en combat : l'effet dure jusqu'à la
   * fin du combat au plus). invisibility : sort Invisibilité de rang 2 ; darkvision : vision dans
   * le noir ; poisonBonus : bonus d'objet aux sauvegardes contre les poisons.
   */
  drink?: { effect: 'invisibility' | 'darkvision' | 'poisonBonus'; value: number; rounds: number };
}

const fromWeapons: ItemDef[] = Object.values(WEAPONS)
  .filter((w) => !w.shelf && (w.category !== 'unarmed' || w.id === 'bandelettes'))
  .map((w) => ({
    id: w.id,
    name: w.name,
    kind: 'weapon',
    price:
      {
        longsword: 100,
        shortsword: 90,
        rapier: 200,
        greataxe: 200,
        greatsword: 200,
        shortbow: 300,
        mace: 100,
        staff: 0,
        dogslicer: 10,
        dagger: 20,
        // Lot 9, étape 3 : armes du Player Core (prix en pièces de cuivre).
        club: 0,
        spear: 10,
        battleAxe: 100,
        scimitar: 100,
        flail: 80,
        warhammer: 100,
        pick: 70,
        longbow: 600,
        compositeShortbow: 1400,
        compositeLongbow: 2000,
        arbalete: 300,
        fronde: 0,
        arbaletePoing: 300,
        javelin: 10,
        hatchet: 40,
      }[w.id] ?? 0,
    description: `Arme ${w.category === 'unarmed' ? 'naturelle' : w.category === 'simple' ? 'simple' : 'de guerre'}, ${w.kind === 'melee' ? 'de corps à corps' : 'à distance'}, 1d${w.die}${w.hands === 2 ? ', à deux mains' : w.hands === '1+' ? ', deux mains pour tirer' : ''}${weaponTraitsText(w).length ? ` ; ${weaponTraitsText(w).join(', ')}` : ''}${w.group ? ` ; groupe ${WEAPON_GROUP_LABELS[w.group]}` : ''}.`,
  }));

const fromArmors: ItemDef[] = Object.values(ARMORS).map((a) => ({
  id: a.id,
  name: a.name,
  kind: 'armor',
  price: { clothing: 10, leather: 200, hide: 200, chainMail: 600, fullPlate: 3000 }[a.id] ?? 0,
  description: `Armure ${{ unarmored: 'sans protection', light: 'légère', medium: 'intermédiaire', heavy: 'lourde' }[a.category]}, +${a.acBonus} CA.`,
  fixed: true,
}));

const fromShields: ItemDef[] = Object.values(SHIELDS).map((sh) => ({
  id: sh.id,
  name: sh.name,
  kind: 'shield',
  price: 200,
  description: `+${sh.acBonus} CA levé, solidité ${sh.hardness}, ${sh.hp} PV.`,
  fixed: true,
}));

const OTHERS: ItemDef[] = [
  // Lot 8 : lumière (Player Core p. 288 et 292).
  {
    id: 'lanterne',
    name: 'Lanterne à capote',
    kind: 'valuable',
    price: 70,
    description:
      'Tenue en main : lumière vive dans un rayon de 30 ft (9 m), lumière faible 30 ft au-delà (Player Core p. 288).',
    light: 30,
  },
  {
    id: 'torche',
    name: 'Torche',
    kind: 'consumable',
    price: 1,
    description:
      'Tenue en main : lumière vive dans un rayon de 20 ft (6 m), lumière faible 20 ft au-delà (Player Core p. 292).',
    light: 20,
  },
  {
    id: 'potion-soins-mineure',
    name: 'Potion de soins mineure',
    kind: 'consumable',
    price: 400,
    description: 'Rend 1d8 PV. En combat : 2 actions (la sortir, la boire ou la faire boire).',
    heal: { dice: 1, die: 8, bonus: 0 },
  },
  {
    id: 'potion-soins-inferieure',
    name: 'Potion de soins inférieure',
    kind: 'consumable',
    price: 1200,
    description: 'Rend 2d8+5 PV. En combat : 2 actions (la sortir, la boire ou la faire boire).',
    heal: { dice: 2, die: 8, bonus: 5 },
  },
  // --- Lot 7, étape 3 : mode survie. Prix du GM Core (Remaster) : parchemin de rang 1 : 4 po,
  // rang 2 : 12 po, rang 3 : 30 po ; baguette de rang 1 : 60 po, rang 2 : 160 po ; rune de
  // puissance d'armure +1 : 160 po ; rune de puissance d'arme +1 : 35 po ; chausse-trappes : 3 pa.
  ...scroll('parchemin-terreur', 'Parchemin de Terreur', 'fear', 1),
  ...scroll('parchemin-graisse', 'Parchemin de Graisse', 'grease', 1),
  ...scroll('parchemin-sommeil', 'Parchemin de Sommeil', 'sleep', 1),
  ...scroll('parchemin-armure-mystique', 'Parchemin d’Armure mystique', 'mysticArmor', 1),
  ...scroll('parchemin-vrilles', 'Parchemin de Vrilles sinistres', 'grimTendrils', 1),
  ...scroll('parchemin-piqure', 'Parchemin de Piqûre d’araignée', 'spiderSting', 1),
  ...scroll(
    'parchemin-elementaire',
    'Parchemin de Convocation d’élémentaire',
    'summonElemental',
    2,
  ),
  ...scroll('parchemin-animal-2', 'Parchemin de Convocation d’animal (rang 2)', 'summonAnimal', 2),
  ...scroll('parchemin-boule-de-feu', 'Parchemin de Boule de feu', 'fireball', 3),
  ...scroll('parchemin-lenteur', 'Parchemin de Lenteur', 'slow', 3),
  ...wand('baguette-projectile', 'Baguette de Projectile magique', 'forceBarrage', 1),
  ...wand('baguette-souffle', 'Baguette de Souffle de feu', 'breatheFire', 1),
  ...wand('baguette-elementaire', 'Baguette de Convocation d’élémentaire', 'summonElemental', 2),
  // --- Lot 10, étape 1 : nouveaux sorts arcaniques (mêmes prix du GM Core).
  ...scroll('parchemin-injonction', 'Parchemin d’Injonction', 'command', 1),
  ...scroll('parchemin-affaiblissement', 'Parchemin d’Affaiblissement', 'enfeeble', 1),
  ...scroll('parchemin-couleurs', 'Parchemin de Couleurs étourdissantes', 'dizzyingColors', 1),
  ...scroll('parchemin-tonnerre', 'Parchemin de Coup de tonnerre', 'thunderstrike', 1),
  ...scroll('parchemin-frappe-assuree', 'Parchemin de Frappe assurée', 'sureStrike', 1),
  ...scroll('parchemin-arme-runique', 'Parchemin d’Arme runique', 'runicWeapon', 1),
  ...scroll('parchemin-flou', 'Parchemin de Flou', 'blur', 2),
  ...scroll('parchemin-explosion-sonore', 'Parchemin d’Explosion sonore', 'noiseBlast', 2),
  ...scroll('parchemin-resistance', 'Parchemin de Résistance aux énergies', 'resistEnergy', 2),
  ...scroll('parchemin-rapidite', 'Parchemin de Rapidité', 'haste', 3),
  ...scroll('parchemin-eclair', 'Parchemin d’Éclair', 'lightningBolt', 3),
  ...scroll('parchemin-cecite', 'Parchemin de Cécité', 'blindness', 3),
  // --- 24/12/2026 : rangs 2 à 5.
  ...scroll('parchemin-brume', 'Parchemin de Brume', 'mist', 2),
  ...scroll('parchemin-poigne-acide', 'Parchemin de Poigne acide', 'acidGrip', 2),
  ...scroll('parchemin-toile', 'Parchemin de Toile', 'web', 2),
  ...scroll('parchemin-paralysie', 'Parchemin de Paralysie', 'paralyze', 3),
  ...scroll('parchemin-mur-epines', 'Parchemin de Mur d’épines', 'wallOfThorns', 3),
  ...scroll('parchemin-mur-feu', 'Parchemin de Mur de feu', 'wallOfFire', 4),
  ...scroll('parchemin-vol', 'Parchemin de Vol', 'fly', 4),
  ...scroll('parchemin-mur-pierre', 'Parchemin de Mur de pierre', 'wallOfStone', 5),
  ...scroll('parchemin-blizzard', 'Parchemin de Blizzard hurlant', 'howlingBlizzard', 5),
  // 28/12/2026 (Rémi) : consommables puissants, au-dessus de ce que l'équipe sait lancer.
  ...[3, 4, 5].flatMap((rank) => [
    ...(rank > 3
      ? scroll(
          `parchemin-boule-de-feu-${rank}`,
          `Parchemin de Boule de feu (rang ${rank})`,
          'fireball',
          rank,
        )
      : []),
    ...scroll(
      `parchemin-animal-${rank}`,
      `Parchemin de Convocation d’animal (rang ${rank})`,
      'summonAnimal',
      rank,
    ),
    ...scroll(
      `parchemin-mort-vivant-${rank}`,
      `Parchemin de Convocation de mort-vivant (rang ${rank})`,
      'summonUndead',
      rank,
    ),
    ...scroll(
      `parchemin-elementaire-${rank}`,
      `Parchemin de Convocation d’élémentaire (rang ${rank})`,
      'summonElemental',
      rank,
    ),
  ]),
  // 26/12/2026 : pièces de maître (deuxième moitié de la survie).
  ...wand('baguette-boule-de-feu', 'Baguette de Boule de feu', 'fireball', 3),
  ...wand('baguette-animal', 'Baguette de Convocation d’animal (rang 4)', 'summonAnimal', 4),
  ...wand(
    'baguette-mort-vivant',
    'Baguette de Convocation de mort-vivant (rang 3)',
    'summonUndead',
    3,
  ),
  ...wand('baguette-eclair', 'Baguette d’Éclair', 'lightningBolt', 3),
  ...wand('baguette-mur-feu', 'Baguette de Mur de feu', 'wallOfFire', 4),
  ...wand('baguette-blizzard', 'Baguette de Blizzard hurlant', 'howlingBlizzard', 5),
  ...wand('baguette-tonnerre', 'Baguette de Coup de tonnerre', 'thunderstrike', 1),
  // --- Lot 10, étape 2 : vision et contre-magie.
  ...scroll('parchemin-invisibilite', 'Parchemin d’Invisibilité', 'invisibility', 2),
  ...scroll('parchemin-voir-invisible', 'Parchemin de Voir l’invisible', 'seeTheUnseen', 2),
  ...scroll('parchemin-vision-noir', 'Parchemin de Vision dans le noir', 'darkvision', 2),
  ...scroll('parchemin-tenebres', 'Parchemin de Ténèbres', 'darkness', 2),
  ...scroll('parchemin-dissipation', 'Parchemin de Dissipation de la magie', 'dispelMagic', 2),
  // --- Lot 10, étape 3 : potions et élixirs (GM Core, Player Core 2 ; prix du jeu : officiel
  // jusqu'au niveau 4, le quart au-delà).
  {
    id: 'potion-soins-moderee',
    name: 'Potion de soins modérée',
    kind: 'consumable',
    price: gamePrice(6, 50),
    description:
      'Rend 3d8+10 PV (niveau 6, GM Core). En combat : 2 actions (la sortir, la boire ou la faire boire).',
    heal: { dice: 3, die: 8, bonus: 10 },
  },
  {
    id: 'potion-soins-superieure',
    name: 'Potion de soins supérieure',
    kind: 'consumable',
    price: gamePrice(12, 400),
    description:
      'Rend 6d8+20 PV (niveau 12, GM Core p. 259). En combat : 2 actions (la sortir, la boire ou la faire boire).',
    heal: { dice: 6, die: 8, bonus: 20 },
  },
  {
    id: 'potion-invisibilite',
    name: 'Potion d’invisibilité',
    kind: 'consumable',
    price: gamePrice(4, 20),
    description:
      'Effet du sort Invisibilité de rang 2 : non détecté jusqu’à sa première action hostile (niveau 4, GM Core p. 259). En combat seulement, 2 actions.',
    drink: { effect: 'invisibility', value: 2, rounds: 100 },
  },
  {
    id: 'elixir-vie-mineur',
    name: 'Élixir de vie mineur',
    kind: 'consumable',
    price: gamePrice(1, 3),
    description:
      'Rend 1d6 PV et donne +1 d’objet aux sauvegardes contre les poisons pendant 10 minutes (niveau 1, Player Core 2 p. 288). 2 actions en combat.',
    heal: { dice: 1, die: 6, bonus: 0 },
    drink: { effect: 'poisonBonus', value: 1, rounds: 100 },
  },
  {
    id: 'elixir-vie-inferieur',
    name: 'Élixir de vie inférieur',
    kind: 'consumable',
    price: gamePrice(5, 30),
    description:
      'Rend 3d6+6 PV et donne +1 d’objet aux sauvegardes contre les poisons pendant 10 minutes (niveau 5, Player Core 2 p. 288). 2 actions en combat.',
    heal: { dice: 3, die: 6, bonus: 6 },
    drink: { effect: 'poisonBonus', value: 1, rounds: 100 },
  },
  {
    id: 'elixir-vision-noir',
    name: 'Élixir de vision dans le noir inférieur',
    kind: 'consumable',
    price: gamePrice(2, 6),
    description:
      'Vision dans le noir pendant 10 minutes (niveau 2, GM Core p. 246). En combat seulement, 2 actions.',
    drink: { effect: 'darkvision', value: 1, rounds: 100 },
  },
  {
    id: 'antidote-inferieur',
    name: 'Antidote inférieur',
    kind: 'consumable',
    price: gamePrice(1, 3),
    description:
      '+2 d’objet aux jets de Vigueur contre les poisons (6 heures ; ici : jusqu’à la fin du combat). En combat seulement, 2 actions.',
    drink: { effect: 'poisonBonus', value: 2, rounds: 3600 },
  },
  {
    id: 'habits-explorateur-1',
    name: 'Habits d’explorateur +1',
    kind: 'valuable',
    price: 16000,
    description:
      'Rune de puissance d’armure +1 (GM Core) : +1 d’objet à la CA. Ne se cumule pas avec Armure mystique.',
    permanent: 'armor-potency',
    fixed: true,
  },
  {
    id: 'rune-arme-1',
    name: 'Rune de puissance d’arme +1',
    kind: 'valuable',
    price: 3500,
    description: 'Gravée sur votre arme : +1 d’objet aux jets d’attaque avec elle (GM Core).',
    permanent: 'weapon-potency',
    fixed: true,
  },
  {
    id: 'amulette-mira',
    name: 'Amulette de Mira',
    kind: 'quest',
    price: 0,
    description: 'Un médaillon d’argent gravé d’une hirondelle. Il appartenait à la mère de Mira.',
  },
  {
    id: 'marchandises-brunehilde',
    name: 'Caisse de marchandises',
    kind: 'quest',
    price: 0,
    description: 'Une caisse marquée d’un B au fer rouge, volée à Brunehilde la marchande.',
  },
  {
    id: 'bague-cuivre',
    name: 'Bague en cuivre',
    kind: 'valuable',
    price: 150,
    description: 'Une bague sans valeur particulière, sinon celle du métal.',
  },
];

/** Lot 7, étape 3 : parchemin (un sort, consommé à l'usage). */
function scroll(id: string, name: string, spellId: string, rank: number): ItemDef[] {
  // Rangs 4 et 5 : 70 et 150 po au GM Core, ramenés à l'échelle du jeu.
  const price = { 1: 400, 2: 1200, 3: 3000, 4: 5000, 5: 8000 }[rank] ?? 0;
  return [
    {
      id,
      name,
      kind: 'consumable',
      price,
      description: `Lance le sort au rang ${rank} (actions du sort), puis le parchemin tombe en poussière.`,
      scroll: { spellId, rank },
    },
  ];
}

/** Lot 7, étape 3 : baguette (le sort une fois par jour ; ici : une fois par vague). */
function wand(id: string, name: string, spellId: string, rank: number): ItemDef[] {
  // GM Core p. 282 : rangs 3 à 5 (niveaux 7, 9, 11), 360, 700 et 1 400 po.
  const price =
    { 1: 6000, 2: 16000, 3: gamePrice(7, 360), 4: gamePrice(9, 700), 5: gamePrice(11, 1400) }[
      rank
    ] ?? 0;
  return [
    {
      id,
      name,
      kind: 'valuable',
      price,
      description: `Lance le sort au rang ${rank}, une fois par vague, sans dépenser d’emplacement.`,
      wand: { spellId, rank },
      fixed: true,
    },
  ];
}

/** Lot 10, étape 3 : les runes, objets à graver (prix du jeu). */
const fromRunes: ItemDef[] = Object.values(RUNES).map((r) => ({
  id: r.id,
  name: r.name,
  kind: 'valuable',
  price: gamePrice(r.level, r.priceGp),
  description: `${r.summary} À graver hors combat (sac : « Graver »). Niveau ${r.level}, ${r.source}.`,
  rune: r.id,
}));

/** Lot 10, étape 4 : objets portés (prix du jeu). */
const fromWorn: ItemDef[] = Object.values(WORN).map((w) => ({
  id: w.id,
  name: w.name,
  kind: 'valuable',
  price: gamePrice(w.level, w.priceGp),
  description: `${WORN_CATEGORY_LABELS[w.category]} — ${w.summary} Porté (agit depuis le sac). Niveau ${w.level}, ${w.source}.`,
  worn: w.id,
}));

export const ITEMS: Readonly<Record<string, ItemDef>> = Object.fromEntries(
  [...fromWeapons, ...fromArmors, ...fromShields, ...OTHERS, ...fromRunes, ...fromWorn].map((i) => [
    i.id,
    i,
  ]),
);

export function itemById(id: string): ItemDef {
  const i = ITEMS[id];
  if (!i) throw new Error(`Objet inconnu : ${id}`);
  return i;
}

/** Prix de rachat par un marchand : la moitié du prix (règle du Player Core). */
export function sellPrice(item: ItemDef): number {
  return Math.floor(item.price / 2);
}

/** « 12 po 5 pa », « 8 pc », « 0 pc ». */
export function formatMoney(copper: number): string {
  const c = Math.max(0, Math.floor(copper));
  const po = Math.floor(c / 100);
  const pa = Math.floor((c % 100) / 10);
  const pc = c % 10;
  const parts = [po ? `${po} po` : '', pa ? `${pa} pa` : '', pc ? `${pc} pc` : ''].filter(Boolean);
  return parts.length ? parts.join(' ') : '0 po';
}
