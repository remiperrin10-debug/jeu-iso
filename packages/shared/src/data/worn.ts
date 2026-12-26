/**
 * Lot 10, étape 4 : objets portés (GM Core, Remaster, licence ORC, « Worn Items » p. 285-293).
 *
 *  - Défense : bracelets de déviation des projectiles (niveau 3, 52 po, p. 286).
 *  - Mobilité : bottes de bond (niveau 7, 340 po, et supérieures, niveau 14, 4 250 po, p. 286),
 *    sandales ailées (Winged Sandals, niveau 10, 850 po, p. 297), bracelet de vitesse (Bracelet of
 *    Dashing, niveau 3, 58 po, p. 286).
 *  - Soutien et soins : gants du guérisseur (niveau 4, 80 po, p. 290).
 *  - Lancer : bandoulière du lanceur (niveau 3, 60 po, Treasure Vault p. 146).
 *  - Compétences : ceinture de levage (Athlétisme, niveau 4, 80 po, p. 292), masque de démon
 *    (Intimidation, niveau 4, 85 po, p. 288).
 *
 * Hypothèses du jeu : un objet porté agit dès qu'il est dans le sac (investi d'office, sans limite
 * de 10) ; « une fois par jour » devient « une fois par combat ». Prix du jeu : officiel jusqu'au
 * niveau 4, le quart au-delà (data/runes.ts, gamePrice).
 */
import type { Creature } from '../state/types.ts';

export type WornCategory = 'defense' | 'mobility' | 'support' | 'skills' | 'arms';
export type WornSkill = 'athletics' | 'acrobatics' | 'intimidation' | 'medicine';

export const WORN_CATEGORY_LABELS: Readonly<Record<WornCategory, string>> = {
  defense: 'Défense',
  mobility: 'Mobilité',
  support: 'Soutien et soins',
  skills: 'Compétences',
  arms: 'Armes',
};

export interface WornDef {
  id: string;
  name: string;
  category: WornCategory;
  level: number;
  priceGp: number;
  source: string;
  summary: string;
  /** Bonus d'objet à une compétence. */
  skill?: { skill: WornSkill; bonus: number };
  /** Bonus d'objet à la Vitesse (pieds). */
  speed?: number;
  /** Activation en combat (une fois par combat) : coût en actions. */
  activation?: { actions: number; label: string };
  /** Réaction (une fois par combat). */
  reaction?: 'missileDeflection';
}

const W = (w: WornDef): [string, WornDef] => [w.id, w];

export const WORN: Readonly<Record<string, WornDef>> = Object.fromEntries([
  W({
    id: 'bracelets-deviation',
    name: 'Bracelets de déviation des projectiles',
    category: 'defense',
    level: 3,
    priceGp: 52,
    source: 'GM Core p. 286',
    reaction: 'missileDeflection',
    summary:
      'Réaction, une fois par combat : une attaque à distance vous touche (sans critique) ; +2 de circonstance à la CA contre elle, ce qui peut la faire rater.',
  }),
  W({
    id: 'bottes-bond',
    name: 'Bottes de bond',
    category: 'mobility',
    level: 7,
    priceGp: 340,
    source: 'GM Core p. 286',
    speed: 5,
    summary: '+5 ft de bonus d’objet à la Vitesse.',
  }),
  W({
    id: 'bottes-bond-superieures',
    name: 'Bottes de bond supérieures',
    category: 'mobility',
    level: 14,
    priceGp: 4250,
    source: 'GM Core p. 286',
    speed: 10,
    summary: '+10 ft de bonus d’objet à la Vitesse.',
  }),
  W({
    id: 'sandales-ailees',
    name: 'Sandales ailées',
    category: 'mobility',
    level: 10,
    priceGp: 850,
    source: 'GM Core p. 297',
    activation: { actions: 2, label: 'S’envoler (sandales ailées)' },
    summary:
      'Activation (2 actions), une fois par combat : vous volez pendant 10 minutes, par-dessus les murs et le relief.',
  }),
  W({
    id: 'bracelet-vitesse',
    name: 'Bracelet de vitesse',
    category: 'mobility',
    level: 3,
    priceGp: 58,
    source: 'GM Core p. 286',
    skill: { skill: 'acrobatics', bonus: 1 },
    activation: { actions: 1, label: 'Activer le bracelet (+10 ft)' },
    summary:
      '+1 d’objet en Acrobaties. Activation (1 action), une fois par combat : +10 ft de bonus de statut à la Vitesse pendant 1 minute.',
  }),
  W({
    id: 'gants-guerisseur',
    name: 'Gants du guérisseur',
    category: 'support',
    level: 4,
    priceGp: 80,
    source: 'GM Core p. 290',
    skill: { skill: 'medicine', bonus: 1 },
    activation: { actions: 1, label: 'Toucher guérisseur (2d6+7)' },
    summary:
      '+1 d’objet en Médecine. Activation (1 action, manipulation), une fois par combat : un allié vivant au contact récupère 2d6+7 PV.',
  }),
  W({
    id: 'bandouliere-lanceur',
    name: 'Bandoulière du lanceur',
    category: 'arms',
    level: 3,
    priceGp: 60,
    source: 'Treasure Vault p. 146',
    activation: { actions: 2, label: 'Rappeler ses armes' },
    summary:
      'Vos armes de lancer à une main ont +1 à l’attaque et partagent les runes de la meilleure. Activation (2 actions) : celles tombées au sol reviennent dans la bandoulière.',
  }),
  W({
    id: 'ceinture-levage',
    name: 'Ceinture de levage',
    category: 'skills',
    level: 4,
    priceGp: 80,
    source: 'GM Core p. 292',
    skill: { skill: 'athletics', bonus: 1 },
    summary: '+1 d’objet en Athlétisme (manœuvres, escalade, S’échapper).',
  }),
  W({
    id: 'masque-demon',
    name: 'Masque de démon',
    category: 'skills',
    level: 4,
    priceGp: 85,
    source: 'GM Core p. 288',
    skill: { skill: 'intimidation', bonus: 1 },
    activation: { actions: 2, label: 'Masque terrifiant (Terreur DD 20)' },
    summary:
      '+1 d’objet en Intimidation. Activation (2 actions, manipulation), une fois par combat : sort Terreur de rang 1, DD 20, sur une créature à 30 ft.',
  }),
]);

export function wornById(id: string): WornDef | undefined {
  return WORN[id];
}

/** Objets portés par la créature (dans son sac). */
export function wornOf(c: Creature): WornDef[] {
  const out: WornDef[] = [];
  for (const st of c.inventory ?? []) {
    const w = WORN[st.itemId];
    if (w && !out.includes(w)) out.push(w);
  }
  return out;
}

/** Bonus d'objet d'un objet porté à cette compétence (le meilleur ; pas de cumul). */
export function wornSkillBonus(c: Creature, skill: WornSkill): number {
  return wornOf(c).reduce((m, w) => (w.skill?.skill === skill ? Math.max(m, w.skill.bonus) : m), 0);
}

/** Bonus d'objet à la Vitesse (le meilleur). */
export function wornSpeedBonus(c: Creature): number {
  return wornOf(c).reduce((m, w) => Math.max(m, w.speed ?? 0), 0);
}

/** L'objet a-t-il déjà servi pendant ce combat ? */
export function wornUsed(c: Creature, id: string): boolean {
  return (c.itemUses ?? []).includes(id);
}
