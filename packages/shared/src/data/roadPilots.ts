/**
 * Rogue Riders : les pilotes de Grand-Mère (demande de Rémi, 27/12/2026).
 *
 * Le Cocher vient avec le convoi ; les autres se recrutent. Un aguerri fait tout mieux ; un
 * spécialiste change un ou deux ordres et paie son talent ailleurs. Inventions du jeu ; chiffres des
 * tables de création de créatures (GM Core p. 112-126).
 */
import type { RoadOrder } from '../road/types.ts';
import type { CreatureTemplate } from './templates.ts';

export interface Pilot {
  id: string;
  name: string;
  /** Dans une phrase : « le Cocher », « Rixe ». */
  called: string;
  /** Prix, en po. */
  cost: number;
  role: string;
  /** Ce qu'il sait faire, et ce que cela coûte. */
  strong: string;
  weak?: string;
  /** Écart au DD de chaque ordre (négatif : plus facile). */
  dc?: Partial<Record<RoadOrder, number>>;
  /** Ordres qui lui demandent moins de braise. */
  freeFuel?: boolean;
  /** Dés de l'embardée (4 pour les autres). */
  swerveDice?: number;
  /** DD des sauts quand il louvoie (18 pour les autres). */
  weaveDc?: number;
  /** Tenir droit : attaque et CA des nôtres sur le convoi. */
  steady?: { attack: number; ac: number };
  /** Grand-Mère ne s'emballe pas sur un échec critique. */
  calm?: boolean;
  /** Le même ordre deux rounds de suite ne lui coûte rien. */
  fickle?: boolean;
}

export const PILOT_ID = 'cocher';

export const PILOTS: readonly Pilot[] = [
  {
    id: PILOT_ID,
    name: 'Cocher',
    called: 'le Cocher',
    cost: 0,
    role: 'Vient avec le convoi',
    strong: 'Sait donner tous les ordres.',
  },
  {
    id: 'cocher-aguerri',
    name: 'Cocher aguerri',
    called: 'le Cocher aguerri',
    cost: 30,
    role: 'Trente ans de route',
    strong: 'Tous les ordres réussissent plus souvent, et Grand-Mère gagne 15 PV.',
  },
  {
    id: 'cocher-rixe',
    name: 'Rixe',
    called: 'Rixe',
    cost: 15,
    role: 'Casse-cou',
    strong: 'Embardée : plus facile, et 6d8 au lieu de 4d8.',
    weak: 'Tenir droit ne donne pas de bonus aux attaques.',
    dc: { swerve: -4 },
    swerveDice: 6,
    steady: { attack: 0, ac: 0 },
  },
  {
    id: 'cocher-sillon',
    name: 'Vieux Sillon',
    called: 'le Vieux Sillon',
    cost: 15,
    role: 'Prudent',
    strong: 'Tenir droit donne aussi +1 à la CA. Grand-Mère ne s’emballe jamais sur un ordre raté.',
    weak: 'Galop et embardée plus difficiles.',
    dc: { gallop: 4, swerve: 4 },
    steady: { attack: 1, ac: 1 },
    calm: true,
  },
  {
    id: 'cocher-murmure',
    name: 'Murmure',
    called: 'Murmure',
    cost: 15,
    role: 'Parle aux bêtes',
    strong: 'Freiner et galoper plus facilement, et le galop ne coûte pas de braise.',
    weak: 'Fragile : Grand-Mère perd 15 PV.',
    dc: { brake: -4, gallop: -4 },
    freeFuel: true,
  },
  {
    id: 'cocher-anguille',
    name: 'Anguille',
    called: 'Anguille',
    cost: 15,
    role: 'Contrebandière',
    strong:
      'Louvoyer plus facilement, et les sauts passent au DD 22. Peut répéter un ordre sans malus.',
    weak: 'Freiner plus difficile, et Grand-Mère perd 5 PV.',
    dc: { weave: -4, brake: 4 },
    weaveDc: 22,
    fickle: true,
  },
];

const COCHER: Pilot = PILOTS[0] as Pilot;
export const isPilot = (templateId: string): boolean => PILOTS.some((p) => p.id === templateId);
/** Le talent de qui tient les rênes ; un garde ou un héros conduit comme le Cocher, sans talent. */
export const pilotOfTemplate = (templateId: string | undefined): Pilot =>
  PILOTS.find((p) => p.id === templateId) ?? COCHER;

const base: CreatureTemplate = {
  // Il tient les rênes : le joueur choisit ce qu'il tente, l'ordinateur joue ce qui lui reste.
  id: PILOT_ID,
  name: 'Cocher',
  level: 2,
  side: 'party',
  summary: 'Cocher de Grand-Mère, créature 2 (humain), allié',
  attributes: { str: 3, dex: 2, con: 3, int: 0, wis: 4, cha: 1 },
  hpMax: 32,
  ac: 17,
  speedFeet: 25,
  perception: 9,
  fortitude: 10,
  reflex: 8,
  will: 9,
  intimidation: 6,
  skills: { nature: 8, acrobatics: 7 },
  athletics: 8,
  attacks: [{ weaponId: 'club', bonus: 8, damageBonus: 3 }],
  abilities: {},
  traits: ['humanoid', 'human'],
  npcAlly: true,
  survivalOnly: true,
};

const summary = (p: Pilot, level: number): string =>
  `${p.name}, pilote, créature ${level} (humain), allié. ${p.strong}${p.weak ? ` ${p.weak}` : ''}`;

/** Ce qui s'écarte du Cocher. */
const STATS: Readonly<Record<string, Partial<CreatureTemplate>>> = {
  'cocher-aguerri': {
    level: 3,
    hpMax: 45,
    ac: 18,
    perception: 11,
    fortitude: 12,
    reflex: 9,
    will: 11,
    skills: { nature: 11, acrobatics: 8 },
    athletics: 9,
    attacks: [{ weaponId: 'club', bonus: 10, damageBonus: 5 }],
  },
  'cocher-rixe': { reflex: 10, will: 7 },
  'cocher-sillon': { fortitude: 8, will: 11 },
  'cocher-murmure': { hpMax: 18, ac: 16, fortitude: 6, will: 11 },
  'cocher-anguille': { reflex: 11, fortitude: 7, hpMax: 28 },
};

export const PILOT_TEMPLATES: readonly CreatureTemplate[] = PILOTS.map((p) => {
  if (p.id === PILOT_ID) return base;
  const t = { ...base, ...STATS[p.id], id: p.id, name: p.name };
  return { ...t, summary: summary(p, t.level) };
});
