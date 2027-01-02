import type { DrillId } from '../data/drills.ts';
import type { BoonId } from '../survival/relics.ts';
import type { EventCheck, EventDegree } from '../survival/events.ts';
import type { Prize } from '../survival/second.ts';
import type { Scar } from '../survival/scars.ts';
import type { LegendId, Region } from '../survival/region.ts';
import type { PactOffer, Threat } from '../survival/threats.ts';
import type { ArmorRunes, WeaponRunes } from '../data/runes.ts';
import type { CreatureTemplate, Side, StructureKind } from '../data/templates.ts';
import type { SurvivalMapId } from '../maps/survivalMaps.ts';
import type {
  HaltAct,
  MercyId,
  WalkAct,
  RoadAnswer,
  RoadOrder,
  SteerOrder,
  RoadLane,
  RoadSide,
  RoadState,
  RoadTongue,
} from '../road/types.ts';
import type { BeastId } from '../data/beasts.ts';
import type { UnlockId } from '../data/starts.ts';
import type { WagonKind } from '../road/types.ts';
import type { WorkingWagon } from '../road/convoy.ts';
import type { SiteAct } from '../road/scene.ts';
import type { HeroSpec, LevelUpChoices, Reward } from '../survival/hero.ts';
import type { VariantId } from '../survival/heroes.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Facing, Pos } from '../grid/types.ts';
import type { Degree } from '../rules/checks.ts';

/**
 * Créature présente dans la partie : personnage du groupe ou ennemi.
 * Seules les valeurs qui changent sont ici ; le profil fixe est dans World.templates.
 */
/** Lot 9 : manœuvres d'Athlétisme. */
export type ManeuverKind = 'trip' | 'grapple' | 'shove' | 'disarm' | 'reposition';

/** Lot 8, étape 2 : caché (on connaît sa case), non détecté (on ne la connaît pas), inaperçu. */
export type StealthState = 'hidden' | 'undetected' | 'unnoticed';

export interface Creature {
  id: string;
  name: string;
  side: Side;
  templateId: string;
  /** Carte où se trouve la créature (les personnages suivent le groupe, les ennemis restent). */
  mapId: string;
  /** Groupe de rencontre (ennemis seulement), vide pour les personnages. */
  group: string;
  pos: Pos;
  speedFeet: number;
  facing: Facing;
  hp: number;
  tempHp: number;
  /** Survie : bonus d'un pacte ou d'une relique (attaque, CA, sauvegardes, dégâts). */
  edge?: { label: string; attack?: number; ac?: number; save?: number; damage?: number };
  /** Survie : PV max ajoutés contre des pièces (cœur renforcé, ouvrage ferré). */
  bonusHp?: number;
  /** Rogue Riders : leçons apprises chez les mercenaires (data/drills.ts). */
  drills?: DrillId[];
  /** Survie, Challenger : briseur (il va au cœur) ou chasseur (il traque les héros). */
  role?: 'breaker' | 'hunter';
  /** Survie : ouvrage ferré : Solidité +3. */
  plated?: boolean;
  /** Survie, Challenger : ce renfort meurt à 0 PV, sans passer par mourant. */
  frail?: boolean;
  /** Pacte « Dernier souffle » : reste une fois à 1 PV. */
  lastBreath?: boolean;
  /** Pacte « Le meneur » : élite en plus, sans coffre. */
  leader?: boolean;
  dying: number;
  wounded: number;
  frightened: number;
  unconscious: boolean;
  dead: boolean;
  shieldRaised: boolean;
  /** Tombé au fond du ravin : plus de corps à montrer ni à relever. */
  fallen?: boolean;
  /** Rogue Riders : tombé du convoi, il manque le reste du combat. */
  leftBehind?: boolean;
  /** Rogue Riders, à l'arrêt : son métier (voler, saboter, garder), ce qu'il emporte. */
  job?: 'thief' | 'wrecker' | 'holder';
  carries?: { works: number };
  /** Rescapé : coincé, puis à bord. */
  pinned?: boolean;
  /** Rogue Riders : il a craqué (road/morale.ts) : il fuit, ou il s'est rendu. `nerve` : doutes déjà surmontés. */
  broken?: 'flee' | 'yield';
  nerve?: number;
  /** Il mène un convoi ennemi : s'il tombe, les autres se rendent. */
  chief?: boolean;
  /** Rogue Riders : affaibli (chutes à 0 PV depuis le dernier boss) ; tombé pendant ce combat. */
  worn?: number;
  /** Chutes à 0 PV, −1 à tout chacune (data/wornOut.ts) ; celles de ce combat-ci. */
  falls?: number;
  fell?: number;
  downed?: boolean;
  /** Venu aider, le temps d'un combat. */
  helper?: boolean;
  saved?: boolean;
  /** PV du bouclier (0 si la créature n'en a pas). */
  shieldHp: number;
  shieldBroken: boolean;
  /** « taken » après l'action Se mettre à l'abri, jusqu'au prochain déplacement ou attaque. */
  cover: 'none' | 'taken';
  /**
   * Lot 8, étape 2 : discrétion face à chaque observateur (id de l'observateur → état), gagnée en
   * se Cachant, en étant Furtif ou en Évitant d'être remarqué. Absente : la vue et l'ouïe décident.
   */
  stealth?: Record<string, StealthState>;
  /**
   * Lot 8, étape 3 : escalade en cours (palissade, mur, rebord, fenêtre) : la case visée, la
   * hauteur déjà gravie et celle à gravir. La créature reste sur sa case jusqu'en haut.
   */
  climb?: { to: Pos; progressFeet: number; neededFeet: number };
  /** Lot 9 : armes tombées au sol (Désarmer, réussite critique), à ramasser sur leur case. */
  /** Lot 9 : étourdi N (Player Core p. 445) : N actions perdues au début de ses tours. */
  stunned?: number;
  /** Lot 10 : sorts dont la créature est temporairement immunisée jusqu'à la fin du combat. */
  spellImmunities?: string[];
  /** Lot 9, étape 4 : fatigué (−1 de statut à la CA et aux sauvegardes) jusqu'au repos. */
  fatigued?: boolean;
  /** Lot 9, étape 4 : drainé N : −N aux tests de Constitution, PV max − N × niveau. */
  drained?: number;
  /** Lot 9, étape 4 : condamné N : la mort vient à mourant 4 − N. */
  doomed?: number;
  /** Lot 9 : points d'héroïsme (0 à 3 ; absent : 1, la dotation de départ). */
  heroPoints?: number;
  /** Lot 9 : armes à deux mains tenues d'une seule main (après Lâcher une main). */
  oneHanded?: string[];
  dropped?: { itemId: string; pos: Pos }[];
  raging: boolean;
  rageRoundsLeft: number;
  /** Les PV temporaires de la Rage ne peuvent pas être regagnés pendant 1 minute. */
  rageTempHpUsed: boolean;
  preyId: string | null;
  /** Réglage des réactions automatiques. */
  reactions: ReactionSettings;
  // --- Lot 2b ---
  /** À terre : pris au dépourvu, −2 aux attaques, seules actions de déplacement : Se relever. */
  prone: boolean;
  /** Endormi (Sommeil) : inconscient avec des PV ; dégâts, soins ou un allié le réveillent. */
  asleep: boolean;
  /** Tour de magie Bouclier actif jusqu'au début du prochain tour du lanceur. */
  shieldSpell: boolean;
  /** Le Bouclier a bloqué : plus de Bouclier pour cette rencontre. */
  shieldSpellSpent: boolean;
  /** Emplacements de sorts, points de focalisation, lien arcanique (null si non lanceur). */
  spellcasting: SpellcastingState | null;
  /** Bénédiction lancée par cette créature (aura qui la suit), ou null. */
  bless: { radius: number; endsRound: number; sustainedRound: number } | null;
  /** Bénédiction du guérisseur : round de fin (0 = aucune). */
  healersBlessingEnds: number;
  /** Soigneurs dont la Médecine de guerre ne marche plus sur cette créature (1 jour). */
  battleMedicineFrom: string[];
  /** Dégâts persistants (Explosion caustique). */
  persistent: {
    amount: number;
    type: string;
    dice?: { count: number; sides: number };
    /** Lot 7 : saignement des chausse-trappes : −5 ft de Vitesse tant qu'il dure. */
    slowFeet?: number;
  }[];
  halflingLuckUsed: boolean;
  /** Activité d'exploration : Chercher (initiative en Perception) ou Éviter d'être remarqué (Discrétion). */
  exploration: 'search' | 'avoidNotice';
  // --- Lot 5 ---
  /** Sac : armes, armure portée, potions, objets de quête. Vide pour les ennemis. */
  inventory: ItemStack[];
  /** Armes tenues en main (identifiants d'objets du sac). Les ennemis n'en tiennent pas compte. */
  held: string[];
  // --- Lot 7 ---
  /** Poisons en cours (venin de vipère…). */
  afflictions: AfflictionState[];
  /** Empoigné (immobilisé, pris au dépourvu) ou pris dans une toile (immobilisé). */
  restraint: Restraint | null;
  /** Ombre de Grisk : un second corps, sans tour ni PV à elle (combat/heroPowers.ts). */
  shade?: boolean;
  /** Créature convoquée (sbire du lanceur), absent sinon. */
  summon?: SummonInfo;
  /** Souffle de nouveau disponible à partir de ce round (diablotins). */
  breathReadyRound?: number;
  // --- Lot 7, étape 2 : mode survie ---
  /** Ouvrage du fortin (palissade, porte, barricade, cœur) : copie du profil, pour l'affichage. */
  structure?: StructureKind;
  /** Garde du fortin : allié mené par l'IA, que les joueurs ne contrôlent pas. */
  npcAlly?: boolean;
  /** Relique « Linceul du veilleur » : ce garde s'est déjà relevé pendant la vague. */
  risen?: boolean;
  /** Relique « Premier verbe » : le prochain sort de ce tour coûte une action de moins. */
  firstWord?: boolean;
  /** Garde : l'ordre reçu en préparation (absent : à son idée). */
  guardOrder?: GuardOrder;
  /** Porte barrée : l'ennemi ne l'ouvre pas, il doit la briser. */
  barred?: boolean;
  /** Dernier ennemi de la vague : repéré par toute la défense, il fonce sur le cœur. */
  exposed?: boolean;
  /** Engin (baliste, lance-flammes) : round de son dernier tir. */
  firedRound?: number;
  /** Cette baliste a déjà eu son tir en plus (carte « Seconde salve »). */
  twice?: boolean;
  /** Un cheval sous son cavalier : une cible, mais pas de tour à lui. */
  mount?: boolean;
  /** Cavalière lancée au galop : round où son prochain coup de lance est renforcé. */
  gallop?: number;
  /** Garance sur Tocsin, ailleurs qu'en poursuite (road/saddle.ts). */
  saddle?: boolean;
  /** Monture impressionnante : round où Tocsin a déjà avancé sans qu'on le lui demande. */
  steedMoved?: number;
  /** Esquive bondissante réussie : le tour suivant peut commencer par un pas gratuit. */
  spring?: boolean;
  /** Engin déchargé : actions de recharge qui restent. */
  winding?: number;
  /** Armes à recharger (arbalète, fronde) avant le prochain tir. */
  unloaded?: string[];
  /** Sous l'effet du Cri de guerre de cette créature (commandant orque). */
  battleCryBy?: string;
  // --- Lot 7, étape 3 ---
  /** États à durée (affaibli, nauséeux, lent, immobilisé, Vitesse, armure mystique…). */
  effects?: TimedEffect[];
  /** Action de métamagie en attente (Allonge de sort, Élargissement de sort). */
  spellshape?: SpellshapeKind | null;
  /** Lot 12 : porte (ouvrage « door ») ouverte : elle ne bloque ni le passage ni la vue. */
  doorOpen?: boolean;
  /** Lot 12 : round du dernier Chant gobelin (un par tour pour l'IA). */
  songRound?: number;
  /** Lot 11 : round de la dernière composition du barde (une composition par tour). */
  compositionRound?: number;
  /**
   * Lot 11 : renfort du mode survie (personnage joué par le joueur, au niveau du magicien) :
   * identifiant du prétiré (kael, elio…).
   */
  companion?: string;
  /** Rogue Riders : il monte Tocsin (Garance, Capitaine). */
  rider?: true;
  /** Poste choisi par le joueur pour ce garde : il y revient après chaque vague. */
  post?: Pos;
  /** Renfort mort : son sac est déjà revenu au magicien. */
  bagTaken?: boolean;
  /** Baguettes déjà utilisées depuis les derniers préparatifs (fin de la vague). */
  wandsUsed?: string[];
  /** Lot 10, étape 4 : objets portés déjà utilisés pendant ce combat (une fois par combat). */
  itemUses?: string[];
  /** Lot 10, étape 3 : runes gravées sur ses armes (par identifiant d'arme) et son armure. */
  runes?: { weapons?: Record<string, WeaponRunes>; armor?: ArmorRunes };
  /** Férocité orque déjà utilisée depuis les derniers préparatifs. */
  ferocityUsed?: boolean;
  /** Incantation accélérée : une fois par jour (ici : par vague). */
  quickenedUsed?: boolean;
  /** Régénération coupée jusqu'à la fin de son prochain tour ; dernier sursaut déjà pris. */
  regenOff?: boolean;
  regenUsed?: boolean;
  /** Aura de peur : Chant funeste (barde) ou Spirale d'horreurs (magicien, à maintenir). */
  dread?: {
    spellId: string;
    label: string;
    radius: number;
    endsRound: number;
    sustainedRound?: number;
  };
  /** Blocage rapide : réaction de plus déjà dépensée depuis le début de son tour. */
  quickBlockSpent?: boolean;
  /** Riposte réflexe (bretteur 10) : la réaction en plus de ce round a servi. */
  riposteSpent?: boolean;
  /** Alchimiste : bombes à formule qui restent (absent : toutes) ; round de la bombe collante. */
  doses?: number;
  stickyRound?: number;
  /** Décompte, « Le compte exact » : ni gagne ni dépense de point d'héroïsme. */
  noFate?: boolean;
  /** Couleur choisie par le joueur (#rrggbb), pour le pion et la fiche. */
  color?: string;
}

/**
 * Lot 7, étape 3 : état à durée. Il prend fin au début du tour de `sourceId` une fois le round
 * `endsRound` atteint (« jusqu'au début de votre prochain tour » : le round suivant ; 1 minute :
 * 10 rounds), ou avec la rencontre (fin de la vague).
 */
export interface TimedEffect {
  kind:
    | 'enfeebled'
    | 'sickened'
    | 'slowed'
    | 'immobilized'
    | 'speed'
    | 'itemAc'
    | 'fortified'
    // Lot 9 : pris au dépourvu (Feinter, Désarmer raté…) et prise affaiblie (Désarmer).
    | 'offGuard'
    | 'grip'
    // Lot 9, étape 3 : maladroit (effet critique de la lance).
    | 'clumsy'
    // Lot 9, étape 4 : états du Player Core (p. 442-447) à durée.
    | 'blinded'
    | 'dazzled'
    | 'deafened'
    | 'confused'
    | 'fascinated'
    | 'quickened'
    // Lot 10, étape 1 : effets des nouveaux sorts.
    | 'heroism'
    | 'guidance'
    | 'sanctuary'
    | 'commanded'
    | 'sureStrike'
    | 'runicWeapon'
    | 'blur'
    | 'weakness'
    | 'resistance'
    // Lot 10, étape 2
    | 'invisible'
    | 'seeUnseen'
    | 'darkvision'
    // Lot 10, étape 3 : élixir de vie, antidote : bonus d'objet contre les poisons.
    | 'poisonBonus'
    // 24/12/2026 : Lien terrestre, Paralysie, Vol.
    | 'grounded'
    | 'paralyzed'
    | 'flying'
    // Frappes ensorcelées, griffes de la Forme changeante.
    | 'bespell'
    | 'claws'
    // Lot 11 : Hymne de courage (barde), Peau écailleuse (magie du sang draconique).
    | 'anthem'
    | 'scalyHide'
    // Garance sonne la charge (combat/heroPowers5.ts) : valeur = bonus aux coups.
    | 'charge'
    // Lot 12 : Chant gobelin (−1 de statut en Volonté et Perception), immunités temporaires.
    | 'goblinSong'
    | 'songImmune'
    | 'stenchImmune'
    // 26/12/2026 : Posture à bout portant.
    | 'pointBlank'
    // Posture d'effroi (maréchale, survival/paths.ts).
    | 'dreadStance'
    // Posture du tigre (moine).
    | 'tigerStance'
    // Boucliers spirituels (championne, combat/spirits.ts) : valeur = nombre de d4.
    | 'spiritShields'
    // Bretteur : panache (valeur = Vitesse en plus) et Parade extravagante.
    | 'panache'
    | 'parry';
  /** Valeur (affaibli 1, −10 ft de Vitesse, +1 à la CA…). */
  value: number;
  /** Nom de l'effet, pour la fiche et le journal. */
  label: string;
  sourceId?: string;
  endsRound?: number;
  /** Lent tant que la créature reste nauséeuse (Corps chamboulé). */
  whileSickened?: boolean;
  /** DD pour s'en défaire (nauséeux : vomir ; immobilisé : S'échapper). */
  dc?: number;
  /** Lot 9 : pris au dépourvu seulement face à cette créature. */
  vs?: string;
  /** Lot 9 : seulement contre les attaques au corps à corps. */
  meleeOnly?: boolean;
  /** Lot 9 : l'effet cesse après tant d'attaques (Feinter réussi : la prochaine). */
  uses?: number;
  /** Lot 9 : objet concerné (prise affaiblie sur cette arme). */
  itemId?: string;
  /** Lot 9 : prend fin à la fin du tour de la source (et non au début). */
  atTurnEnd?: boolean;
  /** Lot 10 : type de dégâts d'une faiblesse ou d'une résistance. */
  damageType?: string;
  /** Lot 10 : Sanctuaire : round où chaque attaquant a réussi son jet (il peut attaquer). */
  passes?: Record<string, number>;
  /** Lot 10 : Sanctuaire : round jusqu'auquel chaque attaquant ne peut plus attaquer. */
  bars?: Record<string, number>;
  /** Lot 10, étape 2 : effet d'un sort (contre-action) : sort et rang de contre-action. */
  spellId?: string;
  spellRank?: number;
  /** Nouveau jet de Volonté à la fin de chacun de ses tours : y met fin, ou l'écourte. */
  saveEnds?: 'end' | 'shorten';
}

/** Lot 7 : affliction en cours (poison) : stade atteint et rounds restants. */
export interface AfflictionState {
  id: string;
  stage: number;
  roundsLeft: number;
  /** Lot 7, étape 3 : DD propre à cette exposition (venin d'un sort : DD du lanceur). */
  dc?: number;
}

/** Lot 7 : entrave dont on se libère avec l'action S'échapper. */
export interface Restraint {
  /** Lot 9 : entravé (restrained), par une Saisie critique. */
  kind: 'grabbed' | 'restrained' | 'webbed';
  /** Créature qui empoigne (null pour une toile). */
  by: string | null;
  /** DD pour s'échapper. */
  dc: number;
  /** Empoignade : prend fin à la fin du prochain tour de cette créature (le lanceur d'un sbire). */
  endsAfterTurnOf: string | null;
  /** Ce tour-là a-t-il commencé ? (l'empoignade tient jusqu'à la fin de ce tour) */
  turnStarted: boolean;
}

/** Lot 7 : créature convoquée par un sort (trait summoned : sbire du lanceur). */
export interface SummonInfo {
  casterId: string;
  spellId: string;
  rank: number;
  /** Round à partir duquel le sort ne peut plus être maintenu (1 minute). */
  endsRound: number;
  /** Dernier round où le sort a été lancé ou maintenu. */
  sustainedRound: number;
}

/** Lot 5 : une pile d'objets identiques. */
export interface ItemStack {
  itemId: string;
  qty: number;
}

/** Lot 5 : personnage non joueur. Son profil (nom, dialogue, boutique) est dans content/npcs.ts. */
export interface NpcState {
  id: string;
  mapId: string;
  pos: Pos;
  facing: Facing;
  /** Marchandises encore en vente (marchands seulement). */
  stock: ItemStack[];
}

/** Lot 5 : coffre ou caisse posé sur la carte, ou tas de butin laissé par un groupe vaincu. */
export interface ContainerState {
  id: string;
  name: string;
  kind: 'coffre' | 'caisse' | 'butin';
  mapId: string;
  pos: Pos;
  items: ItemStack[];
  /** Pièces de cuivre. */
  money: number;
}

export interface QuestState {
  /** Étape courante (clé de QUESTS[id].stages). */
  stage: string;
  status: 'active' | 'reussie' | 'echouee';
  /** Étapes déjà atteintes, dans l'ordre (pour le journal). */
  history: string[];
}

export interface DialogueLine {
  /** pnj : réplique ; heros : réponse choisie ; narration : récit ; info : jet, objet ou or reçu. */
  kind: 'pnj' | 'heros' | 'narration' | 'info';
  text: string;
}

/** Conversation en cours (une seule à la fois dans la partie). */
export interface DialogueState {
  npcId: string;
  /** Héros qui parle : seul son joueur choisit les répliques. */
  speakerId: string;
  /** Tout ce qui a été dit depuis le début de la conversation. */
  lines: DialogueLine[];
  choices: { index: number; text: string }[];
  /** Plus rien à dire : il ne reste qu'à partir. */
  ended: boolean;
  /** Boutique ouverte (marchand). */
  shop: boolean;
}

export interface ReactionSettings {
  reactiveStrike: boolean;
  shieldBlock: boolean;
  reactiveShield: boolean;
  nimbleDodge: boolean;
  /** Lot 9 : proposer de dépenser un point d'héroïsme après un jet raté (absent : oui). */
  heroPoint?: boolean;
  /** Lot 10 : proposer le Contresort quand un ennemi lance un sort préparé (absent : oui). */
  counterspell?: boolean;
  /** Lot 10, étape 4 : bracelets de déviation des projectiles (absent : oui). */
  missileDeflection?: boolean;
  /** Lot 11 : Contre-représentation du barde (absent : oui). */
  counterPerformance?: boolean;
  /** Dons du 24/12/2026 (absents : oui). */
  energyAbsorption?: boolean;
  cleave?: boolean;
  opportuneBackstab?: boolean;
}

/** Réactions en direct : question posée au joueur du héros qui peut réagir. */
export interface ReactionQuestion {
  creatureId: string;
  /** L'autre combattant en cause (celui qui attaque, bouge ou lance le sort). */
  otherId?: string;
  reaction: keyof ReactionSettings;
  /** « Blocage au bouclier » */
  title: string;
  /** Ce qui déclenche la réaction et son effet. */
  text: string;
  /** Ce que cette même action a déjà fait (premier tir, dégâts…). */
  before?: string;
  /** Réponse si le joueur ne répond pas à temps : la case cochée sur la fiche. */
  defaultYes: boolean;
}

/**
 * Intention en attente d'une réponse. Les règles sont rejouées depuis `before` avec les réponses
 * déjà données : mêmes dés, même résultat jusqu'à la décision suivante.
 */
export interface PendingReaction {
  intent: Intent;
  answers: boolean[];
  question: ReactionQuestion;
  before: GameState;
}

export interface SpellSlot {
  spellId: string;
  kind: 'normal' | 'curriculum' | 'font';
  /** Lot 7 : rang de l'emplacement (un sort de rang inférieur y est intensifié). */
  rank: number;
  used: boolean;
}

export interface SpellcastingState {
  slots: SpellSlot[];
  focusPoints: number;
  /** Drainer l'objet lié déjà utilisé aujourd'hui. */
  bondUsed: boolean;
  /** Conservation du lien : un second drain, pour un sort de ce rang au plus. */
  bondExtra?: { maxRank: number; endsRound: number };
}

/** Zone persistante posée par un sort (Graisse). */
/** Métamagies prêtes pour le prochain sort. */
export type SpellshapeKind =
  'reach' | 'widen' | 'quicken' | 'overwhelm' | 'ablate' | 'arrival' | 'bond';

export interface Zone {
  id: string;
  /** Lot 10, étape 2 : ténèbres (sort Ténèbres). */
  kind:
    | 'grease'
    | 'darkness'
    // 24/12/2026 (combat/zones.ts)
    | 'mist'
    | 'web'
    | 'thorns'
    | 'fire'
    | 'flame'
    | 'snow'
    | 'cloud'
    | 'spirits';
  spellId?: string;
  /** Dégâts de la zone (et seconds dégâts, d'un autre type). */
  damage?: { count: number; sides: number; type: string };
  extraDamage?: { count: number; sides: number; type: string };
  /** Case qui la désigne, pour une zone qui se déplace. */
  center?: Pos;
  /** Sort maintenu : dernier round où il l'a été. */
  sustainedRound?: number;
  mapId: string;
  cells: Pos[];
  dc: number;
  casterId: string;
  endsRound: number;
  /** Lot 10, étape 2 : rang du sort (contre-action) ; Graisse : 1. */
  rank?: number;
}

export interface CombatState {
  group: string;
  round: number;
  /** Ordre d'initiative courant (ids). */
  order: string[];
  initiative: Record<string, number>;
  activeId: string;
  actionsLeft: number;
  /** Grisk a déjà déplacé son ombre ce tour-ci. */
  shadeMoved?: boolean;
  /** La Couturière : ses fils, chacun avec les ennemis qu'il tient. */
  threads?: string[][];
  /** Cendre : combien de fois le cœur a battu ce tour ; le Locataire a passé la main ce tour. */
  beats?: number;
  soulMoved?: boolean;
  /** Décompte : round où un ennemi a déjà joué son plus mauvais dé. */
  misled?: number;
  /** Pas elfique : le prochain pas est gratuit pour cette créature. */
  freeStep?: string | null;
  attacksThisTurn: number;
  /** Cibles déjà attaquées ce tour (trait balayage). */
  targetsAttackedThisTurn: string[];
  /** Parité des diagonales du tour en cours. */
  diagonalParity: 0 | 1;
  reactionAvailable: Record<string, boolean>;
  precisionUsedThisRound: Record<string, boolean>;
  /** Cible -> auteurs contre lesquels elle est immunisée (Démoraliser). */
  demoralizeImmune: Record<string, string[]>;
  outcome: null | 'defeat';
  /** Une action de déluge (flourish) déjà utilisée ce tour. */
  flourishUsed: boolean;
  /** Le bretteur a porté sa botte : plus d'attaque jusqu'à la fin de son tour. */
  finisherDone?: boolean;
  /** Créatures qui ont déjà commencé un tour (Attaque surprise du round 1). */
  acted: string[];
  /**
   * Lot 7 : un sbire agit pendant le tour de son lanceur (2 actions). Le tour du lanceur est
   * suspendu, puis repris avec ce qui lui restait.
   */
  minion: MinionTurn | null;
  /** Lot 7 : dernière Frappe réussie (renversement, empoignade juste après). */
  lastStrike: { attackerId: string; targetId: string; effects: string[] } | null;
  /** Compétence utilisée pour l'initiative de chacun. */
  initiativeSkill: Record<string, 'perception' | 'stealth'>;
  /**
   * Lot 9 : Retarder (Player Core p. 416). Chacun a quitté l'ordre d'initiative et reviendra à la
   * fin du tour de `afterId` (sa case de l'ordre reste réservée tant qu'il n'est pas revenu).
   */
  delayed?: { id: string; afterId: string }[];
  /** Lot 9 : le combattant actif n'a encore rien fait ce tour-ci (Retarder reste possible). */
  turnFresh?: boolean;
  /** Lot 9, étape 3 : attaques du tour par arme (trait puissante). */
  weaponAttacks?: Record<string, number>;
  /** Lot 9, étape 3 : armes qui ont raté ce tour-ci (trait revers). */
  missedWith?: string[];
  /** Lot 9, étape 4 : actions d'accéléré restantes ce tour (Frapper ou Marcher seulement). */
  quickenedLeft?: number;
  /** Challenger : actions prises par le boss entre les tours, et le round où il les a prises. */
  interlude?: { round: number; used: number };
}

/** Lot 7 : activation d'un sbire : ce qu'il faut rendre au lanceur ensuite. */
export interface MinionTurn {
  id: string;
  casterId: string;
  resume: {
    actionsLeft: number;
    attacksThisTurn: number;
    targetsAttackedThisTurn: string[];
    diagonalParity: 0 | 1;
    flourishUsed: boolean;
  };
}

export interface LogEntry {
  kind: 'info' | 'roll' | 'damage' | 'reaction' | 'ai' | 'turn';
  text: string;
}

/**
 * État de partie. Entièrement sérialisable : JSON.stringify puis JSON.parse le
 * restituent à l'identique (pas de classes, pas de Map).
 */
export interface GameState {
  rev: number;
  mapId: string;
  creatures: Creature[];
  selectedIds: string[];
  /** État du générateur pseudo-aléatoire (entier 32 bits non signé). */
  rng: number;
  /** Graine de départ, affichée pour pouvoir rejouer une partie. */
  seed: number;
  combat: CombatState | null;
  /** Zones persistantes (Graisse), vidées à la fin du combat. */
  zones: Zone[];
  log: LogEntry[];
  // --- Lot 5 ---
  /** Bourse commune du groupe, en pièces de cuivre. */
  money: number;
  npcs: NpcState[];
  containers: ContainerState[];
  quests: Record<string, QuestState>;
  /** Faits marquants (groupe vaincu, objet trouvé…), lus par les dialogues et les quêtes. */
  flags: string[];
  /** État du récit ink (variables, nombre de visites) sérialisé, ou null avant la 1re conversation. */
  story: string | null;
  dialogue: DialogueState | null;
  // --- Réactions en direct ---
  /** Demander aux joueurs avant chaque réaction de leurs héros (sinon : cases de la fiche). */
  askReactions: boolean;
  pendingReaction: PendingReaction | null;
  // --- Lot 7, étape 2 ---
  /** Mode survie : la run en cours (absent dans la campagne). */
  survival?: SurvivalState | null;
  /** Pièges posés sur les cartes (chausse-trappes). */
  traps?: Trap[];
  /** Rogue Riders : la poursuite en cours. */
  road?: RoadState | null;
  /** Lot 7, étape 3 : profils propres à cette partie (le magicien créé par le joueur). */
  customTemplates?: Record<string, CreatureTemplate>;
  /** Lot 8 : lumières des sorts (Lumière), posées sur une case ou attachées à une créature. */
  lights?: SpellLight[];
  /** Se souvenir : sortes de créatures dont on connaît les défenses ; échecs de chaque héros. */
  lore?: {
    known: string[];
    failed: Record<string, string[]>;
    /** Challenger : fausse faiblesse retenue après un échec critique, par sorte de créature. */
    wrong?: Record<string, { type: string; value: number }>;
  };
}

/** Lot 8 : orbe du sort Lumière (Player Core p. 340). */
export interface SpellLight {
  id: string;
  casterId: string;
  mapId: string;
  pos: Pos;
  /** Créature qui porte la lumière (elle la suit), ou absent : fixe sur sa case. */
  attachedTo?: string;
  brightFeet: number;
}

/** Réglages d'une run (le jour et la brume seulement à ciel ouvert). */
export interface SurvivalSettings {
  light: 'night' | 'day';
  /** Brume : au-delà de 30 ft, tout est masqué. */
  fog: boolean;
  /** Fortifications en ruine : un ouvrage sur trois manque au départ. */
  ruined: boolean;
  /** Mode Challenger (survival/challenger.ts) ; jamais dans le défi du jour. */
  challenger?: boolean;
  /** Palier du mode Challenger (survival/tiers.ts) ; absent : 1. */
  tier?: number;
}

/** Ce que le joueur construit avec ses points, entre les vagues. */
export type WorkKind =
  | 'barricade'
  | 'palisade'
  | 'brazier'
  | 'caltrops'
  | 'ballista'
  | 'oil'
  | 'portcullis'
  | 'pit'
  | 'net'
  | 'barrel'
  | 'standard'
  | 'shelf';

/** Lot 7 : run du mode survie (défendre le fortin contre 10 vagues). */
/** Ce qui blesse à la place des défenseurs, compté dans le bilan de la vague. */
/** Métiers d'un garde (survival/drill.ts). */
export type GuardSpec = 'bouclier' | 'hallebarde' | 'archer';

/** Ordre d'un garde : tenir son poste, servir la baliste, charger. */
export type GuardOrder = 'hold' | 'crew' | 'charge';

export type TollSource = 'pit' | 'caltrops' | 'barrel' | 'oil' | 'ballista' | 'lever';

/** Le jet d'un événement. */
export interface EventRoll {
  heroId: string;
  check: EventCheck;
  natural: number;
  bonus: number;
  dc: number;
  /** Dénouement de chacune des 20 faces : celle du jet donne le degré. */
  faces: EventDegree[];
  /** Premier jet, quand celui-ci est une relance. */
  first?: number;
  /** Déjà montré par la roue : le héros a gardé son jet raté. */
  kept?: boolean;
}

/** Chiffres de toute la run : qui a frappé, le meilleur coup, les vagues traversées. */
export interface RunStats {
  /** Dégâts et ennemis abattus, par combattant (« gardes » et « ouvrages » regroupés). */
  by: Record<string, { name: string; damage: number; kills: number }>;
  best?: { name: string; amount: number; target: string; wave: number };
  waves: {
    wave: number;
    name: string;
    place?: string;
    danger?: number;
    boss?: boolean;
    heart: number;
  }[];
}

export interface SurvivalState {
  /** Carte de la run (absente des runs d'avant les nouvelles cartes : le fortin). */
  mapId?: SurvivalMapId;
  /** Réglages choisis avant la run. */
  settings?: SurvivalSettings;
  /** Construction : points restants, et ouvrages posés par le joueur (ids de créatures). */
  works?: {
    points: number;
    placed: string[];
    /** Portes doublées d'une herse, avec leur profil et leur nom d'origine. */
    herses?: { id: string; templateId: string; name: string }[];
  };
  /** Étape E : date du défi du jour (« 2026-12-22 »), absente d'une run ordinaire. */
  daily?: string;
  /** Les 10 vagues ont été repoussées (reste vrai si l'on continue et que l'on tombe). */
  victory?: boolean;
  /** On a continué après la victoire : deuxième moitié (vagues 11 à 20), puis mode sans fin. */
  endless?: boolean;
  /** La vague 20 a été repoussée : seconde victoire. */
  triumph?: boolean;
  /** Malédictions prises (une même peut revenir), et les trois au choix, ou null. */
  curses?: string[];
  curseOffer?: string[] | null;
  /** La pièce de maître du moment, et la place de renfort achetée. */
  prize?: Prize | null;
  extraCrew?: number;
  /** Vague en cours (combat) ou dernière vague repoussée (préparation) ; 0 avant la première. */
  wave: number;
  /**
   * setup : création du magicien (étape 3) ; prep : entre deux vagues ; fight : vague en cours ;
   * won : 10 vagues repoussées ; lost : perdu.
   */
  phase: 'setup' | 'prep' | 'fight' | 'won' | 'lost';
  // --- Lot 7, étape 3 (absents des runs commencées à l'étape 2) ---
  /** Le magicien tel que le joueur l'a créé (le profil se recalcule à chaque niveau). */
  hero?: HeroSpec;
  /** Héros : cartes proposées à la montée de niveau d'un combattant. */
  levelTraits?: string[];
  /** Ost : serments à recevoir, et les trois au choix. */
  oathDue?: number;
  oathOffer?: string[] | null;
  /** Gardes morts pendant la vague ; premier garde déjà relevé ; retours de Vesper ; coup épargné. */
  fallen?: number;
  roseUp?: boolean;
  returns?: number;
  /** Ce que l'on ne crie qu'une fois par combat. */
  cried?: string[];
  /** Tropiqueur : rounds où il a fait son moulinet, pendant ce combat. */
  lit?: number[];
  /** Garance : charges sonnées pendant ce combat. */
  horn?: number;
  /** Rogue Riders, Cendre : l'éclat qu'elle porte (le cœur de la partie, lui, est Grand-Mère). */
  emberId?: string;
  spared?: boolean;
  /** La Couturière : le premier fil de la vague est déjà cousu. */
  sewn?: boolean;
  /** Décompte : sa main, le dé qu'il a choisi, et ses rejets de main de la vague. */
  hand?: number[];
  handPick?: number;
  handThrows?: number;
  /** Cendre : son Dernier battement a servi. */
  lastBeat?: boolean;
  /**
   * Le Locataire : l'âme du premier round, le round où la dernière a pris la suite, celle qu'un
   * critique a réveillée (elle reste), les Frappes de Mouche qui prennent au dépourvu, les sorts et
   * les armes en main de ceux qui dorment, le quatrième locataire déjà venu.
   */
  soulFirst?: 0 | 1 | 2;
  soulRound?: number;
  soulStay?: boolean;
  soulEdge?: number;
  soulSpells?: SpellcastingState | null;
  soulHeld?: Partial<Record<number, string[]>>;
  fourth?: boolean;
  /** Ismérie : prédictions de la prochaine vague (ou de celle en cours). */
  omen?: { offer: string[]; chosen: string | null; silent?: boolean; redrawn?: boolean };
  /** Ce que la dernière prédiction a donné ; juste (Rumeur, Silence) ; Parjure déjà servi. */
  omenNote?: { text: string; right: boolean; lines: string[] };
  omenRight?: boolean;
  perjured?: boolean;
  /** Vesper : sa prochaine action de plus (Dernier mot). */
  lastWord?: boolean;
  /** Réponse à la question du héros, après la victoire. */
  heroAnswer?: VariantId;
  /** Niveau actuel du magicien (3 à 5). */
  level?: number;
  /** Niveau atteint, en attente des choix du joueur (dons, sorts). */
  pendingLevel?: number | null;
  /** Récompenses proposées après la vague (on en garde une), ou null. */
  offer?: Reward[] | null;
  /** Relances des cartes déjà payées pour cette vague. */
  offerRolls?: number;
  /** Étal du moment : les articles tirés, celui en promotion, les relances payées. */
  market?: { ids: string[]; promo: string | null; rolls: number };
  /** Améliorations d'ouvrages et reliques mineures (survival/cards.ts). */
  upgrades?: string[];
  minors?: string[];
  /** Contrat à tenir pendant la prochaine vague, et ce qu'il a donné à la dernière. */
  contract?: { id: string; prize: Reward };
  contractNote?: string;
  /** Ce que la vague en cours a coûté (contrats). */
  tally?: {
    heartLost: number;
    guardsLost: number;
    mageKills: number;
    rounds: number;
    /** PV perdus par le héros ; ouvrages détruits (prédictions d'Ismérie). */
    heroHurt?: number;
    broken?: number;
    by?: RunStats['by'];
    /** Le plus gros coup des vôtres. */
    best?: { name: string; amount: number; target: string };
  };
  /** Toute la run, pour l'écran de fin. */
  stats?: RunStats;
  /** Relique « Métronome » : sorts préparés lancés pendant la vague. */
  beat?: number;
  /** Boss vaincu (ou relique gagnée à quatre reliques) : ce qu'on propose, ou null. */
  relicOffer?: Reward[] | null;
  /** D'où vient l'offre de reliques, quand ce n'est pas un boss. */
  relicWhy?: string;
  /** Menaces proposées pour la prochaine vague (null : la vague d'origine), et celle choisie. */
  threats?: Threat[] | null;
  nextThreat?: number | null;
  /** Menace de la vague en cours (ou de la dernière). */
  threat?: Threat | null;
  /** Étape B : reliques gagnées, et leurs usages « une fois par vague ». */
  relics?: string[];
  phenixUsed?: boolean;
  grimoireUsed?: boolean;
  /** Événement en attente d'un choix, texte du dernier dénouement, événements déjà vus. */
  eventId?: string | null;
  /** Ce que l'événement peut donner, tiré d'avance pour être montré avant le choix. */
  eventGifts?: {
    relic?: Reward;
    permanent?: Reward;
    rune?: Reward;
    scrolls?: Reward;
    /** Étal du marchand ambulant (prix en cuivre). */
    wares?: { reward: Reward; price: number; sold?: boolean }[];
  } | null;
  eventNote?: {
    title: string;
    text: string;
    got: string[];
    /** Ce qui a mal tourné. */
    lost?: string[];
    /** Le jet, pour la roue. */
    roll?: EventRoll;
  } | null;
  /** Jet raté que le héros peut encore relancer (1 point d'héroïsme) : le choix attend. */
  eventRoll?: { index: number; roll: EventRoll } | null;
  eventsSeen?: string[];
  /** Suites en attente (ids d'événements) : la première passe à la prochaine sortie. */
  eventNext?: string[];
  /** Traces de plusieurs vagues laissées par les événements (survival/scars.ts). */
  scars?: Scar[];
  /** Effets de la prochaine vague (puis de la vague en cours). */
  boons?: BoonId[];
  /** Étape C : boss annoncé pour la prochaine vague (null : pas de boss). */
  nextBoss?: string | null;
  /** Carte de route : la région en cours (absente des runs d'avant le 25/12/2026). */
  region?: Region;
  /** Trésors légendaires réunis. */
  legends?: LegendId[];
  /** Le prochain renfort acheté est à moitié prix. */
  voucher?: boolean;
  /** Formations de gardes déjà payées : chacune renchérit la suivante. */
  drilled?: number;
  /** Côtés d'arrivée, tirés d'avance : tous dans l'ordre pour la prochaine vague, puis les siens. */
  nextSides?: string[];
  sides?: string[];
  /** Boss de la vague en cours : phase déjà passée, zone annoncée (cases à éviter). */
  boss?: {
    id: string;
    creatureId: string;
    enraged: boolean;
    omen: { x: number; y: number }[] | null;
    /** Ennemis déjà relevés par le Fossoyeur (une seule fois chacun). */
    raised?: string[];
  } | null;
  /** Étape D : échelles restantes et dressées (ids d'ouvrages), rochers en l'air. */
  siege?: {
    ladders: number;
    placed?: string[];
    shots?: { engineId: string; cells: { x: number; y: number }[] }[];
  } | null;
  /** Feux de la carte éteints par un boss jusqu'à la fin de la vague. */
  doused?: boolean;
  /** Pactes proposés (null : rien à décider), et pactes acceptés depuis le début. */
  pactOffer?: PactOffer[] | null;
  pacts?: string[];
  /** Dégâts des pièges et engins pendant la vague en cours, par genre. */
  toll?: Partial<Record<TollSource, { damage: number; kills: number }>>;
  /** Bilan de la dernière vague repoussée : butin, or, et ce que les défenses ont fait. */
  report?: {
    wave: number;
    gold: number;
    loot: { id: string; qty: number }[];
    /** Renforts tombés dont le sac est revenu à l'intendance. */
    bags: string[];
    toll: Partial<Record<TollSource, { damage: number; kills: number }>>;
    /** Dégâts de la vague par combattant, et ce qu'elle a coûté. */
    by?: RunStats['by'];
    heartLost?: number;
    guardsLost?: number;
    pieces?: number;
  };
  /** Pièges achetés, pas encore posés. */
  stock?: { caltrops: number };
  /** Héros de la run (le magicien). */
  heroId: string;
  /** Cœur du fortin. */
  heartId: string;
  /** Ennemis vaincus depuis le début de la run. */
  kills: number;
  /** Total des XP des ennemis vaincus (score provisoire, avant le tableau de l'étape 4). */
  xp: number;
  /** Pourquoi la run est perdue. */
  lostReason: string | null;
}

/** Lot 7 : piège posé sur une case (chausse-trappes, Player Core p. 287). */
export interface Trap {
  id: string;
  kind: 'caltrops' | 'pit' | 'net';
  /** Fosse à pieux ou filet déjà déclenché : il resservira à la prochaine vague. */
  spent?: boolean;
  mapId: string;
  pos: Pos;
}

export type Intent =
  /** Exploration. `path` commence par la position actuelle du personnage. */
  | { type: 'move'; characterId: string; path: Pos[] }
  | { type: 'select'; characterIds: string[] }
  | { type: 'setReactions'; creatureId: string; reactions: Partial<ReactionSettings> }
  | { type: 'setPrepared'; creatureId: string; prepared: string[] }
  | { type: 'setExploration'; creatureId: string; activity: 'search' | 'avoidNotice' }
  // Combat
  | { type: 'engage'; targetId: string }
  | { type: 'stride'; creatureId: string; path: Pos[] }
  | { type: 'step'; creatureId: string; to: Pos }
  | {
      type: 'strike';
      creatureId: string;
      targetId: string;
      weaponId: string;
      /** Lot 9, étape 3 : lancer l'arme (trait lancer) au lieu de frapper au contact. */
      thrown?: boolean;
    }
  | { type: 'strikeCell'; creatureId: string; weaponId: string; cell: Pos }
  | { type: 'raiseShield'; creatureId: string }
  /** Moine : deux Frappes à mains nues (1 action) ; Entaille du tigre (2 actions). */
  | { type: 'flurryOfBlows'; creatureId: string; targetId: string }
  | { type: 'tigerSlash'; creatureId: string; targetId: string }
  /** Bretteur : une botte (1 action, dépense le panache) ; Parade extravagante (1 action). */
  | {
      type: 'finisher';
      creatureId: string;
      targetId: string;
      kind: 'confident' | 'impaling' | 'bleeding';
    }
  | { type: 'extravagantParry'; creatureId: string }
  | { type: 'takeCover'; creatureId: string }
  | { type: 'demoralize'; creatureId: string; targetId: string }
  | { type: 'rage'; creatureId: string }
  | { type: 'huntPrey'; creatureId: string; targetId: string }
  // Lot 2b
  | {
      type: 'castSpell';
      creatureId: string;
      /** Mur : tourné d'un quart de tour. */
      turned?: boolean;
      spellId: string;
      actions: number;
      /** Cibles (sorts à cible), dans l'ordre choisi. */
      targetIds?: string[];
      /** Case visée : coin nord de l'explosion, case de direction du cône. */
      point?: Pos;
      /** Lot 7 : rang de l'emplacement dépensé (sinon le plus bas qui contient ce sort). */
      rank?: number;
      /** Lot 7 : profil de la créature convoquée (sorts de convocation). */
      summonId?: string;
      /** Lot 7, étape 3 : lancé depuis un parchemin ou une baguette du sac (identifiant d'objet). */
      itemId?: string;
      /** Lot 10 : type d'énergie choisi (Résistance aux énergies). */
      energy?: string;
      /** Lot 11 : Composition persistante (action gratuite du barde) avant l'Hymne de courage. */
      lingering?: boolean;
    }
  /** Maintenir un sort (Bénédiction, ou une convocation : `summonId` = la créature). */
  | { type: 'sustain'; creatureId: string; spellId: string; summonId?: string }
  /** Lot 7 : renversement ou empoignade juste après une Frappe réussie (1 action). */
  | { type: 'followUp'; creatureId: string; kind: 'knockdown' | 'grab' }
  /** Lot 7 : s'échapper d'une empoignade ou d'une toile (1 action). */
  | { type: 'escape'; creatureId: string }
  /** Lot 7 : souffle d'un diablotin (2 actions, cône vers la case visée). */
  | { type: 'breath'; creatureId: string; point: Pos }
  /** Lot 7 : le sbire rend la main à son lanceur avant d'avoir tout dépensé. */
  | { type: 'endMinion'; creatureId: string }
  /** Lot 7 : Cri de guerre du commandant orque (1 action). */
  | { type: 'battleCry'; creatureId: string }
  /** Lot 7 (survie) : lancer la vague suivante. */
  | { type: 'nextWave' }
  /** Lot 7, étape 3 : vomir pour se remettre de l'état nauséeux (1 action). */
  | { type: 'retch'; creatureId: string }
  /** Lot 7, étape 3 : métamagie (1 action) : Allonge de sort ou Élargissement de sort. */
  | { type: 'spellshape'; creatureId: string; kind: SpellshapeKind }
  /** Défaire la métamagie qu'on vient de préparer : l'action revient. */
  | { type: 'undoSpellshape'; creatureId: string }
  /** Lot 9 : Croc-en-jambe, Saisir, Pousser, Désarmer (Athlétisme ; attaque). */
  | {
      type: 'maneuver';
      creatureId: string;
      kind: ManeuverKind;
      targetId: string;
      /** Arme dotée du trait de la manœuvre (sinon : une main libre). */
      weaponId?: string;
      /** Pousser : suivre la cible (Marcher de la même distance). */
      follow?: boolean;
      /** Repositionner : la case visée (à 10 ft au plus, à portée de bras). */
      to?: Pos;
      /** Assurance (don de compétence) : pas de jet, 10 + maîtrise. */
      assured?: boolean;
    }
  /** Traverser la case d'un ennemi (Acrobaties contre Réflexes). */
  | { type: 'tumble'; creatureId: string; to: Pos }
  /** Lot 9 : Feinter (Duperie contre Perception). */
  | { type: 'feint'; creatureId: string; targetId: string }
  /** Se souvenir : ce que le héros sait des défenses de cette créature. */
  | { type: 'recall'; creatureId: string; targetId: string }
  /** Lot 9 : ramasser une arme tombée sur sa case (Interagir). */
  | { type: 'pickUp'; creatureId: string; itemId: string }
  /** Lot 8, étape 3 : Escalader (Athlétisme) vers une case au-delà d'une palissade ou d'un mur. */
  | { type: 'climb'; creatureId: string; to: Pos }
  /** Lot 12 : Vents affamés de la harpie (2 actions). */
  | { type: 'hungryWinds'; creatureId: string; targetId: string }
  /** Lot 12 : Chant gobelin (1 action, jusqu'à deux ennemis à 30 ft). */
  | { type: 'goblinSong'; creatureId: string; targetIds: string[] }
  /** Lot 12 : ouvrir ou fermer une porte (Interagir, 1 action en combat, à côté de la porte). */
  | { type: 'door'; creatureId: string; doorId: string }
  | { type: 'barDoor'; creatureId: string; doorId: string }
  /** Lot 8, étape 2 : Chercher (explosion de 15 ft centrée sur une case en vue). */
  | { type: 'seek'; creatureId: string; point: Pos }
  /** Lot 8, étape 2 : Se cacher (abri ou camouflage requis). */
  | { type: 'hide'; creatureId: string }
  /** Lot 8, étape 2 : Être furtif (Marcher à la moitié de sa Vitesse, sans être vu). */
  | { type: 'sneak'; creatureId: string; path: Pos[] }
  /** Lot 7, étape 3 (survie) : création du magicien avant la run. */
  | {
      type: 'configureHero';
      spec: HeroSpec;
      prepared: string[];
      /** Carte et réglages de la run (absents : le fortin, la nuit). */
      mapId?: SurvivalMapId;
      settings?: SurvivalSettings;
    }
  /** Construction (survie, entre les vagues) : poser un ouvrage, ou reprendre un de ceux posés. */
  | { type: 'buildWork'; kind: WorkKind; pos: Pos }
  | { type: 'removeWork'; pos: Pos }
  /** Couper un pont depuis le côté défendu (2 actions, Interagir). */
  | { type: 'cutBridge'; creatureId: string; bridgeId: string }
  // Rogue Riders
  /** Équipage : les recrues qui montent à bord. */
  | { type: 'roadCrew'; companions: string[] }
  /** Le premier Rider, puis le bonus qu'il propose. */
  | { type: 'roadFirst'; companion: string }
  | { type: 'roadStart'; index: number }
  /** Qui tient les rênes : un pilote recruté contre des pièces. */
  | { type: 'roadPilot'; pilot: string }
  /** En route : Monseigneur Midi se présente. */
  | { type: 'roadDepart' }
  | { type: 'roadAnswer'; answer: RoadAnswer; heroId?: string; tongue?: RoadTongue }
  /** Rogue Riders : une affaire à la halte, ou repartir. */
  | { type: 'roadHalt'; act: HaltAct }
  /** La nuit a rattrapé le convoi : l'affronter, ou lui laisser un wagon. */
  | { type: 'roadNight'; answer: 'face' | 'drop' }
  /** Avant de choisir son héros : le convoi de départ, et le degré. */
  | {
      type: 'roadSetup';
      wagons?: readonly WagonKind[];
      degree: number;
      locked?: readonly UnlockId[];
      /** Riders ouverts à ce joueur ; absent : tous. */
      riders?: readonly string[];
    }
  /** Appeler une créature libérée (1 action), une fois par combat. */
  | { type: 'callBeast'; creatureId: string; beast: BeastId; targetId?: string }
  /** Chacun est à sa place : on y va. */
  | { type: 'roadSalvo' }
  /** Se lancer du tremplin (2 actions) ou le long du filin (1 action) ; tirer le harpon. */
  | { type: 'launch'; creatureId: string; how: 'ramp' | 'line'; to: Pos }
  | { type: 'shootLine'; creatureId: string; vehicleId: string }
  /** Votre char : le mettre à la route, le conduire, le hisser. */
  | {
      type: 'steer';
      creatureId: string;
      order: SteerOrder;
      side?: RoadSide;
      slot?: number;
      lane?: RoadLane;
      vehicleId?: string;
    }
  /** Devant une rencontre à l'arrêt : ce que l'on décide. */
  | { type: 'roadApproach'; choice: string; heroId?: string }
  /** À pied, et les passagers. */
  | { type: 'roadWalk'; act: WalkAct }
  /** En chemin : un choix, ou reprendre la route. */
  | { type: 'roadEvent'; option?: string; who?: string }
  /** Jet hors combat raté : dépenser un point d'héroïsme pour relancer, ou s'y tenir. */
  | { type: 'roadFate'; reroll: boolean }
  /** Combat gagné sur la Route : la récompense choisie parmi trois. */
  | { type: 'roadPrize'; index: number }
  /** Le sort de ceux qui se sont rendus. */
  | { type: 'roadMercy'; choice: MercyId }
  /** Rogue Riders : ce que l'on répond à un Rider venu parler. */
  | { type: 'roadRider'; option: string }
  /** Décrocher un wagon et tout ce qui le suit, piégé ou non. */
  | { type: 'uncouple'; creatureId: string; vehicleId: string; rig?: boolean }
  /** Se servir de la Forge (un wagon), de la Citerne (une Mèche) ou de la Cage. */
  | { type: 'wagonAct'; creatureId: string; wagon: WorkingWagon; targetId?: string }
  /** Aux rênes de Grand-Mère. */
  | { type: 'drive'; creatureId: string; order: RoadOrder; side?: RoadSide }
  | { type: 'cutHook'; creatureId: string; vehicleId: string }
  /** À l'arrêt : travailler, dégager, prendre ; repartir. */
  | { type: 'siteAct'; creatureId: string; act: SiteAct }
  | { type: 'rollAway'; creatureId: string }
  /** Se jeter à terre. */
  | { type: 'dropProne'; creatureId: string }
  /** Mèche : s'allumer en visant une case, puis sauter. */
  | { type: 'lightFuse'; creatureId: string; at: { x: number; y: number } }
  | { type: 'blaze'; creatureId: string }
  /** Étape D : dresser (ennemi) ou renverser (défenseur) une échelle : Interagir, 1 action. */
  | { type: 'raiseLadder'; creatureId: string; structureId: string }
  | { type: 'dropLadder'; creatureId: string; structureId: string }
  /** Étape D : tirer à la baliste (1 action), la recharger (3 actions, une à la fois). */
  | { type: 'fireBallista'; creatureId: string; ballistaId: string; targetId: string }
  | { type: 'reloadBallista'; creatureId: string; ballistaId: string }
  /** Rogue Riders : le lance-flammes voisin, un cône vers ce point (1 action). */
  | { type: 'fireFlamer'; creatureId: string; engineId: string; point: Pos }
  /** La catapulte d'un wagon : une fois par combat, une munition (2 actions). */
  | { type: 'fireCatapult'; creatureId: string; engineId: string; point: Pos }
  /** Verser l'huile bouillante du chaudron voisin sur quatre cases (2 actions). */
  | { type: 'pourOil'; creatureId: string; cauldronId: string; point: Pos }
  /** Déclencher le mécanisme voisin (boule de pierre, lustre), une fois par vague (2 actions). */
  | { type: 'pullLever'; creatureId: string; leverId: string }
  /** Réparer le cœur ou un ouvrage voisin pendant la vague (2 actions, des pièces). */
  | { type: 'repairWork'; creatureId: string; workId: string }
  /** Lot 7, étape 3 (survie) : garder une des récompenses proposées après la vague. */
  | { type: 'chooseReward'; index: number }
  /** Survie : garder une des reliques du boss vaincu. */
  /** `drop` : la relique que l'on rend pour prendre celle-ci, quand on en a le maximum. */
  | { type: 'chooseRelic'; index: number; drop?: string }
  | { type: 'rerollOffer' }
  | { type: 'rerollMarket' }
  | { type: 'chooseCurse'; index: number }
  | { type: 'buyPrize'; forId?: string; drop?: string }
  | { type: 'keepPrize'; keep: boolean }
  /** Survie : choisir la prochaine menace (on peut changer d'avis avant de lancer la vague). */
  | { type: 'chooseThreat'; index: number }
  /** Survie : continuer après la victoire (mode sans fin). */
  | { type: 'continueRun' }
  /** Survie : répondre à l'événement en cours. */
  /** Carte de route : sortir jusqu'à ce lieu. */
  | { type: 'travel'; place: number }
  /** `heroId` : qui tente le jet (absent : le plus doué). */
  | { type: 'chooseEvent'; index: number; heroId?: string }
  /** Jet raté d'un événement : le relancer (1 point d'héroïsme) ou s'y tenir. */
  | { type: 'settleEvent'; reroll: boolean }
  /** Se débarrasser d'une séquelle entre deux vagues. */
  | { type: 'cureScar'; index: number }
  /** Survie : accepter un des pactes proposés, ou tous les refuser (null). */
  | { type: 'choosePact'; index: number | null }
  /** Lot 7, étape 3 (survie) : acheter à l'intendant du fortin (objet, garde, piège). */
  /** `forId` : le héros qui reçoit l'objet (le magicien à défaut). */
  | { type: 'survivalBuy'; itemId: string; qty?: number; forId?: string }
  /** Survie : infirmerie : soigner un blessé, ou tous (null). */
  | { type: 'careFor'; patientId: string | null }
  /** Survie, Challenger : réparer contre des pièces : l'ouvrage d'une case, un genre, ou tout. */
  /** `qty` : pièces dépensées d'un coup sur le cœur (1 à défaut). */
  | { type: 'mendWork'; pos?: Pos; kind?: StructureKind; qty?: number }
  /** Survie : renforcer le cœur, ferrer un ouvrage, entraîner un garde (des pièces). */
  | { type: 'reinforceHeart' }
  | { type: 'plateWork'; pos: Pos }
  | { type: 'orderGuard'; guardId: string | null; order: GuardOrder | null }
  /** Former un garde : porte-bouclier, hallebardier ou archer. */
  | { type: 'drillGuard'; guardId: string; spec: GuardSpec }
  /** Poster un garde sur une case de l'enceinte, entre deux vagues. */
  | { type: 'placeGuard'; guardId: string; pos: Pos }
  /** Survie : changer des pièces de construction en or. */
  | { type: 'sellPieces'; qty: number }
  /** Challenger : payer l'entraînement d'un renfort (un niveau, sans dépasser le magicien). */
  | { type: 'trainCompanion'; companionId: string }
  /** Lot 7, étape 3 (survie) : poser un piège ou une barricade du stock sur une case. */
  /** Grisk : envoyer son ombre sur une case, ou échanger sa place avec elle (`swap`). */
  | { type: 'shade'; creatureId: string; to?: Pos; swap?: boolean }
  /** La Couturière : coudre ensemble deux ennemis (trois avec le Point double). */
  | { type: 'sew'; creatureId: string; targetIds: string[] }
  /** Cendre : faire battre le cœur (1 action). */
  | { type: 'heartbeat'; creatureId: string }
  /** Tropiqueur fait son moulinet. */
  | { type: 'ignite'; creatureId: string }
  /** Garance sonne la charge. */
  | { type: 'horn'; creatureId: string }
  /** Le Locataire : l'âme du premier round (avant la vague) ; passer la main (Colocation). */
  | { type: 'soul'; creatureId: string; to: 0 | 1 | 2 }
  /** Décompte : choisir le dé qui sortira (`pick`), ou rejeter toute la main (`anew`). */
  | { type: 'hand'; creatureId: string; pick?: number; anew?: boolean }
  /** Ismérie : sa prédiction ; se taire (`silent`) ; en relire d'autres (`redraw`). */
  | { type: 'chooseOmen'; index?: number; silent?: boolean; redraw?: boolean }
  /** Ost : le réparer entre deux vagues, avec ce nombre de pièces. */
  | { type: 'mendHero'; qty: number }
  /** Ost : choisir le serment que laisse un garde mort. */
  | { type: 'chooseOath'; index: number }
  /** Victoire : répondre à la question du héros. */
  | { type: 'answerHero'; variant: VariantId }
  /** Lot 7, étape 3 (survie) : monter de niveau (dons, sorts appris, sorts préparés). */
  | { type: 'levelUp'; choices: LevelUpChoices }
  | { type: 'stand'; creatureId: string }
  | { type: 'leap'; creatureId: string; to: Pos }
  | {
      type: 'suddenCharge';
      creatureId: string;
      path: Pos[];
      /** Avancée défensive : sans cible, on lève son bouclier et on marche. */
      targetId?: string;
      weaponId: string;
      /** Avancée défensive (champion) : bouclier levé, une seule action Marcher. */
      shield?: true;
    }
  | { type: 'huntedShot'; creatureId: string; weaponId: string }
  /** Double ou Triple tir : une cible par tir. */
  | { type: 'multishot'; creatureId: string; weaponId: string; targetIds: string[] }
  /** Lucien : lame et carreau ; la cible de l'épée, puis celle du tir. */
  | { type: 'twinStrike'; creatureId: string; targetIds: string[] }
  /** Archétypes des Capitaines (combat/pathPowers.ts). */
  | { type: 'clearTheWay'; creatureId: string }
  | { type: 'viciousSwing'; creatureId: string; targetId: string; weaponId: string }
  | { type: 'cadence'; creatureId: string }
  /** Garance : en selle, ou pied à terre (hors poursuite). */
  | { type: 'saddle'; creatureId: string }
  /** Posture à bout portant. */
  | { type: 'stance'; creatureId: string }
  /** Recharger une arbalète sans tirer. */
  | { type: 'reload'; creatureId: string; weaponId: string }
  | { type: 'battleMedicine'; creatureId: string; targetId: string }
  | { type: 'wake'; creatureId: string; targetId: string }
  | { type: 'endTurn'; creatureId: string }
  // Lot 5 : inventaire, butin, dialogues, commerce.
  /** Prendre une arme en main (Interagir : 1 action en combat, gratuit hors combat). */
  | { type: 'wield'; creatureId: string; itemId: string }
  /** Lot 9 : Retarder : quitter l'ordre d'initiative et revenir à la fin du tour d'`afterId`. */
  | { type: 'delay'; creatureId: string; afterId: string }
  /**
   * Lot 9 : Lâcher une main d'une arme à deux mains (action libre) ou la reprendre à deux mains
   * (Interagir, 1 action) — Player Core p. 419.
   */
  | { type: 'grip'; creatureId: string; itemId: string; hands: 1 | 2 }
  /** Ranger une arme tenue (Interagir). */
  | { type: 'stow'; creatureId: string; itemId: string }
  /** Boire ou faire boire une potion (en combat : 2 actions, cible au contact). */
  | { type: 'useItem'; creatureId: string; itemId: string; targetId: string }
  /** Lot 10, étape 4 : activer un objet porté en combat (bracelet, gants, masque). */
  | { type: 'activateItem'; creatureId: string; itemId: string; targetId?: string }
  /** Lot 10, étape 3 : graver une rune (hors combat) sur une arme du sac ou sur l'armure. */
  | { type: 'etchRune'; creatureId: string; itemId: string; weaponId?: string; energy?: string }
  | { type: 'giveItem'; creatureId: string; itemId: string; qty: number; targetId: string }
  /** Prendre dans un coffre ou un tas de butin (itemIds null : tout). */
  | {
      type: 'takeItems';
      creatureId: string;
      containerId: string;
      itemIds: string[] | null;
      money: boolean;
    }
  | { type: 'talk'; creatureId: string; npcId: string }
  | { type: 'dialogueChoose'; creatureId: string; index: number }
  | { type: 'dialogueEnd'; creatureId: string }
  | { type: 'buy'; creatureId: string; itemId: string; qty: number }
  | { type: 'sell'; creatureId: string; itemId: string; qty: number }
  /** Réponse à une réaction en attente (oui : le héros réagit). */
  | { type: 'react'; creatureId: string; use: boolean };

/**
 * Données statiques nécessaires pour valider une intention : cartes indexées et profils.
 * Construites une fois au chargement ; elles ne font pas partie du GameState.
 */
export interface World {
  maps: Readonly<Record<string, MapIndex>>;
  templates: Readonly<Record<string, CreatureTemplate>>;
  /** Lot 5 : récit ink compilé (JSON), avec un nœud par personnage non joueur. */
  story: string;
  /** Étagères à projectiles debout (survival/shelf.ts) : à côté, on se sert sans une action. */
  shelves?: readonly { mapId: string; x: number; y: number }[];
}

export interface RollDetail {
  label: string;
  natural: number;
  modifier: number;
  total: number;
  dc: number;
  degree: Degree;
}

export type GameEvent =
  | { type: 'moved'; characterId: string; path: Pos[]; costFeet: number; strides: number }
  | { type: 'selected'; characterIds: string[] }
  | { type: 'mapChanged'; fromMapId: string; toMapId: string; spawn: string; triggeredBy: string }
  | { type: 'combatStarted'; order: string[]; initiative: Record<string, number> }
  | { type: 'turnStarted'; creatureId: string; round: number }
  /** `from` : la dague part de l'ombre de Grisk. */
  /** Rogue Riders : l'équipe gagne de l'expérience. */
  | { type: 'xp'; amount: number; why: string }
  | { type: 'roll'; creatureId: string; targetId?: string; from?: Pos; detail: RollDetail }
  /** Lot 12 : une porte s'ouvre ou se ferme. */
  | { type: 'bridgeCut'; bridgeId: string; creatureId: string }
  // Rogue Riders
  | {
      type: 'vehicleMoved';
      vehicleId: string;
      from: { x: number; y: number };
      to: { x: number; y: number };
      riders: string[];
    }
  /** Quitte la route : on le voit partir en arrière. */
  | { type: 'vehicleLost'; vehicleId: string; name: string; wreck?: boolean }
  /** Rogue Riders, lot D : ce que la caméra va voir. Un obstacle passe, un trait vole, un pot tombe. */
  | { type: 'roadSight'; sight: 'arch' | 'bridge'; side?: RoadSide }
  | { type: 'potShot'; vehicleId: string; at: { x: number; y: number } }
  /** Rogue Riders : des Éteints se hissent sur le convoi. */
  | { type: 'climbed'; creatureIds: string[] }
  | { type: 'vehicleJoined'; vehicleId: string; riders: string[] }
  | { type: 'vehicleHit'; vehicleId: string; amount: number; by?: string }
  /** Annonce de la route : arche, pont, ordre donné, Grand-Mère qui s'emballe. */
  /** Une créature libérée arrive (Rogue Riders). */
  | { type: 'roadBeast'; beast: BeastId; at?: { x: number; y: number } }
  | { type: 'roadCall'; text: string; tone: 'route' | 'good' | 'bad' }
  /** Quelqu'un parle : la bulle s'affiche au-dessus de lui. */
  | { type: 'shout'; creatureId: string; text: string }
  /** Un chef parle avant le combat : on l'écoute, puis on clique. */
  | { type: 'speech'; creatureId: string; text: string }
  | { type: 'lastFoe'; creatureId: string }
  | { type: 'doorToggled'; doorId: string; open: boolean; creatureId: string }
  /** `absorbed` : part encaissée par les PV temporaires. */
  | {
      type: 'damage';
      creatureId: string;
      amount: number;
      critical: boolean;
      blocked: number;
      absorbed?: number;
    }
  | { type: 'healed'; creatureId: string; amount: number }
  | { type: 'strikeMissed'; creatureId: string; cell: Pos }
  /** `targetIds` : créatures visées ou prises dans la zone (sert seulement à l'affichage). */
  | {
      type: 'spellCast';
      creatureId: string;
      spellId: string;
      cells: Pos[];
      targetIds?: string[];
    }
  | { type: 'conditionChanged'; creatureId: string; text: string }
  /** Test nu contre une cible masquée ou cachée : `creatureId` la vise, `natural` contre `dc`. */
  | {
      type: 'flatCheck';
      creatureId: string;
      targetId: string;
      awareness: 'concealed' | 'hidden';
      dc: number;
      natural: number;
      ok: boolean;
    }
  | { type: 'reaction'; creatureId: string; name: string }
  | { type: 'creatureDown'; creatureId: string; dead: boolean }
  | { type: 'combatEnded'; result: 'victory' | 'defeat' }
  // Lot 5
  | { type: 'itemsChanged'; creatureId: string; text: string }
  | { type: 'moneyChanged'; delta: number }
  | { type: 'questUpdated'; questId: string; stage: string; status: QuestState['status'] }
  | { type: 'dialogueUpdated'; npcId: string; speakerId: string }
  | { type: 'dialogueEnded'; npcId: string }
  | { type: 'lootDropped'; containerId: string }
  /** Réactions en direct : une question attend la réponse du joueur de ce héros. */
  | { type: 'reactionAsked'; creatureId: string }
  // Lot 7
  /** Une créature convoquée apparaît. */
  | { type: 'ladder'; structureId: string; creatureId: string; raised: boolean }
  | { type: 'bossPhase'; creatureId: string; name: string; text: string }
  | { type: 'bossOmen'; creatureId: string; name: string; text: string; at: Pos }
  | { type: 'bossZone'; creatureId: string; name: string; damage: string; cells: Pos[] }
  | { type: 'summoned'; creatureId: string; casterId: string }
  /** Translocation : la créature change de place sans parcourir le chemin. */
  | { type: 'teleported'; creatureId: string; from: Pos; to: Pos }
  /** Une créature convoquée disparaît (0 PV ou fin du sort). */
  | { type: 'banished'; creatureId: string }
  /** Le sbire prend la main (début) ou la rend à son lanceur (fin). */
  | { type: 'minionTurn'; creatureId: string; casterId: string; started: boolean }
  /** Une créature est poussée (souffle de sirocco). */
  | { type: 'pushed'; creatureId: string; path: Pos[] }
  /** Survie : une porte a cédé, sa herse vient de tomber. */
  | { type: 'portcullis'; creatureId: string }
  /** Chute dans le ravin, depuis `from` ; `to` : où il remonte, s'il survit. */
  | { type: 'fell'; creatureId: string; from: Pos; to: Pos | null; away?: 'fled' | 'taken' }
  /** Lot 7 (survie) : une vague arrive (ses ennemis viennent d'apparaître). */
  | { type: 'waveStarted'; wave: number; creatureIds: string[] }
  /** Rogue Riders : ils sont en vue, on se place. */
  | { type: 'inSight' }
  /** Lot 7 (survie) : la vague est repoussée, la run gagnée ou perdue. */
  | { type: 'waveEnded'; wave: number; result: 'repelled' | 'won' | 'lost' }
  /** Lot 7 : un piège se déclenche (et disparaît s'il a fait des dégâts). */
  | {
      type: 'trapTriggered';
      trapId: string;
      kind?: Trap['kind'];
      creatureId: string;
      spent: boolean;
    };

export type RejectReason =
  | 'unknown_map'
  | 'unknown_character'
  | 'path_too_short'
  | 'bad_start'
  | 'unknown_cell'
  | 'invalid_step'
  | 'destination_occupied'
  | 'invalid_selection'
  | 'bad_transition'
  | 'in_combat'
  | 'not_in_combat'
  | 'not_your_turn'
  | 'no_actions_left'
  | 'invalid_target'
  | 'out_of_range'
  | 'no_line_of_sight'
  | 'too_far'
  | 'not_allowed';

export type IntentResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: RejectReason; message: string };
