/**
 * Lot 5 : tous les objets que l'on peut porter, ramasser, acheter ou vendre.
 * Prix du Player Core et du GM Core (Remaster), en pièces de cuivre (1 po = 10 pa = 100 pc).
 * Potions de soins : https://2e.aonprd.com/Equipment.aspx?ID=2943 (mineure 4 po, 1d8 ; inférieure
 * 12 po, 2d8+5 ; activation 1 action, manipulation, tenue en main).
 */
import { ARMORS, SHIELDS, WEAPONS } from './items.ts';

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
}

const fromWeapons: ItemDef[] = Object.values(WEAPONS)
  .filter((w) => w.category !== 'unarmed')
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
        shortbow: 300,
        mace: 100,
        staff: 0,
        dogslicer: 10,
        dagger: 20,
      }[w.id] ?? 0,
    description: `Arme ${w.category === 'simple' ? 'simple' : 'de guerre'}, ${w.kind === 'melee' ? 'de corps à corps' : 'à distance'}, 1d${w.die}${w.hands === 2 ? ', à deux mains' : w.hands === '1+' ? ', deux mains pour tirer' : ''}.`,
  }));

const fromArmors: ItemDef[] = Object.values(ARMORS).map((a) => ({
  id: a.id,
  name: a.name,
  kind: 'armor',
  price: { clothing: 10, leather: 200, hide: 200, chainMail: 600 }[a.id] ?? 0,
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

export const ITEMS: Readonly<Record<string, ItemDef>> = Object.fromEntries(
  [...fromWeapons, ...fromArmors, ...fromShields, ...OTHERS].map((i) => [i.id, i]),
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
  return parts.length ? parts.join(' ') : '0 pc';
}
