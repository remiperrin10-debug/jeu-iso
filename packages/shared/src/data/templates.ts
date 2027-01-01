/** Profils fixes des créatures (personnages et monstres). Ils ne font pas partie du GameState. */

import type { WeaponGroup } from './items.ts';

export type Side = 'party' | 'enemy';

export interface Attributes {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

/** Lot 7 : effet d'une Frappe de créature (Monster Core). */
export type StrikeEffect =
  /** Renversement : après une Frappe réussie, 1 action pour Croc-en-jambe (sans malus). */
  | 'knockdown'
  /** Empoignade : après une Frappe réussie, 1 action pour empoigner automatiquement. */
  | 'grab'
  /** Toile : la cible touchée est immobilisée jusqu'à ce qu'elle s'Échappe. */
  | 'webTrap';

export interface AttackProfile {
  weaponId: string;
  /** Bonus total au jet d'attaque (hors pénalités de situation). */
  bonus: number;
  /** Bonus fixe aux dégâts (Force, ou Dextérité pour le voleur avec une arme de finesse). */
  damageBonus: number;
  /** Lot 7 (créatures) : dégâts en plus (1d4 feu de la mâchoire du diablotin de feu). */
  extraDamage?: { count: number; sides: number; type: string };
  /** Lot 7 : effets de la Frappe (renversement, empoignade, toile). */
  effects?: StrikeEffect[];
  /** Lot 7 : poison inoculé par une Frappe qui inflige des dégâts (identifiant dans AFFLICTIONS). */
  afflictionId?: string;
  /** Lot 7 : la Frappe n'est possible que contre une créature déjà empoignée (Morsure de zombi). */
  requiresGrabbed?: boolean;
  /** Lot 7 : la Frappe ne fait pas de dégâts (toile). */
  noDamage?: boolean;
  /** Lot 12 : DD pour S'échapper de la toile (17 par défaut). */
  webDc?: number;
  /** Lot 10 : rune de puissance de l'arme (déjà comprise dans `bonus`). */
  potency?: number;
  /** Lot 10 : dés de dégâts en plus (rune de frappe). */
  striking?: number;
  /** Dégâts persistants sur un coup réussi (flamme du géant de feu). */
  persistent?: { count: number; sides: number; type: string };
  /** Dés d'arme en plus pour cette seule Frappe (Entaille du tigre). */
  extraDice?: number;
  /** Botte du bretteur : les dés de Frappe précise au lieu du bonus fixe. */
  finisher?: boolean;
}

export interface Abilities {
  // --- Héros de la survie (26/12/2026) ---
  /** Ses armes lancées reviennent en main ; facteur de portée à la place du leur. */
  thrownReturns?: boolean;
  thrownReach?: number;
  /** Frappe de représailles (champion, Player Core 2 p. 92). */
  retributiveStrike?: boolean;
  /** Champion : Avancée défensive (1), Gardien au bouclier (6). */
  defensiveAdvance?: boolean;
  /** Bretteur (combat/swashbuckler.ts) : dés de Frappe précise, Vitesse du panache, dons 1 à 10. */
  preciseStrike?: number;
  panacheSpeed?: number;
  /** Combattant stylé : bonus de circonstance aux tests de bravoure (Feinter). */
  bravadoBonus?: number;
  extravagantParry?: boolean;
  finishingFollowThrough?: boolean;
  opportuneRiposte?: boolean;
  impalingFinisher?: boolean;
  preciseFinisher?: boolean;
  bleedingFinisher?: boolean;
  exemplaryFinisher?: boolean;
  reflexiveRiposte?: boolean;
  shieldWarden?: boolean;
  /** Moine (combat/monk.ts) : Déluge de coups, dons 1, 2, 4 et 6. */
  flurryOfBlows?: boolean;
  tigerStance?: boolean;
  stunningBlows?: boolean;
  deflectProjectile?: boolean;
  tigerSlash?: boolean;
  /** Tropiqueur : bond maximal en pieds (2 actions au-delà de 15 ft), par-dessus les têtes et sans jet. */
  greatLeap?: number;
  /** Tropiqueur : il Pousse même quand ses deux mains sont prises. */
  shoveArmed?: boolean;
  // --- Dons de compétence et archétypes des Capitaines (survival/paths.ts, 01/01/2027) ---
  /** Saut rapide, Bond puissant, Équilibre assuré, Assurance (Athlétisme). */
  quickJump?: boolean;
  powerfulLeap?: boolean;
  steadyBalance?: boolean;
  assurance?: boolean;
  /** Aventures : Représentation pour Diplomatie, Nature pour Médecine. */
  performer?: boolean;
  naturalMedicine?: boolean;
  /** Barbare par archétype : −1 à la CA en rage. */
  rageClumsy?: boolean;
  /** Cogneur : Déblayer, Coup brutal. */
  clearTheWay?: boolean;
  viciousSwing?: boolean;
  /** Acrobate : Traverser sans ralentir, Esquive bondissante, Contorsionniste. */
  tumbler?: boolean;
  dodgeAway?: boolean;
  contortionist?: boolean;
  /** Cavalière : Tocsin plus solide, elle ne tombe plus, un galop gratuit, la charge. */
  steedHp?: number;
  firmSeat?: boolean;
  steedFree?: boolean;
  cavalierCharge?: boolean;
  /** Maréchale : aura de 15 ft, Posture d'effroi, En cadence. */
  marshal?: boolean;
  dreadStance?: boolean;
  cadence?: boolean;
  /** Prestance intimidante (Intimidating Prowess, don de compétence 2) : bonus pour Démoraliser. */
  prowess?: number;
  /** Lucien (combat/twin.ts) : lame et carreau d'un même geste ; il recharge sans action, une fois par tour. */
  twinShot?: boolean;
  sleightReload?: boolean;
  /** Alchimiste (combat/bombs.ts) : bombes à formule par vague ; éclaboussure, dons 8 et 10. */
  bombs?: number;
  splashInt?: boolean;
  stickyBomb?: boolean;
  expandedSplash?: boolean;
  // --- Niveaux 6 à 10 (24/12/2026) ---
  /** Spécialisation martiale (niveau 7) : dégâts en plus avec les armes maîtrisées. */
  weaponSpecialization?: number;
  /** Sauvegardes où une réussite devient une réussite critique (maîtrise de classe). */
  saveUpgrades?: ('fortitude' | 'reflex' | 'will')[];
  /** Régénération (trolls) : PV par tour, arrêtée un tour par ces types de dégâts. */
  regeneration?: { amount: number; off: string[] };
  /** Résistance furieuse (barbare 9) : en rage, 3 + Constitution contre les armes. */
  ragingResistance?: boolean;
  /** Avantage du terrain (rôdeur 9) : un ennemi en terrain difficile est pris au dépourvu. */
  naturesEdge?: boolean;
  /** Frappe débilitante (roublard 9) : une cible au dépourvu touchée est affaiblie. */
  debilitatingStrike?: boolean;
  /** Pas elfique (elfe 9) : deux pas pour une action. */
  elfStep?: boolean;
  /** Ablation d'énergie (magicien 2), Incantation accélérée et Énergie écrasante (magicien 10). */
  energyAblation?: boolean;
  quickenedCasting?: boolean;
  overwhelmingEnergy?: boolean;
  /** Frappes ensorcelées (magicien 4), Arrivée explosive (6), Conservation du lien (8). */
  bespellStrikes?: boolean;
  explosiveArrival?: boolean;
  bondConservation?: boolean;
  /** Increvable (don général 1) : meurt à mourant 5. */
  diehard?: boolean;
  /** Blocage rapide (guerrier 8) : une réaction de plus par tour, pour bloquer au bouclier. */
  quickShieldBlock?: boolean;
  /** Combat à l'aveugle (guerrier, rôdeur, roublard 8). */
  blindFight?: boolean;
  /** Tranchant (barbare 6), En bande (roublard 6), Coup de poignard opportun (roublard 8). */
  cleave?: boolean;
  gangUp?: boolean;
  opportuneBackstab?: boolean;
  /** Guérison partagée (prêtre 2). */
  communalHealing?: boolean;
  /**
   * Lot 12 : Battement d'ailes (chauve-souris géante, réaction) : un ennemi adjacent lui inflige
   * des dégâts : une Frappe d'aile contre lui, et une contre un autre ennemi adjacent.
   */
  wingThrash?: { weaponId: string };
  /** Lot 12 : aura de puanteur (harpie) : rayon en pieds, DD de Vigueur. */
  stenchAura?: { radius: number; dc: number };
  /** Lot 12 : Vents affamés (harpie, 2 actions) : attire une créature puis la mord. */
  hungryWinds?: { dc: number; range: number; weaponId: string };
  /** Archer : tire avant tout, et s'écarte de qui le serre ; au contact, il n'a que ses poings. */
  archer?: boolean;
  /** Porte-bouclier : réaction, +2 à la CA d'un allié voisin attaqué. */
  guardParry?: boolean;
  /** Lot 12 : Chant gobelin (chantre de guerre, 1 action). */
  goblinSong?: boolean;
  reactiveStrike?: boolean;
  shieldBlock?: boolean;
  rage?: boolean;
  quickTempered?: boolean;
  /** Dégâts supplémentaires de la Rage (2, ou 3 avec l'instinct de la furie). */
  rageDamage?: number;
  huntPrey?: boolean;
  precisionEdge?: boolean;
  sneakAttackDice?: number;
  /**
   * Enquêteur : Frappe stratégique (dés de précision), et l'Intelligence à l'attaque quand elle est
   * meilleure que la Dextérité (arme à distance, agile ou de finesse).
   */
  strategicStrikeDice?: number;
  /** Cendre : le cœur s'entend, on a ce bonus à l'attaque contre elle. */
  lure?: number;
  /** Lot 7 : taille du dé d'attaque sournoise (6 par défaut ; 4 pour le kobold guerrier). */
  sneakAttackDie?: number;
  /** Lot 7 : attaque sournoise d'une créature (Monster Core) : avec n'importe quelle arme. */
  sneakAttackAnyWeapon?: boolean;
  goblinScuttle?: boolean;
  // Lot 2b : dons et capacités de niveau 1
  suddenCharge?: boolean;
  reactiveShield?: boolean;
  huntedShot?: boolean;
  /** Posture à bout portant (guerrier 1) ; Double tir (4) ; Triple tir (6) : combat/ranged.ts. */
  pointBlank?: boolean;
  doubleShot?: boolean;
  tripleShot?: boolean;
  /** Lanceur enragé (barbare 1) : la rage compte aussi pour les armes lancées. */
  ragingThrower?: boolean;
  nimbleDodge?: boolean;
  halflingLuck?: boolean;
  dwarvenDoughtiness?: boolean;
  surpriseAttack?: boolean;
  battleMedicine?: boolean;
  /** Chute amortie (Cat Fall) : les chutes comptent pour autant de pieds en moins. */
  catFallFeet?: number;
  /** Mains guérisseuses : Guérison lance des d10 au lieu de d8. */
  healingHands?: boolean;
  // --- Lot 7 : capacités de créatures (Monster Core) ---
  /** Attaque en meute : +dé de dégâts si la cible est à l'allonge d'au moins 2 alliés. */
  packAttackDie?: number;
  /** Souffle (diablotins) : cône, jet de Réflexes basique, recharge 1d4 rounds. */
  breath?: BreathAbility;
  /** Lent : ralenti 1 en permanence (zombis), pas de réaction. */
  permanentlySlowed?: number;
  /** Guérison accélérée au début de chaque tour. */
  fastHealing?: number;
  /** Robustesse (don général) : PV max + niveau (déjà compté dans hpMax). */
  toughness?: boolean;
  /**
   * Lot 7 : Férocité (Monster Core p. 359) : réduite à 0 PV, la créature reste à 1 PV et
   * blessé augmente de 1 (réaction ; plus possible à blessé 3).
   */
  ferocity?: boolean;
  /**
   * Lot 7 : Cri de guerre (commandant orque, Monster Core p. 259) : +1 de statut aux attaques et
   * aux dégâts pour lui et ses alliés orques à 60 ft, jusqu'au début de son prochain tour.
   */
  battleCry?: boolean;
  /** Mèche (Rogue Riders) : s'allume, puis saute et explose si l'un des siens la voit. */
  martyr?: { count: number; sides: number; dc: number };
  // --- Lot 7, étape 3 : dons du magicien du mode survie ---
  /** Allonge de sort (don de magicien 1) : métamagie, +30 ft de portée. */
  reachSpell?: boolean;
  /** Élargissement de sort (don de magicien 1) : métamagie, zone plus grande. */
  widenSpell?: boolean;
  /** Lot 10 : Contresort (don de magicien 1, réaction) : contrer un sort qu'on a préparé. */
  counterspell?: boolean;
  /** Focalisation liée (don de magicien 4) : +1 point de focalisation en drainant l'objet lié. */
  linkedFocus?: boolean;
  /** Brûle-le ! (don de gobelin 1) : sorts de feu, bonus de statut aux dégâts. */
  burnIt?: boolean;
  /** Férocité orque (don d'orque 1) : réduit à 0 PV, reste à 1 PV, une fois par jour. */
  orcFerocity?: boolean;
  /** Férocité éternelle (don d'orque 5) : PV temporaires = niveau avec la Férocité orque. */
  undyingFerocity?: boolean;
  /** Initiative incroyable (don général 1) : +2 à l'initiative. */
  incredibleInitiative?: boolean;
  /**
   * Lot 9, étape 3 : accès aux effets critiques spécialisés (Player Core p. 283) : groupes du
   * guerrier, en rage (barbare), contre sa proie (rôdeur), au dépourvu avec agile ou finesse
   * (roublard). Tous au niveau 5.
   */
  critSpec?: {
    groups?: WeaponGroup[];
    raging?: boolean;
    prey?: boolean;
    offGuardAgile?: boolean;
    /** Cogneur : toute arme de corps à corps à deux mains. */
    twoHanded?: boolean;
  };
  // --- Lot 11 : barde (muse maître de musique) et ensorceleur (lignage draconique) ---
  /**
   * Contre-représentation (sort de focalisation du barde, réaction) : quand un allié à 60 ft fait
   * un jet de sauvegarde contre un effet auditif ou visuel, un test de Représentation, et chacun
   * des alliés dans la zone garde le meilleur des deux résultats.
   */
  counterPerformance?: boolean;
  /** Composition persistante (don de barde 1, muse maître de musique) : Hymne de 3 ou 4 rounds. */
  lingeringComposition?: boolean;
  /** Puissance ensorcelée : bonus de statut = rang aux dégâts et aux soins des sorts d'emplacement. */
  sorcerousPotency?: boolean;
  /**
   * Magie du sang du lignage draconique (Peau écailleuse) : après un sort de lignage (dons du sang
   * lancés depuis un emplacement, sort de focalisation du lignage), +1 de statut à la CA pendant
   * 1 round, pour soi ou pour une cible du sort.
   */
  bloodMagic?: { spells: string[] };
  /** Pas furieux (barbare 3) : +5 ft de statut à la Vitesse (compté), +10 ft en rage. */
  furiousFootfalls?: boolean;
}

/** Lot 7 : ouvrages du fortin (mode survie). */
export type StructureKind =
  | 'palisade'
  | 'gate'
  | 'barricade'
  | 'heart'
  | 'door'
  | 'brazier'
  | 'gap'
  | 'ballista'
  /** Rogue Riders : lance-flammes d'un wagon. */
  | 'flamer'
  /** Rogue Riders : catapulte d'un wagon. */
  | 'mangonel'
  | 'cauldron'
  | 'barrel'
  | 'standard'
  /** Étagère à projectiles. */
  | 'shelf'
  | 'stoneWall'
  /** Mécanisme de la carte (boule de pierre, lustre). */
  | 'lever'
  /** Passage muré : s'effondre à sa vague. */
  | 'seal';

/** Ni cible ni ouvrage à réparer : pont coupé, mécanisme, passage muré. */
export function isInert(kind: StructureKind | undefined): boolean {
  return kind === 'gap' || kind === 'lever' || kind === 'seal';
}

/** Lot 7 : souffle d'un diablotin élémentaire (Monster Core p. 146-147). */
export interface BreathAbility {
  name: string;
  /** Longueur du cône en pieds. */
  range: number;
  dc: number;
  damage: { count: number; sides: number; type: string };
  /** Échec : dégâts persistants (feu). */
  persistentOnFail?: { count: number; sides: number; type: string };
  /** Échec : repoussé de tant de pieds (air). */
  pushOnFail?: number;
}

/** Compétences utiles au combat et aux dialogues (bonus total). */
export interface Skills {
  acrobatics?: number;
  stealth?: number;
  medicine?: number;
  /** Lot 5 : jets de dialogue. Absente : non entraîné (Charisme seul). */
  diplomacy?: number;
  deception?: number;
  /** Lot 11 : Représentation (barde : Contre-représentation, Composition persistante). */
  performance?: number;
  /** Savoirs, pour Se souvenir. Absents : non entraîné (Intelligence ou Sagesse seule). */
  arcana?: number;
  crafting?: number;
  nature?: number;
  occultism?: number;
  religion?: number;
  society?: number;
}

/** Lot 5 : bonus de maîtrise (niveau compris) par catégorie d'arme ; 0 si non entraîné. */
export interface WeaponProficiency {
  simple: number;
  martial: number;
  unarmed: number;
}

/** Lot 5 : équipement de départ d'un personnage. */
export interface StartingKit {
  items: { itemId: string; qty: number }[];
  /** Armes tenues en main au départ. */
  held: string[];
}

/** Don de niveau 1, pour la fiche : codé dans le jeu ou sans effet en combat. */
export interface FeatInfo {
  name: string;
  source: string;
  coded: boolean;
  note?: string;
}

export interface SpellcastingProfile {
  tradition: 'arcane' | 'divine' | 'occult' | 'primal';
  /**
   * Lot 10 : prépare ses sorts dans toute la liste de sa tradition (prêtre), et non dans un
   * répertoire ou un grimoire.
   */
  wholeList?: boolean;
  /** Modificateur d'attaque des sorts et DD des sorts. */
  attack: number;
  dc: number;
  cantrips: string[];
  /** Sorts que le personnage peut préparer (livre de sorts, liste retenue), tous rangs confondus. */
  repertoire: string[];
  /** Lot 7 : emplacements normaux par rang (index 0 = rang 1). */
  slotsByRank: number[];
  /**
   * Emplacement du programme d'école (magicien) : un par rang où le magicien a des emplacements,
   * limité aux sorts du programme.
   */
  curriculum?: { spells: string[] };
  /**
   * Source divine : emplacements supplémentaires réservés à Guérison, au rang le plus haut des
   * emplacements du prêtre (Player Core p. 112 : 4, puis 5 au niveau 5).
   */
  font?: { count: number; spellId: string };
  focus?: { points: number; spells: string[] };
  /** Lien arcanique : relancer une fois un sort déjà lancé (Drainer l'objet lié). */
  bondedItem?: boolean;
  /** Préparation par défaut : emplacements normaux, puis emplacement du programme. */
  defaultPrepared: string[];
  /**
   * Lot 11 : lanceur spontané (barde, ensorceleur) : rien à préparer ; chaque emplacement lance
   * n'importe quel sort du répertoire de son rang. Les sorts emblématiques (niveau 3) se lancent
   * aussi intensifiés, dans n'importe quel emplacement de rang supérieur.
   */
  spontaneous?: { signature: string[] };
}

export interface CreatureTemplate {
  id: string;
  name: string;
  level: number;
  side: Side;
  /** Description courte, par exemple « Humain, guerrier ». */
  summary: string;
  attributes: Attributes;
  hpMax: number;
  ac: number;
  speedFeet: number;
  perception: number;
  fortitude: number;
  reflex: number;
  will: number;
  intimidation: number;
  skills?: Skills;
  /** La première attaque est l'attaque principale. */
  attacks: AttackProfile[];
  armorId?: string;
  shieldId?: string;
  abilities: Abilities;
  /** Gain de PV temporaires de la Rage (niveau + Constitution). */
  rageTempHp?: number;
  spellcasting?: SpellcastingProfile;
  feats?: FeatInfo[];
  /** Activité d'exploration par défaut (Éviter d'être remarqué : initiative en Discrétion). */
  defaultExploration?: 'search' | 'avoidNotice';
  /** Lot 7 : traits utiles aux règles (animal, mort-vivant, élémentaire, sans esprit…). */
  traits?: string[];
  /** Lot 7 : immunités (types de dégâts ou effets : poison, sommeil, inconscient…). */
  immunities?: string[];
  /** Lot 7 : résistances et faiblesses par type de dégâts. */
  resistances?: Record<string, number>;
  weaknesses?: Record<string, number>;
  /** Lot 7 : Athlétisme (croc-en-jambe, empoignade, s'échapper). Absent : Force seule. */
  athletics?: number;
  /** Lot 9, étape 3 : DD de classe (effets critiques spécialisés). Absent : 12 + niveau. */
  classDc?: number;
  /** Rogue Riders : chutes déjà retirées de tous ces chiffres (data/wornOut.ts). */
  worn?: number;
  /** Lot 8, étape 3 : Vitesse d'escalade (pieds) : escalade sans test, jamais prise au dépourvu. */
  climbSpeedFeet?: number;
  /**
   * Lot 7 : objet ou ouvrage (porte, pieux, cœur du fortin, barricade) : Solidité retranchée de
   * chaque dégât (Player Core p. 269 ; GM Core p. 252).
   */
  hardness?: number;
  /** Lot 7, étape 3 : bonus d'objet à la CA déjà compté (armure magique +1). */
  acItemBonus?: number;
  /** Lot 7 : ouvrage du fortin (pas de tour, bloque le passage, ne se déplace pas). */
  structure?: StructureKind;
  /**
   * Lot 12 : vol simplifié : la créature se déplace toujours en volant (speedFeet est alors sa
   * Vitesse de vol) et se pose à la fin de chaque déplacement ; elle passe au-dessus de la
   * palissade et des toits bas. `landSpeedFeet` : sa Vitesse au sol (affichée seulement).
   */
  fly?: boolean;
  landSpeedFeet?: number;
  /** Lot 12 : pas de mains (squelette de loup, gargouille…) : n'ouvre pas les portes. */
  noHands?: boolean;
  /** Lot 8 : hauteur d'un ouvrage, en niveaux de 5 ft (palissade 3 : elle cache ce qu'il y a derrière). */
  structureHeight?: number;
  /** Survie, étape D : engin de siège ennemi (joue un tour, ignore la peur, sans mains). */
  engine?: 'ram' | 'catapult';
  /**
   * Lot 8 : sens spéciaux (Player Core p. 433). Vision nocturne : la lumière faible compte comme
   * vive. Vision dans le noir : voit dans la lumière faible et les ténèbres. Sans rien : vision normale.
   */
  senses?: { lowLightVision?: boolean; darkvision?: boolean; scent?: number };
  /** Lot 7 : allié non joueur (garde du fortin), mené par l'IA. */
  npcAlly?: boolean;
  /** Lot 7 : identifiant du héros en jeu quand il diffère du profil (fenn-3 → fenn). */
  heroId?: string;
  /** Lot 7 : profil réservé au mode survie (jamais dans le groupe de la campagne). */
  survivalOnly?: boolean;
  /** Lot 7 : créature convocable (sort de convocation et source). */
  summon?: { trait: 'animal' | 'undead' | 'elemental'; source: string };
  /** Lot 5 (personnages) : de quoi calculer l'attaque avec n'importe quelle arme ramassée. */
  weaponProficiency?: WeaponProficiency;
  /** Racket du voleur : Dextérité aux dégâts avec une arme de finesse. */
  thiefRacket?: boolean;
  kit?: StartingKit;
}
