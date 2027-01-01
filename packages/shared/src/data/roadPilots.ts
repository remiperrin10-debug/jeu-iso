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
  /**
   * Ce que chaque ordre lui pèse (négatif : il lui vient bien). À −4 l'ordre est fort, à +4 il est
   * faible ; le reste (ordre répété, pilote formé, humeur de Grand-Mère) s'y ajoute.
   */
  dc?: Partial<Record<RoadOrder, number>>;
  /** Son galop ne secoue personne : pas de −2 aux attaques. */
  smooth?: boolean;
  /** Tenir droit : attaque et CA des nôtres sur le convoi. */
  steady?: { attack: number; ac: number };
  /** Le même ordre deux rounds de suite ne l'affaiblit pas. */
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
    strong:
      'Ses ordres deviennent forts plus vite, et les répéter ne les affaiblit pas. Grand-Mère gagne 15 PV.',
    dc: { weave: -2, brake: -2, gallop: -2, swerve: -2 },
  },
  {
    id: 'cocher-rixe',
    name: 'Rixe',
    called: 'Rixe',
    cost: 15,
    role: 'Casse-cou',
    strong: 'Embardée forte : 6d8 au lieu de 4d8.',
    weak: 'Tenir droit ne donne pas de bonus aux attaques.',
    dc: { swerve: -4 },
    steady: { attack: 0, ac: 0 },
  },
  {
    id: 'cocher-sillon',
    name: 'Vieux Sillon',
    called: 'le Vieux Sillon',
    cost: 15,
    role: 'Prudent',
    strong: 'Tenir droit donne aussi +1 à la CA.',
    weak: 'Galop et embardée faibles.',
    dc: { gallop: 4, swerve: 4 },
    steady: { attack: 1, ac: 1 },
  },
  {
    id: 'cocher-murmure',
    name: 'Murmure',
    called: 'Murmure',
    cost: 15,
    role: 'Parle aux bêtes',
    strong: 'Frein et galop forts, et son galop ne secoue personne (pas de −2 aux attaques).',
    weak: 'Fragile : Grand-Mère perd 15 PV.',
    dc: { brake: -4, gallop: -4 },
    smooth: true,
  },
  {
    id: 'cocher-anguille',
    name: 'Anguille',
    called: 'Anguille',
    cost: 15,
    role: 'Contrebandière',
    strong: 'Zigzag fort : les sauts passent au DD 22. Peut répéter un ordre sans l’affaiblir.',
    weak: 'Frein faible, et Grand-Mère perd 5 PV.',
    dc: { weave: -4, brake: 4 },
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
