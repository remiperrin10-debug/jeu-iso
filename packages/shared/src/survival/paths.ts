/**
 * Dons de compétence et archétypes des deux premiers Capitaines (demande de Rémi, 01/01/2027 au soir).
 * À chaque niveau pair (4 et 6 sur la Route), le Capitaine choisit un don de compétence et un don
 * d'archétype. Un archétype commence par son dévouement ; la suite ne vient que si on l'a pris.
 *
 * Règles : Player Core p. 215 (archétypes) et 253-263 (dons de compétence) ; Player Core 2 p. 176
 * (barbare), 183 (acrobate), 192 (cavalier), 204 (maréchal), 207 (Mauler). Seuls y sont ceux qui servent
 * à Tropiqueur ou à Garance dans ce jeu. Ce qui s'écarte de la règle est dit dans `effect`.
 */
import type { LevelStep, PregenSpec } from '../data/pregens.ts';
import type { Abilities } from '../data/templates.ts';
import type { HeroSpec } from './hero.ts';
import type { KitId } from './heroes.ts';
import { coded } from './kitTools.ts';

export type PathId = 'barbare' | 'cogneur' | 'acrobate' | 'cavaliere' | 'marechale';

export const PATHS: Readonly<Record<PathId, { name: string; en: string; text: string }>> = {
  barbare: {
    name: 'Barbare',
    en: 'Barbarian, multiclasse',
    text: 'La rage d’un autre métier, quand la patience ne suffit plus.',
  },
  cogneur: {
    name: 'Cogneur',
    en: 'Mauler',
    text: 'Deux mains, une grosse arme, et de la place autour.',
  },
  acrobate: {
    name: 'Acrobate',
    en: 'Acrobat',
    text: 'Passer entre les jambes de l’ennemi, avec le sourire.',
  },
  cavaliere: {
    name: 'Cavalière',
    en: 'Cavalier',
    text: 'Elle et Tocsin, d’un seul mouvement.',
  },
  marechale: {
    name: 'Maréchale',
    en: 'Marshal',
    text: 'Se tenir droite, et que les autres se tiennent derrière.',
  },
};

export interface PathFeat {
  id: string;
  name: string;
  en: string;
  kind: 'skill' | 'path';
  path?: PathId;
  /** Niveau du Capitaine à partir duquel on peut le prendre. */
  from: 4 | 6;
  kits: readonly KitId[];
  /** Autre don à avoir d'abord. */
  after?: string;
  effect: string;
  source: string;
  icon: string;
  hp?: number;
  step: LevelStep;
}

const give = (abilities: Abilities): LevelStep => ({ abilities });
const BOTH: readonly KitId[] = ['tropiqueur', 'garance'];

export const PATH_FEATS: readonly PathFeat[] = [
  // --- Dons de compétence ---
  {
    id: 'saut-rapide',
    name: 'Saut rapide',
    en: 'Quick Jump',
    kind: 'skill',
    from: 4,
    kits: ['tropiqueur'],
    effect: 'Son grand bond ne coûte plus qu’une action, même à 30 ft.',
    source: 'don de compétence 1, Athlétisme',
    icon: 'sauter',
    step: give({ quickJump: true }),
  },
  {
    id: 'equilibre',
    name: 'Équilibre assuré',
    en: 'Steady Balance',
    kind: 'skill',
    from: 4,
    kits: ['tropiqueur'],
    effect:
      'Poussé hors du convoi, il se rattrape au bord et reste debout (les autres se retrouvent à terre).',
    source: 'don de compétence 1, Acrobaties',
    icon: 'marcher',
    step: give({ steadyBalance: true }),
  },
  {
    id: 'spectacle',
    name: 'Représentation impressionnante',
    en: 'Impressive Performance',
    kind: 'skill',
    from: 4,
    kits: ['tropiqueur'],
    effect:
      'Dans les aventures, il remplace la Diplomatie par la Représentation. Il ne convainc pas, il fait un numéro.',
    source: 'don de compétence 1, Représentation',
    icon: 'courageousAnthem',
    step: give({ performer: true }),
  },
  {
    id: 'assurance',
    name: 'Assurance (Athlétisme)',
    en: 'Assurance',
    kind: 'skill',
    from: 4,
    kits: BOTH,
    effect:
      'Pour une manœuvre, au choix : pas de dé, mais 10 + maîtrise, sans bonus ni malus. Le malus d’attaques multiples ne compte donc pas.',
    source: 'don de compétence 1',
    icon: 'heros-retenue',
    step: give({ assurance: true }),
  },
  {
    id: 'bond-puissant',
    name: 'Bond puissant',
    en: 'Powerful Leap',
    kind: 'skill',
    from: 4,
    kits: ['garance'],
    effect: 'Elle saute 5 ft plus loin.',
    source: 'don de compétence 2, Athlétisme',
    icon: 'sauter',
    step: give({ powerfulLeap: true }),
  },
  {
    id: 'medecine-naturelle',
    name: 'Médecine naturelle',
    en: 'Natural Medicine',
    kind: 'skill',
    from: 4,
    kits: ['garance'],
    effect: 'Dans les aventures, elle remplace la Médecine par la Nature.',
    source: 'don de compétence 1, Nature',
    icon: 'heal',
    step: give({ naturalMedicine: true }),
  },
  {
    id: 'prestance',
    name: 'Prestance intimidante',
    en: 'Intimidating Prowess',
    kind: 'skill',
    from: 6,
    kits: ['garance'],
    after: 'marechale',
    effect: '+1 pour Démoraliser. Il faut l’Intimidation experte de la Maréchale.',
    source: 'don de compétence 2, Intimidation',
    icon: 'heros-voix',
    step: give({ prowess: 1 }),
  },
  // --- Barbare ---
  {
    id: 'barbare',
    name: 'Dévouement de barbare',
    en: 'Barbarian Dedication',
    kind: 'path',
    path: 'barbare',
    from: 4,
    kits: BOTH,
    effect:
      'Rage (1 action) : des PV temporaires (niveau + Constitution) et +2 aux dégâts de corps à corps, mais −1 à la CA, et plus de Démoraliser tant qu’elle dure.',
    source: 'archétype, don 2',
    icon: 'rage',
    step: give({ rage: true, rageDamage: 2, rageClumsy: true }),
  },
  {
    id: 'barbare-instinct',
    name: 'Instinct de furie',
    en: 'Instinct Ability',
    kind: 'path',
    path: 'barbare',
    from: 6,
    kits: BOTH,
    after: 'barbare',
    effect: 'La Rage donne +3 aux dégâts au lieu de +2.',
    source: 'archétype, don 6',
    icon: 'malediction-instinct',
    step: give({ rageDamage: 3 }),
  },
  {
    id: 'barbare-endurance',
    name: 'Endurance du barbare',
    en: 'Barbarian Resiliency',
    kind: 'path',
    path: 'barbare',
    from: 6,
    kits: BOTH,
    after: 'barbare',
    effect: '+6 PV au maximum (3 par don de barbare).',
    source: 'archétype, don 4',
    icon: 'malediction-cuir',
    hp: 6,
    step: {},
  },
  // --- Cogneur ---
  {
    id: 'cogneur',
    name: 'Dévouement de cogneur',
    en: 'Mauler Dedication',
    kind: 'path',
    path: 'cogneur',
    from: 4,
    kits: ['tropiqueur'],
    effect:
      'Effet critique spécialisé avec toutes les armes de corps à corps à deux mains (épée : la cible est prise au dépourvu).',
    source: 'archétype, don 2',
    icon: 'deuxmains',
    step: give({ critSpec: { twoHanded: true } }),
  },
  {
    id: 'cogneur-deblayer',
    name: 'Déblayer',
    en: 'Clear the Way',
    kind: 'path',
    path: 'cogneur',
    from: 6,
    kits: ['tropiqueur'],
    after: 'cogneur',
    effect:
      'Pour 2 actions, arme à deux mains en main, il Pousse jusqu’à cinq ennemis à son contact, chacun son jet. Ici, sans la demi-marche qui suit dans la règle.',
    source: 'archétype, don 6',
    icon: 'renverser',
    step: give({ clearTheWay: true }),
  },
  {
    id: 'cogneur-brutal',
    name: 'Coup brutal',
    en: 'Vicious Swing',
    kind: 'path',
    path: 'cogneur',
    from: 6,
    kits: ['tropiqueur'],
    after: 'cogneur',
    effect:
      'Pour 2 actions, une Frappe au corps à corps avec un dé d’arme de plus. Elle compte pour deux attaques.',
    source: 'archétype, don 4',
    icon: 'ecraser',
    step: give({ viciousSwing: true }),
  },
  // --- Acrobate ---
  {
    id: 'acrobate',
    name: 'Dévouement d’acrobate',
    en: 'Acrobat Dedication',
    kind: 'path',
    path: 'acrobate',
    from: 4,
    kits: ['tropiqueur'],
    effect:
      'Acrobaties expertes (+2). Quand il Traverse un ennemi sur une réussite critique, sa case ne le ralentit pas.',
    source: 'archétype, don 2',
    icon: 'feinter',
    step: {
      abilities: { tumbler: true },
      skillRanks: { acrobatics: { attr: 'dex', rank: 'expert' } },
    },
  },
  {
    id: 'acrobate-esquive',
    name: 'Esquive bondissante',
    en: 'Dodge Away',
    kind: 'path',
    path: 'acrobate',
    from: 6,
    kits: ['tropiqueur'],
    after: 'acrobate',
    effect:
      'Réaction contre une attaque au corps à corps : +1 à la CA. Si elle le rate, son tour suivant peut commencer par un pas gratuit (dans la règle, le pas est immédiat).',
    source: 'archétype, don 6',
    icon: 'pas',
    step: give({ dodgeAway: true }),
  },
  {
    id: 'acrobate-anguille',
    name: 'Contorsionniste',
    en: 'Contortionist',
    kind: 'path',
    path: 'acrobate',
    from: 6,
    kits: ['tropiqueur'],
    after: 'acrobate',
    effect:
      'Quand il S’échappe d’une prise, celui qui le tenait est pris au dépourvu contre sa prochaine attaque.',
    source: 'archétype, don 4',
    icon: 'echapper',
    step: give({ contortionist: true }),
  },
  // --- Cavalière ---
  {
    id: 'cavaliere',
    name: 'Dévouement de cavalière',
    en: 'Cavalier Dedication',
    kind: 'path',
    path: 'cavaliere',
    from: 4,
    kits: ['garance'],
    effect:
      'La règle donne une monture ; elle a déjà Tocsin. Il gagne 15 PV en poursuite, et elle tient mieux en selle : un coup critique ne la jette plus à terre.',
    source: 'archétype, don 2, adapté',
    icon: 'heros-crins',
    step: give({ steedHp: 15, firmSeat: true }),
  },
  {
    id: 'cavaliere-monture',
    name: 'Monture impressionnante',
    en: 'Impressive Mount',
    kind: 'path',
    path: 'cavaliere',
    from: 6,
    kits: ['garance'],
    after: 'cavaliere',
    effect:
      'Une fois par tour, Tocsin avance sans qu’elle dépense d’action, en poursuite comme ailleurs.',
    source: 'archétype, don 4',
    icon: 'route-sifflet',
    step: give({ steedFree: true }),
  },
  {
    id: 'cavaliere-charge',
    name: 'Charge de cavalerie',
    en: 'Cavalier’s Charge',
    kind: 'path',
    path: 'cavaliere',
    from: 6,
    kits: ['garance'],
    after: 'cavaliere',
    effect:
      'En selle, hors poursuite, pour 2 actions : deux galops, puis une Frappe. Après 20 ft, sa lance a +1 et un dé de plus.',
    source: 'archétype, don 4',
    icon: 'allonge',
    step: give({ cavalierCharge: true }),
  },
  // --- Maréchale ---
  {
    id: 'marechale',
    name: 'Dévouement de maréchale',
    en: 'Marshal Dedication',
    kind: 'path',
    path: 'marechale',
    from: 4,
    kits: ['garance'],
    effect:
      'Intimidation experte (+2). Elle et les vôtres à 15 ft ont +1 aux sauvegardes contre la peur.',
    source: 'archétype, don 2',
    icon: 'ouvrage-etendard',
    step: { abilities: { marshal: true }, ranks: { intimidation: 'expert' } },
  },
  {
    id: 'marechale-effroi',
    name: 'Posture d’effroi',
    en: 'Dread Marshal Stance',
    kind: 'path',
    path: 'marechale',
    from: 6,
    kits: ['garance'],
    after: 'marechale',
    effect:
      'Pour 1 action et un jet d’Intimidation : elle et les vôtres à 15 ft ont +1 aux dégâts par dé de leur arme, et leurs coups critiques effraient. Ne s’ajoute pas à la charge : le meilleur des deux.',
    source: 'archétype, don 4',
    icon: 'heros-regard',
    step: give({ dreadStance: true }),
  },
  {
    id: 'marechale-cadence',
    name: 'En cadence !',
    en: 'Cadence Call',
    kind: 'path',
    path: 'marechale',
    from: 6,
    kits: ['garance'],
    after: 'marechale',
    effect:
      'Une fois par combat, pour 1 action : chacun des vôtres à 15 ft a une action de plus à son prochain tour, pour Marcher seulement. Qui s’en sert est ralenti 1 au tour d’après.',
    source: 'archétype, don 6',
    icon: 'trouvaille-tambour',
    step: give({ cadence: true }),
  },
];

export const pathFeat = (id: string): PathFeat | undefined => PATH_FEATS.find((f) => f.id === id);

/** Ce que ce niveau lui propose ; vide si ce héros n'a pas de dons à choisir. */
export function pathChoices(
  spec: Pick<HeroSpec, 'kit' | 'paths'>,
  level: number,
  kind: PathFeat['kind'],
): PathFeat[] {
  const { kit } = spec;
  if (!kit || level % 2 === 1 || level < 4) return [];
  const own = spec.paths ?? [];
  const started = own.map(pathFeat).find((f) => f?.path)?.path;
  return PATH_FEATS.filter(
    (f) =>
      f.kind === kind &&
      f.from <= level &&
      f.kits.includes(kit) &&
      !own.includes(f.id) &&
      (!f.after || own.includes(f.after)) &&
      // Un archétype à la fois (Player Core p. 215).
      (!f.path || !started || f.path === started),
  );
}

/** La fiche avec ces dons ; un demi-niveau après celui où on les a pris, pour suivre l'ordre. */
export function withPaths(own: PregenSpec, paths: readonly string[] | undefined): PregenSpec {
  const taken = (paths ?? []).map(pathFeat).filter((f): f is PathFeat => !!f);
  if (taken.length === 0) return own;
  const levels: Record<number, LevelStep> = { ...own.levels };
  taken.forEach((f, i) => {
    // Après les paliers de la fiche qui existent déjà : un rang gagné ne se perd pas.
    levels[3 + (i + 1) / 100] = {
      ...f.step,
      feats: [coded(`${f.name} (${f.en}) : ${f.effect}`, f.source)],
    };
  });
  return { ...own, levels };
}

export const pathsHp = (paths: readonly string[] | undefined): number =>
  (paths ?? []).reduce((n, id) => n + (pathFeat(id)?.hp ?? 0), 0);
