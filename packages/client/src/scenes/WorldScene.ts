import type { MapTool } from '../ui/survivalPanel.ts';
import { Assault, assaultText } from '../ui/assault.ts';
import {
  coverOnLine,
  workCost,
  enemyRoutes,
  OIL_RANGE,
  postProblem,
  spawnGap,
  BALLISTA_RANGE,
  burstRadiusColumns,
  cellsUnder,
  coverBetween,
  knownSpells,
  knowsWhere,
  preyProblem,
  spellDamageText,
  spellSummaryAt,
  spellRangeOf,
  WORKS,
  OIL_DC,
  OIL_DICE,
  evaluateBallista,
  evaluateOil,
  evaluateFlamer,
  isRidden,
  evaluateCatapult,
  shellDc,
  shellDice,
  shellRadius,
  shellsLeft,
  flamerDc,
  flamerDice,
  FLAMER_FEET,
  isCut,
  omenCells,
  survivalMapOf,
  ROADSIDE,
  NIGHT_ZONE,
  ROAD_MAP,
  actOf,
  fuseCells,
  launchTargets,
  potZones,
  hopPlan,
  roadIndex,
  isFound,
  spotsOf,
  vehicleCells,
  wagonsOf,
  isWagon,
  DECK,
  vehicleAt,
  vehicleSize,
  workProblem,
} from '@jeu-iso/shared';
import Phaser from 'phaser';
import type {
  OrderForecast,
  RoadVehicle,
  MapViewMode,
  Awareness,
  Cell,
  ClimbOption,
  ManeuverKind,
  ContainerState,
  Creature,
  GameEvent,
  GameState,
  Intent,
  MapIndex,
  NpcState,
  WorkKind,
  Pos,
  Finisher,
} from '@jeu-iso/shared';
import {
  SEEN_NONE,
  CHASM_FEET,
  GRAB_EDGE_DC,
  arrivalSides,
  pushPath,
  leverOf,
  sideName,
  CLIMB_LABELS,
  LORE_LABELS,
  defensesKnown,
  evaluateRecall,
  flatCheckChance,
  flatCheckDc,
  areaCoverBonus,
  comesBack,
  multishotProblem,
  twinProblem,
  shotPenalty,
  isChallenger,
  barrageShards,
  spellAverage,
  throughLore,
  CRIT_SPEC_TEXT,
  MANEUVER_LABELS,
  bestDamageType,
  critSpecApplies,
  evaluateFeint,
  evaluateManeuver,
  blocksMovementKnown,
  climbOptions,
  depthOf,
  detectionOf,
  gridToScreen,
  knownOccupant,
  lightSources,
  DAMAGE_TYPE_LABELS,
  QUESTS,
  attacksOf,
  formatMoney,
  itemById,
  nextTo,
  npcDef,
  planGroupMove,
  questMarker,
  DEGREE_LABELS,
  SAVE_LABELS,
  canAct,
  degreeChances,
  distanceFeet,
  evaluateSpellAttack,
  SLASH_DICE,
  attackFor,
  behind,
  hasPanache,
  bombText,
  splashed,
  evaluateStrike,
  findPath,
  inMeleeReach,
  captainGender,
  isHero,
  onConvoy,
  riderGender,
  leapFeet,
  SHADE_RANGE,
  hasTrait,
  shadeOf,
  shadeProblem,
  degreeOf,
  foreseen,
  hasVariant,
  CARRIED_MAP,
  bearerOf,
  heartCell,
  sewProblem,
  sewRange,
  threadEnds,
  threadLength,
  awaitsOrder,
  lastSlot,
  slotX,
  isPilot,
  assuredTotal,
  repositionCells,
  tumbleCheck,
  tumbleOptions,
  leapTargets,
  occupant,
  mapViewMode,
  pickCell,
  pickGround,
  setMapViewMode,
  planNextAction,
  resolveSpell,
  samePos,
  castRank,
  columnsToCells,
  coneColumns,
  spellDamageAt,
  summonCellProblem,
  saveParts,
  shortestPathTree,
  spellAvailability,
  spellById,
  splitStrides,
  damagedAt,
  damagedWorks,
  flies,
  trapAt,
  ignoresTerrain,
  mendCost,
  mendProblem,
  PLATE,
  plateTarget,
  templateOf,
  weaponById,
  zOf,
  maxHpOf,
  SPELLSHAPES,
  spellForm,
  wornById,
} from '@jeu-iso/shared';
import { FADE_MS, FIXED_ZOOM, ROAD_ZOOM_MAX, ROAD_ZOOM_MIN, UI_BAR_HEIGHT } from '../config.ts';
import { ZoneArt } from '../render/zoneArt.ts';
import { CameraController, type ViewLimits } from '../input/cameraController.ts';
import { bindShortcuts } from '../input/shortcuts.ts';
import { addDecor, figureOf, heroLook } from '../render/art.ts';
import { SADDLE_HIGH, SADDLE_UP, rideLift } from '../render/roadArt.ts';
import { CharacterView } from '../render/characterView.ts';
import { DebugOverlay } from '../render/debugOverlay.ts';
import { DEGREE_COLORS, floatText, setFloatPace } from '../render/floatingText.ts';
import type { FxPoint } from '../render/spellFx.ts';
import { SpellFx } from '../render/spellFx.ts';
import { MapView } from '../render/mapView.ts';
import { setFootPlaces } from '../render/scenery.ts';
import { FootMarks } from '../render/footMarks.ts';
import { plotOf } from '../render/roadGround.ts';
import type { Plot } from '../render/roadGround.ts';
import { Ambience } from '../render/ambience.ts';
import { RoadView } from '../render/roadView.ts';
import { middleOf } from '../render/roadPoints.ts';
import { passArch, passBridge, pot, wreckage } from '../render/roadShow.ts';
import { isOccluded } from '../render/occlusion.ts';
import { PathPreview } from '../render/pathPreview.ts';
import { RangeOverlay } from '../render/rangeOverlay.ts';
import { ContainerView, LightView, NpcView, TrapView } from '../render/propViews.ts';
import { Fog } from '../render/fog.ts';
import { TileOverlay } from '../render/tileOverlay.ts';
import type { Session, SessionMeta } from '../session.ts';
import type { GamePanels } from '../ui/gamePanels.ts';
import { FONT_TEXT } from '../render/skin.ts';
import { Arrivals } from '../render/arrivals.ts';
import { Routes } from '../render/routes.ts';
import { priceTag } from '../ui/dom.ts';
import { labelAmong } from '../render/labels.ts';
import { chasmMist } from '../render/mist.ts';
import { DICE_MS, diceHeld, holdDice, rollsDie } from '../ui/diceGate.ts';
import type { RollEvent } from '../ui/diceGate.ts';
import { TurnHalo } from '../render/turnHalo.ts';
import type { TurnNews } from '../ui/turnBanner.ts';
import { barkOf, voiceFor } from '../audio/voices.ts';
import type { Bark } from '../audio/voices.ts';
import { ESCAPE, onEscape } from '../ui/escape.ts';
import { fightLine, toneOf, verdictOf } from '../ui/fightLines.ts';
import { settings } from '../settings.ts';
import { letterTaken } from '../ui/letters.ts';
import { isPaused } from '../ui/pause.ts';
import type { Cue } from '../audio/cues.ts';
import {
  bossCue,
  downCue,
  hitCues,
  missCue,
  moodOf,
  stepCue,
  swingCue,
  weaponNamed,
} from '../audio/cues.ts';
import { sound } from '../audio/engine.ts';

/** Sorts qui rendent des PV : viser un allié ne demande pas confirmation. */
const heals = (id: string): boolean => id === 'heal' || id === 'layOnHands';

/** Mode de clic en combat, choisi depuis la barre d'actions. */
export type CombatMode =
  | { kind: 'auto' }
  | {
      kind: 'strike';
      weaponId: string;
      thrown?: boolean;
      /** Moine : Déluge de coups, Entaille du tigre ; bretteur : ses bottes. */
      art?: 'flurry' | 'slash' | 'brutal' | Finisher;
    }
  | { kind: 'step' }
  /** Grisk : la case où envoyer son ombre. */
  | { kind: 'shade' }
  /** La Couturière : les ennemis déjà choisis pour ce fil. */
  | { kind: 'sew'; picks: string[] }
  /** Double ou Triple tir : une cible par flèche. */
  /** `bolt` : Lucien, la lame d'abord (weaponId), puis ce carreau-là. */
  | { kind: 'multishot'; weaponId: string; count: 2 | 3; picks: string[]; bolt?: string }
  | { kind: 'demoralize' }
  /** Survie, étape D : tir de la baliste voisine. */
  | { kind: 'ballista'; ballistaId: string }
  /** Rogue Riders : lance-flammes voisin, un cône vers la case visée. */
  | { kind: 'flame'; engineId: string }
  /** Catapulte voisine : le point où la munition explose. */
  | { kind: 'shell'; engineId: string }
  /** Chaudron voisin : la case autour de laquelle verser l'huile. */
  | { kind: 'oil'; cauldronId: string }
  /** Lot 9 : manœuvres d'Athlétisme et Feinter. */
  /** `grab` : Repositionner, la cible choisie, avant la case ; `assured` : don Assurance. */
  | { kind: 'maneuver'; maneuver: ManeuverKind; grab?: string; assured?: boolean }
  /** Traverser : la case d'arrivée, de l'autre côté d'un ennemi. */
  | { kind: 'tumble' }
  | { kind: 'feint' }
  /** Se souvenir des défenses d'une créature. */
  | { kind: 'recall' }
  /** Lot 9 : Retarder (choix dans la barre d'initiative). */
  | { kind: 'delay' }
  | { kind: 'huntPrey' }
  /** `how` : du tremplin, ou le long du filin (Rogue Riders). */
  | { kind: 'leap'; how?: 'ramp' | 'line' }
  | { kind: 'suddenCharge'; weaponId: string; shield?: true }
  | { kind: 'battleMedicine' }
  /** Lot 10, étape 4 : objet porté à activer sur une cible (gants, masque). */
  | { kind: 'item'; itemId: string }
  | {
      kind: 'spell';
      spellId: string;
      actions: number;
      picks: string[];
      /** Lot 7 : rang de l'emplacement dépensé (sorts intensifiés). */
      rank?: number;
      /** Lot 7 : créature choisie pour une convocation. */
      summonId?: string;
      /** Lot 7, étape 3 : parchemin ou baguette utilisé. */
      itemId?: string;
      /** Lot 10 : énergie choisie (Résistance aux énergies). */
      energy?: string;
      /** Mur : tourné d'un quart de tour (touche R). */
      turned?: boolean;
    }
  /** Lot 7 : souffle d'un diablotin (cône de 15 ft). */
  | { kind: 'breath' }
  /** Lot 8, étape 2 : Être furtif (moitié de la Vitesse) et Chercher (explosion de 15 ft). */
  | { kind: 'sneak' }
  | { kind: 'seek' }
  /** Lot 8, étape 3 : Escalader (palissade, mur, fenêtre, rebord). */
  | { kind: 'climb' };

/** Couleurs des zones : aperçu d'un sort, cases de Bond, graisse posée. */
const AREA_COLOR = 0xc77dff;
const AREA_BAD_COLOR = 0xff4d4d;
/** Portée de l'action visée ; ennemis à portée depuis la case survolée ; 1re cible choisie. */
/** Ouvrages en fantôme, et portée de ce qu'ils couvrent (pieds). */
const GHOSTS: Readonly<Record<WorkKind, string>> = {
  barricade: 'barricade',
  palisade: 'palissade',
  brazier: 'brasero',
  ballista: 'baliste',
  caltrops: 'chausse-trappes',
  oil: 'chaudron',
  pit: 'fosse',
  net: 'filet',
  barrel: 'baril',
  standard: 'etendard',
  shelf: 'etagere',
  portcullis: 'herse',
};
const COVER_FEET: Partial<Record<WorkKind, number>> = {
  ballista: BALLISTA_RANGE,
  oil: OIL_RANGE,
  barrel: 10,
  net: 5,
  standard: 15,
  shelf: 5,
  brazier: 20,
};
const REACH_COLOR = 0x6fc6ff;
const REACH_FAR_COLOR = 0xffd84a;
const FROM_HERE_COLOR = 0xff6a3c;
const PICK_COLOR = 0xffe066;
/** Cadres d'une question de réaction, et place que prend sa fenêtre au-dessus des barres. */
const DUEL_DEPTH = 1_600_000;
const PROMPT_H = 130;
/** Ralenti à la mort d'un héros ou d'un boss. */
const SLOW = 0.35;
const SLOW_MS = 1500;
/** Le dernier coup d'un combat. */
const FINALE = 0.3;
/** Attaquer un allié : le second clic ne compte qu'après ce délai. */
const FRIEND_MS = 500;
const LEAP_COLOR = 0x5fe3ff;
const GREASE_COLOR = 0xb08a3e;
/** Lot 10, étape 2 : Ténèbres. */
const DARKNESS_COLOR = 0x07070d;
const OMEN_COLOR = 0xe0301e;

/** Délai entre deux actions de l'IA, en millisecondes ; presque rien pour ce qu'on ne voit pas. */
const AI_DELAY_MS = 500;
const UNSEEN_DELAY_MS = 30;
/** Temps de calcul par image quand on passe les tours des autres. */
const SKIP_BUDGET_MS = 25;
/** Événements qui ne font que montrer ce qui se passe : on peut les sauter. */
const COSMETIC = new Set<GameEvent['type']>([
  'moved',
  'roll',
  'damage',
  'reaction',
  'strikeMissed',
  'healed',
  'spellCast',
  'creatureDown',
  'trapTriggered',
  'flatCheck',
  'conditionChanged',
  'turnStarted',
  'pushed',
  'doorToggled',
]);
/** Hauteur au-dessus des pieds où s'affichent les textes flottants. */
const FLOAT_Y = 64;

/**
 * Scène du monde : affiche la carte et les pions à partir du GameState, rejoue les événements
 * (déplacements, jets, dégâts) et transforme les clics en intentions envoyées à la session.
 */
/** Lot 9, étape 3 : types de dégâts physiques (arme polyvalente). */
const TYPE_LABELS: Readonly<Record<string, string>> = {
  slashing: 'tranchants',
  piercing: 'perforants',
  bludgeoning: 'contondants',
};

/** Lot 9 : rappel des effets de chaque manœuvre dans l'infobulle. */
const MANEUVER_HINTS: Readonly<Record<ManeuverKind, string>> = {
  trip: 'Réussite : à terre (critique : +1d6) · échec critique : vous tombez',
  grapple:
    'Réussite : empoigné (critique : entravé) jusqu’à la fin de votre prochain tour, sauf si vous bougez',
  shove:
    'Réussite : repoussé de 5 ft (critique : 10 ft), vous suivez · échec critique : vous tombez',
  reposition:
    'Réussite : déplacé de 5 ft (critique : 10 ft), à portée de bras · échec critique : il vous déplace',
  disarm:
    'Réussite : −2 avec son arme · critique : il la lâche · échec critique : vous êtes pris au dépourvu',
};

/** Curseur de visée sur un allié : une croix verte, au lieu du viseur ordinaire. */
const FRIEND_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><g fill="none" stroke="#102010" stroke-width="5"><circle cx="16" cy="16" r="10"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g><g fill="none" stroke="#6fe07a" stroke-width="2.4"><circle cx="16" cy="16" r="10"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9"/></g></svg>',
)}") 16 16, crosshair`;

const lastSlotX = (s: GameState): number => slotX(s, lastSlot(s));

/** Hauteur que prend en bas la fenêtre « Que tente le Cocher ? ». */
const ORDERS_PX = 230;
/** Étapes où la fenêtre de la halte occupe la gauche. */
const HALTED: readonly string[] = ['crew', 'halt'];
/** La fenêtre de dialogue occupe le bas. */
const TALKING: readonly string[] = ['approach', 'event', 'offer', 'night'];

/** Le convoi à l'arrêt : là où tournent les rapaces. */
const CONVOY_PLOT: Plot = { x0: 0, x1: 24, y0: 2, y1: 18 };

export class WorldScene extends Phaser.Scene {
  private session!: Session;
  private mapView: MapView | undefined;
  /** Rogue Riders : la route, et les véhicules tels qu'ils sont affichés (en retard d'une animation). */
  private road: RoadView | null = null;
  /** Rogue Riders, à pied : les endroits à voir. */
  private marks: FootMarks | null = null;
  private rolling: RoadVehicle[] = [];
  private readonly views = new Map<string, CharacterView>();
  /** Lot 5 : personnages non joueurs et coffres de la carte affichée. */
  private readonly npcViews = new Map<string, NpcView>();
  private readonly boxViews = new Map<string, ContainerView>();
  private readonly trapViews = new Map<string, TrapView>();
  /** Lot 8 : braseros et orbes de Lumière. */
  private readonly lightViews = new Map<string, LightView>();
  /** Lot 8 : brouillard de guerre (ce que voit son personnage). */
  private fog!: Fog;
  private life: Ambience | null = null;
  private fogHiddenKey = '';
  /** Lot 8, étape 2 : détection par le personnage qui regarde (recalculée à chaque état). */
  private readonly awareness = new Map<string, Awareness>();
  private awarenessRev = '';
  /** Qui, dans la garnison, voit ce que le personnage qui joue ne voit pas (par créature). */
  private readonly spotters = new Map<string, Creature | null>();
  private readonly heardMarkers = new Map<string, { pos: Pos; text: Phaser.GameObjects.Text }>();
  /** Lot 9 : armes lâchées après un Désarmer critique (clé : porteur et objet). */
  private readonly droppedMarkers = new Map<string, Phaser.GameObjects.Text>();
  private preview!: PathPreview;
  private debug!: DebugOverlay;
  private cameraCtl!: CameraController;
  private range!: RangeOverlay;
  /** Celui dont c'est le tour. */
  private halo!: TurnHalo;
  /** Aperçu de zone de sort, ou cases d'arrivée d'un Bond. */
  private area!: TileOverlay;
  /** Zones persistantes (Graisse). */
  private zones!: TileOverlay;
  /** Lot 10, étape 2 : zones de Ténèbres. */
  private darkZones!: TileOverlay;
  private zoneArt!: ZoneArt;
  /** Survie, étape C : zone qu'un boss frappera au prochain round. */
  private omenZone!: TileOverlay;
  /** Survie, étape D : échelles dressées, par ouvrage. */
  private readonly ladderViews = new Map<string, Phaser.GameObjects.Image>();
  /** Flash de la zone d'un sort lancé. */
  private flash!: TileOverlay;
  private fx!: SpellFx;
  /** Dernier sort joué : ses jets et ses dégâts n'ont pas les effets d'un coup d'arme. */
  private castName: string | null = null;
  private anyMoving = false;
  private pendingTransition = false;
  private transitioning = false;
  private hoverKey = '';
  /** Créature dont le portrait est survolé dans la barre d'initiative. */
  private card: string | null = null;
  /** Clics sans effet au même endroit : on vise la créature suivante de la pile. */
  private pick = { x: 0, y: 0, shift: 0 };
  /** Dernier clic d'attaque : si la cible tombe, recliquer là ne fait pas marcher. */
  private struck: { x: number; y: number } | null = null;
  /** Vitesse en cours (réglage du joueur, pendant les tours des autres seulement). */
  private pace = 1;
  /** On passe les tours des autres : état au départ, pour dire ensuite ce qui s'est passé. */
  private skipFrom: GameState | null = null;
  /** Survie : flèches des côtés attaqués, brume du ravin, cases montrées par un petit menu. */
  private arrivals!: Arrivals;
  private mist: Phaser.GameObjects.Image[] = [];
  private pointed!: TileOverlay;
  private routes!: Routes;
  /** Construction : l'ouvrage en fantôme, ce qu'il couvre, et les cases interdites. */
  private ghost: Phaser.GameObjects.Image | null = null;
  private covered!: TileOverlay;
  private forbidden!: TileOverlay;
  private toolKey = '';
  /** Garde que l'on est en train de poster. */
  private posted: string | null = null;
  /** Survol de la carte au début d'une run : étapes restantes. */
  private tour: { x: number; y: number; text: string }[] | null = null;
  private tourTimer: Phaser.Time.TimerEvent | null = null;
  /** Cases à portée de l'action visée, et créatures à portée depuis la case survolée. */
  private reach!: TileOverlay;
  private reachFar!: TileOverlay;
  private reachKey = '';
  private fromHere!: TileOverlay;
  /** Halte : le wagon sur lequel on va déposer celui que l'on tient. */
  private dropMark!: TileOverlay;
  /** Halte : un wagon saisi à la souris, pour le changer de place (demande de Rémi, 01/01/2027). */
  private wagonDrag: { id: string; x: number; y: number; moved: boolean } | null = null;
  /** 1re cible choisie : par-dessus tout, un mur ne la cache pas. */
  private picked!: TileOverlay;
  /** Clic en cours fait avec Maj (Projectile magique : tout sur la même cible). */
  private shiftClick = false;
  /** Portées d'attaque du personnage actif, pour ce que l'on viserait d'ailleurs. */
  private threat: { key: string; feet: number; melee: boolean } | null = null;
  /** La case visée n'est pas celle sous la souris : la plus proche où le sort peut partir. */
  private snapped = false;
  private snap: { key: string; cell: Cell | undefined } = { key: '', cell: undefined };
  /** « Marcher + Frapper » proposé (premier clic), puis en cours (la Frappe attend l'arrivée). */
  private armed: string | null = null;
  private followUp: { targetId: string; weaponId: string } | null = null;
  /** Interface telle qu'elle était à l'image d'avant : un clic qui la change ne la traverse pas. */
  private lastUi: { bottom: number; rects: { x: number; y: number; w: number; h: number }[] } = {
    bottom: 0,
    rects: [],
  };
  /** La souris est sur un panneau de la page, pas sur la carte. */
  private overPanel = false;
  /** Refonte du HUD : instants des derniers textes flottants, par créature (empilement). */
  private floatStack = new Map<string, number[]>();
  /** Refonte du HUD : position du clic droit (annuler s'il n'a pas glissé). */
  private rightDown: { x: number; y: number } | null = null;
  /** Lot 7, étape 3 : pose de chausse-trappes au clic (panneau Intendance). */
  /** Survie, entre les vagues : ce que pose (ou reprend) un clic sur la carte. */
  private tool: MapTool | null = null;
  private rangeKey = '';
  private areaKey = '';
  private readonly queue: GameEvent[] = [];
  private playing = false;
  /** Dernier coup porté (jet réussi) : dit de quelle arme vient la blessure qui suit. */
  private blow: {
    targetId: string;
    weapon: ReturnType<typeof weaponNamed>;
    far: boolean;
    by: string;
  } | null = null;
  private waitingMove = false;
  private aiScheduled = false;
  private mode: CombatMode = { kind: 'auto' };
  private displayedMapId = '';
  /** Lot 5 : moment où le dernier « +1 objet » flottant a été programmé. */
  private itemFloatAt = 0;

  constructor() {
    super('World');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    this.fog = new Fog((this.registry.get('fogKey') as string | null | undefined) ?? null);
    this.cameraCtl = new CameraController(this);
    this.preview = new PathPreview(this);
    this.debug = new DebugOverlay(this);
    this.range = new RangeOverlay(this);
    this.halo = new TurnHalo(this);
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) =>
      this.wheelZoom(p, dy),
    );
    this.zones = new TileOverlay(this, 0.4);
    this.darkZones = new TileOverlay(this, 0.45);
    this.zoneArt = new ZoneArt(this);
    this.omenZone = new TileOverlay(this, 0.42);
    this.area = new TileOverlay(this, 0.55);
    this.flash = new TileOverlay(this, 0.6);
    this.pointed = new TileOverlay(this, 0.7);
    this.routes = new Routes(this);
    this.covered = new TileOverlay(this, 0.47);
    this.forbidden = new TileOverlay(this, 0.46);
    this.reach = new TileOverlay(this, 0.46);
    this.reachFar = new TileOverlay(this, 0.46);
    this.fromHere = new TileOverlay(this, 0.65);
    this.dropMark = new TileOverlay(this, 0.66);
    this.picked = new TileOverlay(this, 100_000);
    this.arrivals = new Arrivals(this);
    this.fx = new SpellFx(this, (name, at, o) => this.say({ sound: name, ...o }, at));
    this.buildMap();
    this.centerOnSelection(false);
    if (this.session.state.road?.step === 'chase') this.frameRoad();
    if (this.session.state.road?.walk) {
      this.haltSeen = '';
      this.frameHalt();
    }

    bindShortcuts(this, {
      selectIndex: (i, add) => {
        // Pendant une conversation, les chiffres choisissent les répliques (ui/gamePanels.ts).
        if (this.registry.get('dialogueKeys')) return;
        if (!this.session.state.combat) this.selectIndex(i, add);
      },
      selectAll: () => {
        if (!this.session.state.combat) this.selectAll();
      },
      centerOnSelection: () => {
        // Sur la Route, Espace remet tout le convoi à l'écran.
        if (this.road && this.framed) this.frameRoad(this.framed.covered, this.framed.panel);
        else this.centerOnSelection(true);
      },
      toggleGrid: () => {
        if (!letterTaken(this.game, 'G')) this.debug.toggle(this.index);
      },
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointerDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.dragWagon(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.dropWagon(p));
    // Refonte du HUD : un clic droit sans glisser annule la visée (ou ferme le petit menu).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) this.rightDown = { x: p.x, y: p.y };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const d = this.rightDown;
      this.rightDown = null;
      if (!d || p.button !== 2) return;
      if (Math.hypot(p.x - d.x, p.y - d.y) < 6) this.game.events.emit('hud-cancel');
    });

    const onMouse = (e: MouseEvent): void => {
      const over = e.target !== this.game.canvas;
      if (over !== this.overPanel) this.hoverKey = '';
      this.overPanel = over;
    };
    window.addEventListener('pointermove', onMouse, true);
    window.addEventListener('pointerdown', onMouse, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pointermove', onMouse, true);
      window.removeEventListener('pointerdown', onMouse, true);
    });

    const unsubscribe = this.session.subscribe((state, events, meta) =>
      this.onStateChange(state, events, meta),
    );
    const onMode = (mode: CombatMode): void => {
      // La visée s'arrête : le portrait survolé pour viser est oublié.
      if (mode.kind === 'auto' && this.mode.kind !== 'auto') this.card = null;
      this.mode = mode;
      this.armed = null;
      this.hoverKey = '';
      this.rangeKey = '#';
      this.aimCursor();
      // La visée commence : le personnage reste au-dessus de la barre d'actions.
      if (mode.kind !== 'auto') this.keepActiveAboveHud();
    };
    this.game.events.on('combat-mode', onMode);
    const onTrapMode = (tool: MapTool | null): void => {
      this.tool = tool;
      if (tool !== 'guard') this.posted = null;
      this.hoverKey = '';
    };
    const onFootGo = (i: number): void => this.footGo(i);
    this.game.events.on('foot-go', onFootGo);
    this.game.events.on('trap-mode', onTrapMode);
    // Portraits de la barre d'initiative : les survoler montre la créature, les cliquer la vise.
    const onCard = (id: string | null): void => {
      this.card = id;
      this.hoverKey = '';
    };
    this.game.events.on('card-hover', onCard);
    const onCardClick = (id: string): void => this.clickCard(id);
    this.game.events.on('card-click', onCardClick);
    const onSkip = (): void => {
      if (this.othersPlay()) this.skipFrom ??= this.session.state;
    };
    this.game.events.on('skip-turns', onSkip);
    const onConfirm = (): void => this.confirmAim();
    this.game.events.on('aim-confirm', onConfirm);
    const onMark = (cells: readonly Pos[] | null): void => {
      if (cells) this.pointed.show(this.index, cells, AREA_BAD_COLOR, 0.6);
      else this.pointed.clear();
    };
    this.game.events.on('mark-cells', onMark);
    const onOrder = (moves: OrderForecast['moves'] | null): void => {
      this.road?.foresee(moves, this.session.state);
    };
    this.game.events.on('order-preview', onOrder);
    const onSpots = (
      list: { at: Pt; hot: boolean; bad: boolean }[],
      kind?: 'guepe' | 'cheval',
    ): void => this.road?.showSpots(list, this.session.state, kind);
    this.game.events.on('road-spots', onSpots);
    const onTour = (): void => this.startTour();
    this.game.events.on('show-map', onTour);
    const onLook = (p: Pos): void => {
      const at = gridToScreen(p.x, p.y, this.index.cellAtPos(p)?.z ?? 0);
      this.lookAt(at.x, at.y, true);
    };
    this.game.events.on('look-cell', onLook);
    // Une touche passe le survol ; Échap aussi, sans ouvrir le menu.
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.key !== 'Escape') this.endTour();
      this.turnWall(e);
    });
    onEscape(ESCAPE.tool, () => this.endTour());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      this.game.events.off('combat-mode', onMode);
      this.game.events.off('foot-go', onFootGo);
      this.game.events.off('trap-mode', onTrapMode);
      this.game.events.off('card-hover', onCard);
      this.game.events.off('card-click', onCardClick);
      this.game.events.off('skip-turns', onSkip);
      this.game.events.off('aim-confirm', onConfirm);
      this.game.events.off('mark-cells', onMark);
      this.game.events.off('order-preview', onOrder);
      this.game.events.off('road-spots', onSpots);
      this.game.events.off('show-map', onTour);
      this.game.events.off('look-cell', onLook);
    });
  }

  /** Change le mode de clic et prévient la barre d'actions. */
  private setMode(mode: CombatMode): void {
    if (mode.kind === 'auto' && this.mode.kind !== 'auto') this.card = null;
    this.mode = mode;
    this.hoverKey = '';
    this.rangeKey = '#';
    this.aimCursor();
    this.game.events.emit('combat-mode-sync', mode);
  }

  /** R : le mur visé pivote d'un quart de tour. */
  private turnWall(e: KeyboardEvent): void {
    const m = this.mode;
    if (e.key.toLowerCase() !== 'r' || e.ctrlKey || e.metaKey || m.kind !== 'spell') return;
    if (spellForm(spellById(m.spellId), m.actions).targeting !== 'wall') return;
    this.setMode({ ...m, turned: !m.turned });
  }

  /** Refonte du HUD : curseur de visée tant qu'une action attend sa cible. */
  private aimCursor(friend = false): void {
    const look = this.mode.kind === 'auto' ? 'default' : friend ? FRIEND_CURSOR : 'crosshair';
    if (look === this.cursorLook) return;
    this.cursorLook = look;
    this.input.setDefaultCursor(look);
  }
  private cursorLook = '';

  /** L'action choisie dans la barre ferait-elle du mal à sa cible ? */
  private harmful(): boolean {
    const m = this.mode;
    if (m.kind === 'spell') {
      if (heals(m.spellId)) return false;
      const spell = spellForm(spellById(m.spellId), m.actions);
      return !!spell.damage || !!spell.attack || !!spell.save;
    }
    if (m.kind === 'item') return m.itemId === 'masque-demon';
    return ['strike', 'demoralize', 'ballista', 'maneuver', 'feint', 'suddenCharge'].includes(
      m.kind,
    );
  }

  /** Cette créature est-elle un allié que l'action en cours blesserait ? */
  private wouldHurtFriend(me: Creature, c: Creature | undefined): c is Creature {
    return (
      !!c &&
      c.side === me.side &&
      c.structure !== 'barrel' &&
      c.structure !== 'brazier' &&
      this.harmful() &&
      this.aimsAt(me, c)
    );
  }

  /**
   * Attaquer un allié reste possible, au second clic. Vrai : c'était le premier, rien ne part. Les
   * projectiles suivants du même sort sur le même allié ne redemandent pas.
   */
  private askFriend(me: Creature, c: Creature | undefined): boolean {
    if (!this.wouldHurtFriend(me, c)) {
      this.friendAsk = '';
      return false;
    }
    const m = this.mode;
    const key = `${this.session.state.rev}|${m.kind}|${m.kind === 'spell' ? m.spellId : ''}|${c.id}`;
    if (this.friendAsk === key) return performance.now() - this.friendAt < FRIEND_MS;
    this.friendAsk = key;
    this.friendAt = performance.now();
    sound.play('ui-refus');
    this.game.events.emit(
      'toast',
      `${c.name} est un allié. Recliquez sur lui pour l’attaquer quand même.`,
      'warn',
    );
    return true;
  }
  private friendAsk = '';
  private friendAt = 0;

  /** Hauteur occupée en bas de l'écran (portraits et barre d'actions du combat). */
  private hudBottom(): number {
    const bar = (this.registry.get('hudBarHeight') as number | undefined) ?? 0;
    return UI_BAR_HEIGHT + (this.session.state.combat ? bar : 0);
  }

  /** Vue en relief ou à plat : la carte et les pions se redessinent, la caméra garde sa case. */
  private changeView(): void {
    if (!this.mapView || wantedView() === mapViewMode()) return;
    const cam = this.cameras.main;
    const at = pickCell(this.index, cam.midPoint.x, cam.midPoint.y);
    this.buildMap();
    if (!at) return;
    const p = gridToScreen(at.x, at.y, at.z);
    cam.centerOn(p.x, p.y);
  }

  /** Rogue Riders : tout le convoi tient à l'écran, la caméra n'a pas à suivre chacun. */
  private wholeConvoy(): boolean {
    if (!this.road) return false;
    const view = this.cameras.main.worldView;
    const end = lastSlotX(this.session.state) + 2;
    return [gridToScreen(0, 9.5, 1), gridToScreen(end, 9.5, 1)].every(
      (p) => p.x > view.left && p.x < view.right && p.y > view.top && p.y < view.bottom,
    );
  }

  /** Si le personnage actif passe sous la barre (ou trop près), la caméra remonte. */
  private keepActiveAboveHud(): void {
    const combat = this.session.state.combat;
    const v = combat ? this.views.get(combat.activeId) : undefined;
    if (!v || this.wholeConvoy()) return;
    const cam = this.cameras.main;
    const sy = (v.feet.y - cam.worldView.y) * cam.zoom;
    const limit = this.scale.height - this.hudBottom() - 160;
    if (sy > limit || sy < 90) this.centerOnSelection(true);
  }

  private get index(): MapIndex {
    if (!this.mapView) throw new Error('Carte non affichée.');
    return this.mapView.index;
  }

  private get busy(): boolean {
    return this.playing || this.anyMoving || this.transitioning || this.pendingTransition;
  }

  /**
   * Partis de la partie, mais pas encore de l'écran : à la fin d'un combat les règles retirent les
   * vaincus d'un coup, alors que leur dernier coup reste à jouer.
   */
  private readonly departed = new Map<string, Creature>();
  private present: readonly Creature[] = [];
  private noteDeparted(): void {
    const now = this.session.state.creatures;
    const ids = new Set(now.map((c) => c.id));
    for (const c of this.present) if (!ids.has(c.id)) this.departed.set(c.id, c);
    for (const id of ids) this.departed.delete(id);
    this.present = now;
  }

  private creature(id: string): Creature | undefined {
    return this.session.state.creatures.find((c) => c.id === id) ?? this.departed.get(id);
  }

  private labelOf(c: Creature): string {
    // Lot 7 : ouvrages sans lettre.
    if (c.structure) return '';
    const s = this.session.state;
    return c.id === s.survival?.boss?.creatureId ? 'BOSS' : labelAmong(c, s.creatures);
  }

  /** (Re)construit l'affichage de la carte courante et place les pions sans animation. */
  private buildMap(): void {
    const state = this.session.state;
    const index = this.session.world.maps[state.mapId];
    if (!index) throw new Error(`Carte inconnue : ${state.mapId}`);
    this.mapView?.destroy();
    setMapViewMode(wantedView());
    setFootPlaces(state.road?.walk?.places);
    this.mapView = new MapView(this, index);
    this.road?.destroy();
    this.road = state.road && state.mapId === ROAD_MAP ? new RoadView(this) : null;
    this.haltSeen = '';
    this.marks?.destroy();
    this.marks = state.road?.walk
      ? new FootMarks(this, plotOf(index.def.cells), actOf(state.road.trip))
      : null;
    // Sur la Route, les cartes vivent : des rapaces au-dessus, de la poussière dans le vent.
    this.life?.destroy();
    this.life = state.road
      ? new Ambience(this, state.road.walk ? plotOf(index.def.cells) : CONVOY_PLOT)
      : null;
    this.rolling = structuredClone(state.road?.vehicles ?? []);
    this.road?.setVehicles(this.rolling);
    this.fog.repaint();
    this.arrivals.clear();
    this.routes.clear();
    this.displayedMapId = state.mapId;
    for (const m of this.mist) {
      this.tweens.killTweensOf(m);
      m.destroy();
    }
    this.mist = this.road ? [] : chasmMist(this, this.mapView);
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (const c of state.creatures) {
      if (c.mapId !== state.mapId || (c.dead && c.side === 'enemy') || c.fallen) continue;
      this.views.set(c.id, this.newView(c, index));
    }
    this.addMissingViews();
    for (const v of this.npcViews.values()) v.destroy();
    this.npcViews.clear();
    for (const v of this.boxViews.values()) v.destroy();
    this.boxViews.clear();
    for (const v of this.trapViews.values()) v.destroy();
    this.trapViews.clear();
    for (const v of this.lightViews.values()) v.destroy();
    this.lightViews.clear();
    for (const v of this.ladderViews.values()) v.destroy();
    this.ladderViews.clear();
    for (const m of this.heardMarkers.values()) m.text.destroy();
    this.heardMarkers.clear();
    for (const t of this.droppedMarkers.values()) t.destroy();
    this.droppedMarkers.clear();
    this.awareness.clear();
    this.syncProps();
    this.syncAll(true);
    this.debug.refresh(index);
    this.preview.showHover(undefined, true);
    this.preview.clear();
    this.range.clear();
    this.area.clear();
    this.refreshZones();
    this.hoverKey = '';
    this.rangeKey = '#';
    this.present = this.session.state.creatures;
    this.lightActive();
    this.game.events.emit('map-displayed', index.def.id);
  }

  /** Lot 5 : personnages non joueurs (orientation, « ! » / « ? ») et coffres de la carte affichée. */
  private syncProps(): void {
    const s = this.session.state;
    const index = this.session.world.maps[this.displayedMapId];
    if (!index) return;
    for (const n of s.npcs) {
      if (n.mapId !== this.displayedMapId) continue;
      let v = this.npcViews.get(n.id);
      if (!v) {
        v = new NpcView(this, n, index);
        this.npcViews.set(n.id, v);
      }
      v.setFacing(n.facing);
      v.setMarker(questMarker(s.quests, n.id));
    }
    const here = new Set(
      s.containers.filter((b) => b.mapId === this.displayedMapId).map((b) => b.id),
    );
    for (const [id, v] of this.boxViews) {
      if (here.has(id)) continue;
      v.destroy();
      this.boxViews.delete(id);
    }
    for (const b of s.containers) {
      if (b.mapId !== this.displayedMapId) continue;
      const v = this.boxViews.get(b.id) ?? new ContainerView(this, b, index);
      this.boxViews.set(b.id, v);
      v.setEmpty(b.items.length === 0 && b.money === 0);
    }
    // Lot 7 : pièges (chausse-trappes).
    const traps = (s.traps ?? []).filter((t) => t.mapId === this.displayedMapId);
    for (const [id, v] of this.trapViews) {
      if (traps.some((t) => t.id === id)) continue;
      v.destroy();
      this.trapViews.delete(id);
    }
    for (const t of traps)
      if (!this.trapViews.has(t.id)) this.trapViews.set(t.id, new TrapView(this, t, index));
    for (const t of traps) this.trapViews.get(t.id)?.setSpent(!!t.spent);
    // Lot 8 : sources de lumière visibles (braseros de la carte, orbes de Lumière).
    const lights = lightSources(s, this.session.world, this.displayedMapId).filter(
      (l) => !l.holderId,
    );
    for (const [id, v] of this.lightViews) {
      const l = lights.find((x) => x.id === id);
      if (l && samePos(l.pos, v.pos)) continue;
      v.destroy();
      this.lightViews.delete(id);
    }
    for (const l of lights)
      if (!this.lightViews.has(l.id))
        this.lightViews.set(
          l.id,
          new LightView(
            this,
            l.id,
            l.pos,
            index,
            l.id.startsWith('lumiere-')
              ? 'orb'
              : l.id.startsWith('torche-')
                ? 'torch'
                : l.id.startsWith('lampe-')
                  ? 'lamp'
                  : 'brazier',
          ),
        );
    for (const v of this.lightViews.values())
      v.setFallen(
        s.creatures.some(
          (c) => c.structure && c.dead && c.mapId === this.displayedMapId && samePos(c.pos, v.pos),
        ),
      );
  }

  private npcAt(wx: number, wy: number, cell: Cell | undefined): NpcState | undefined {
    const s = this.session.state;
    const hit = [...this.npcViews.values()].find((v) => v.hitTest(wx, wy));
    const id = hit?.id ?? cell?.npcId;
    return id ? s.npcs.find((n) => n.id === id) : undefined;
  }

  private containerAt(wx: number, wy: number, cell: Cell | undefined): ContainerState | undefined {
    const s = this.session.state;
    const hit = [...this.boxViews.values()].find((v) => v.hitTest(wx, wy));
    if (hit) return s.containers.find((b) => b.id === hit.id);
    if (!cell) return undefined;
    return s.containers.find(
      (b) => b.mapId === s.mapId && b.pos.x === cell.x && b.pos.y === cell.y,
    );
  }

  /** Héros qui va parler ou fouiller : le premier sélectionné que ce joueur commande. */
  private actingHero(): Creature | undefined {
    const s = this.session.state;
    const id = s.selectedIds.find((x) => this.session.canControl(x));
    const c = id ? this.creature(id) : undefined;
    return c && canAct(c) ? c : undefined;
  }

  /**
   * Déplacements pour amener le héros au contact de `target` (le groupe sélectionné suit), ou
   * [] s'il y est déjà ; null si aucune case voisine n'est accessible.
   */
  private approach(hero: Creature, target: Pos): Intent[] | null {
    const s = this.session.state;
    if (nextTo(hero, { mapId: s.mapId, pos: target })) return [];
    const living = s.creatures.filter((c) => c.mapId === s.mapId && !c.dead);
    let best: { cell: Cell; cost: number } | undefined;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        for (const cell of this.index.cellsAt(target.x + dx, target.y + dy)) {
          if (!cell.walkable || living.some((c) => c.id !== hero.id && samePos(c.pos, cell)))
            continue;
          const r = findPath(this.index, hero.pos, cell, {
            isOccupied: (c) => living.some((ch) => ch.id !== hero.id && samePos(ch.pos, c)),
            isBlocked: (c) =>
              living.some(
                (ch) =>
                  (ch.side === 'enemy' || (!!ch.structure && !ch.doorOpen)) && samePos(ch.pos, c),
              ),
            speedFeet: hero.speedFeet,
          });
          if (r && (!best || r.costFeet < best.cost)) best = { cell, cost: r.costFeet };
        }
      }
    }
    if (!best) return null;
    const ids = [
      hero.id,
      ...s.selectedIds.filter((x) => x !== hero.id && this.session.canControl(x)),
    ];
    const plan = planGroupMove(this.session.world, s, ids, best.cell);
    return plan ? plan.intents : null;
  }

  private get panels(): GamePanels | undefined {
    return this.registry.get('panels') as GamePanels | undefined;
  }

  /** Clic sur un personnage non joueur : on s'approche et on lui parle. */
  private talkTo(npc: NpcState): void {
    const hero = this.actingHero();
    if (!hero) {
      this.game.events.emit('toast', 'Sélectionnez d’abord un héros que vous pouvez jouer.');
      return;
    }
    const moves = this.approach(hero, npc.pos);
    if (!moves) {
      this.game.events.emit('toast', `Impossible d’atteindre ${npcDef(npc.id).name}.`);
      return;
    }
    const r = this.session.dispatch([
      ...moves,
      { type: 'talk', creatureId: hero.id, npcId: npc.id },
    ]);
    if (r.rejected[0]) this.game.events.emit('toast', r.rejected[0]);
  }

  /** Clic sur un coffre ou un tas de butin : on s'approche et on ouvre la fouille. */
  private search(box: ContainerState): void {
    const hero = this.actingHero();
    if (!hero) {
      this.game.events.emit('toast', 'Sélectionnez d’abord un héros que vous pouvez jouer.');
      return;
    }
    const moves = this.approach(hero, box.pos);
    if (!moves) {
      this.game.events.emit('toast', `Impossible d’atteindre ${box.name}.`);
      return;
    }
    if (moves.length > 0) {
      const r = this.session.dispatch(moves);
      if (r.rejected[0]) {
        this.game.events.emit('toast', r.rejected[0]);
        return;
      }
    }
    this.panels?.openLoot(box.id, hero.id);
  }

  /** Graisse posée sur la carte affichée ; lot 10 : Ténèbres (globe noir). */
  private refreshZones(): void {
    if (!this.mapView) return;
    const s = this.session.state;
    const here = s.zones.filter((z) => z.mapId === s.mapId);
    const cells = here.filter((z) => z.kind === 'grease').flatMap((z) => z.cells);
    if (cells.length === 0) this.zones.clear();
    else this.zones.show(this.index, cells, GREASE_COLOR, 0.55);
    this.zoneArt.sync(
      this.index,
      here.filter((z) => ZoneArt.draws(z.kind)),
    );
    // La nuit de Rogue Riders a son propre dessin (render/roadView.ts).
    const dark = here
      .filter((z) => z.kind === 'darkness' && z.id !== NIGHT_ZONE)
      .flatMap((z) => z.cells);
    if (dark.length === 0) this.darkZones.clear();
    else this.darkZones.show(this.index, dark, DARKNESS_COLOR, 0.7);
    const omen = (
      s.survival?.mapId === s.mapId ? [...omenCells(s), ...fuseCells(s), ...potZones(s)] : []
    ).flatMap((p) => this.index.cellsAt(p.x, p.y).filter((c) => c.walkable));
    if (omen.length === 0) this.omenZone.clear();
    else this.omenZone.show(this.index, omen, OMEN_COLOR, 0.8);
  }

  /** Ascendance choisie pour le magicien de la survie : elle décide de sa figurine. */
  private get heroAncestry(): string | undefined {
    return heroLook(this.session.state);
  }

  /** L'apparence du magicien de la survie suit l'ascendance choisie : son pion est refait. */
  private refreshHeroArt(): void {
    const run = this.session.state.survival;
    if (!run) return;
    this.refreshArt(this.creature(run.heroId));
    // Rogue Riders : un autre pilote a pris les rênes.
    const step = this.session.state.road?.step;
    if (step === 'crew' || step === 'halt')
      this.refreshArt(this.session.state.creatures.find((c) => isPilot(c.templateId)));
  }
  private refreshArt(c: Creature | undefined): void {
    const v = c ? this.views.get(c.id) : undefined;
    if (!c || !v || !this.mapView || v.moving) return;
    const fig = figureOf(this, c, this.heroAncestry);
    if (!fig || fig.key === v.art) return;
    v.destroy();
    this.views.set(c.id, this.newView(c, this.index));
  }

  /** Lot 7 : pions des créatures convoquées apparues depuis (ou présentes au chargement). */
  private addMissingViews(): void {
    const state = this.session.state;
    if (!this.mapView || this.displayedMapId !== state.mapId) return;
    for (const c of state.creatures) {
      if (c.mapId !== state.mapId || c.dead || this.views.has(c.id)) continue;
      this.views.set(c.id, this.newView(c, this.index));
    }
  }

  /** Nouveaux venus entre deux vagues : ils apparaissent en fondu, et la caméra va au renfort. */
  private welcome(): void {
    const known = new Set(this.views.keys());
    this.addMissingViews();
    const s = this.session.state;
    let n = 0;
    for (const [id, v] of this.views) {
      if (known.has(id)) continue;
      const c = this.creature(id);
      if (!c) continue;
      v.setRiding(this.rideOf(c));
      v.sync(c, maxHpOf(this.session.world, c), !!s.combat);
      if (c.structure || c.side !== 'party') continue;
      v.appear(n * 180);
      if (n === 0) sound.play('bienfait', { volume: 0.7 });
      if (c.companion) this.lookAt(v.feet.x, v.feet.y, true);
      this.float(c, c.companion ? `${c.name} vous rejoint` : 'Une recrue', '#cfe7a8', 15);
      n++;
    }
  }

  /** Survie, étape D : échelles dressées, posées du côté de l'assaillant. */
  private syncLadders(): void {
    const s = this.session.state;
    const map = survivalMapOf(s);
    const placed = this.displayedMapId === s.mapId ? (s.survival?.siege?.placed ?? []) : [];
    const walls = s.creatures.filter((c) => placed.includes(c.id) && !c.dead);
    for (const [id, img] of this.ladderViews) {
      if (walls.some((w) => w.id === id)) continue;
      img.destroy();
      this.ladderViews.delete(id);
    }
    for (const w of walls) {
      if (this.ladderViews.has(w.id)) continue;
      const out = [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 },
      ].find(
        (d) =>
          !map.inside({ x: w.pos.x + d.x, y: w.pos.y + d.y }) &&
          this.index.cellAt(w.pos.x + d.x, w.pos.y + d.y, 0)?.walkable,
      );
      const cell = out ? this.index.cellAt(w.pos.x + out.x, w.pos.y + out.y, 0) : undefined;
      if (!out || !cell) continue;
      const a = gridToScreen(w.pos.x + out.x * 0.55, w.pos.y + out.y * 0.55, cell.z);
      const img = addDecor(this, 'echelle', a.x, a.y);
      if (!img) continue;
      // L'échelle s'appuie vers la palissade ; derrière elle quand l'assaillant est derrière.
      img
        .setFlipX(out.y !== 0)
        .setDepth(depthOf(w.pos.x, w.pos.y, cell.z, true) + (out.x + out.y > 0 ? 8 : -8));
      this.ladderViews.set(w.id, img);
    }
  }

  /** Lot 7 : les pions des créatures qui ont quitté la partie (convocations renvoyées). */
  private removeGoneViews(): void {
    // Entre deux vagues, les corps quittent la place.
    const run = this.session.state.survival;
    const tidy = !!run && !this.session.state.combat && run.phase !== 'fight';
    const ids = new Set(
      this.session.state.creatures
        // Le cœur que Cendre a ramassé n'est plus sur son socle.
        .filter(
          (c) =>
            c.mapId !== CARRIED_MAP && c.mapId !== ROADSIDE && (!tidy || c.structure || !c.dead),
        )
        .map((c) => c.id),
    );
    for (const [id, v] of this.views) {
      if (ids.has(id)) continue;
      v.destroy();
      this.views.delete(id);
    }
  }

  /** Aligne tous les pions sur l'état (PV, états, positions des pions immobiles, anneaux). */
  private syncAll(snap = false): void {
    this.refreshHeroArt();
    this.frameHalt();
    const state = this.session.state;
    const combat = state.combat;
    this.removeGoneViews();
    this.syncLadders();
    // Survie : la garnison connaît le terrain qu'elle défend.
    const onSurvivalMap =
      !!state.survival &&
      state.survival.phase !== 'setup' &&
      this.displayedMapId === survivalMapOf(state).id;
    if (onSurvivalMap && this.mapView) this.fog.learnAll(this.mapView.index);
    for (const m of this.mist) m.setVisible(onSurvivalMap);
    this.syncArrivals();
    if (this.mapView && this.displayedMapId === state.mapId)
      this.fog.refresh(
        state,
        this.session.world,
        this.mapView,
        (id) => this.session.canControl(id),
        this.garrison(),
      );
    // Pont coupé : ses planches disparaissent ; retendu, elles reviennent.
    if (state.survival && this.displayedMapId === state.mapId)
      for (const b of survivalMapOf(state).bridges) {
        const cut = isCut(state, b.cells);
        for (const [x, y] of b.cells)
          this.mapView
            ?.recordAt(x, y, 1)
            ?.image.setVisible(!cut && this.fog.known(this.index, { x, y, layer: 1 }));
      }
    this.road?.sync(state);
    this.marks?.sync(state);
    // À pied : ce que l'on n'a pas repéré ne se voit pas.
    const walk = this.marks ? state.road?.walk : undefined;
    if (walk)
      spotsOf(walk.id).forEach((p, i) => {
        const r = this.mapView?.records.find((x) => x.cell.x === p.x && x.cell.y === p.y);
        r?.prop?.setVisible(isFound(walk, i));
      });
    this.frameDuel();
    const doubled = state.survival?.works?.herses ?? [];
    // La bête sort de sa Cage.
    const loose = state.road?.loosed && this.creature('bete-cage');
    if (loose && !loose.dead && !this.views.has(loose.id)) this.addMissingViews();
    // Rogue Riders : leur char n'a pas encore glissé à l'écran ; ils partiront avec lui.
    const waiting = new Set(
      snap
        ? []
        : [
            ...this.gliding,
            ...this.queue.flatMap((e) => (e.type === 'vehicleMoved' ? e.riders : [])),
          ],
    );
    for (const c of state.creatures) {
      const v = this.views.get(c.id);
      if (!v) continue;
      v.setRiding(this.rideOf(c));
      if (c.structure === 'door') v.setNote(c.barred && !c.dead ? 'Barrée' : '');
      if (c.structure === 'gate')
        v.setNote(c.templateId !== 'herse' && doubled.some((h) => h.id === c.id) ? 'Herse' : '');
      v.sync(
        c,
        this.session.world.templates[c.templateId] ? maxHpOf(this.session.world, c) : 1,
        !!combat && (combat.order.includes(c.id) || !!c.summon || !!c.structure || !!c.mount),
      );
      if (!waiting.has(c.id) && (snap || !v.moving) && !samePos(v.gridPos, c.pos))
        v.snapTo(c.pos, c.facing);
      else if (!v.moving) v.setFacing(c.facing);
      v.setRing(
        combat
          ? combat.activeId === c.id && !combat.outcome
            ? 'active'
            : 'none'
          : state.selectedIds.includes(c.id)
            ? 'selected'
            : 'none',
      );
    }
  }

  /**
   * Question de réaction : les deux combattants en cause sont encadrés, et la vue les montre s'ils
   * sont hors champ ou sous la fenêtre.
   */
  private frameDuel(): void {
    const p = this.session.state.pendingReaction;
    const intent = p?.intent;
    const other =
      p?.question.otherId ?? (intent && 'targetId' in intent ? intent.targetId : undefined);
    const ids = p ? [p.question.creatureId, ...(other ? [other] : [])] : [];
    const key = p ? `${p.before.rev}|${p.answers.length}|${ids.join('|')}` : '';
    if (key === this.duelKey) return;
    this.duelKey = key;
    this.duelIds = ids;
    this.drawDuel();
    const spots = this.duelSpots();
    if (spots.length === 0) return;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const low = view.bottom - (this.hudBottom() + PROMPT_H) / cam.zoom;
    const seen = spots.every(
      ({ v }) =>
        v.feet.x > view.x + 60 &&
        v.feet.x < view.right - 60 &&
        v.feet.y - 80 > view.y + 90 / cam.zoom &&
        v.feet.y < low,
    );
    if (!seen)
      this.lookAt(
        spots.reduce((n, s) => n + s.v.feet.x, 0) / spots.length,
        spots.reduce((n, s) => n + s.v.feet.y, 0) / spots.length + 40 / cam.zoom,
        true,
      );
  }

  private duelSpots(): { v: CharacterView; foe: boolean }[] {
    return this.duelIds.flatMap((id) => {
      const v = this.views.get(id);
      return v?.container.visible ? [{ v, foe: this.creature(id)?.side === 'enemy' }] : [];
    });
  }

  /** Coins de cadre autour des pions en cause ; redessinés à chaque image, ils suivent la marche. */
  private drawDuel(): void {
    const g = (this.duel ??= this.add.graphics().setDepth(DUEL_DEPTH));
    g.clear();
    g.setAlpha(0.7 + 0.3 * Math.sin(this.time.now / 160));
    for (const { v, foe } of this.duelSpots()) {
      const { x, y } = v.feet;
      const [w, h, k] = [30, 78, 13];
      const [l, r, t, b] = [x - w, x + w, y - h, y + 14];
      g.lineStyle(3, foe ? 0xff6a5a : 0xffe9ae, 1);
      for (const [cx, cy, sx, sy] of [
        [l, t, 1, 1],
        [r, t, -1, 1],
        [l, b, 1, -1],
        [r, b, -1, -1],
      ] as const)
        g.beginPath()
          .moveTo(cx + sx * k, cy)
          .lineTo(cx, cy)
          .lineTo(cx, cy + sy * k)
          .strokePath();
    }
  }
  private duelKey = '';
  private duelIds: string[] = [];
  private duel: Phaser.GameObjects.Graphics | null = null;

  /** Les fils de la Couturière, tendus entre les ennemis qu'ils tiennent. */
  private drawThreads(): void {
    const s = this.session.state;
    const threads = s.combat?.threads ?? [];
    if (threads.length === 0 && !this.seam) return;
    const g = (this.seam ??= this.add.graphics().setDepth(1_850_000));
    g.clear();
    for (const ids of threads) {
      const ends = ids.flatMap((id) => {
        const v = this.views.get(id);
        return v?.container.visible ? [{ x: v.feet.x, y: v.feet.y - 26 }] : [];
      });
      ends.slice(1).forEach((b, i) => {
        const a = ends[i];
        if (!a) return;
        const sag = 10 + Math.hypot(b.x - a.x, b.y - a.y) * 0.08;
        const curve = new Phaser.Curves.QuadraticBezier(
          new Phaser.Math.Vector2(a.x, a.y),
          new Phaser.Math.Vector2((a.x + b.x) / 2, (a.y + b.y) / 2 + sag),
          new Phaser.Math.Vector2(b.x, b.y),
        );
        g.lineStyle(5, 0x140609, 0.65);
        curve.draw(g, 24);
        g.lineStyle(2.4, 0xd8445e, 1);
        curve.draw(g, 24);
      });
      for (const e of ends) {
        g.fillStyle(0x140609, 0.8).fillCircle(e.x, e.y, 5);
        g.fillStyle(0xd8445e, 1).fillCircle(e.x, e.y, 3);
      }
    }
  }
  private seam: Phaser.GameObjects.Graphics | null = null;

  /** Cendre : la lueur du cœur, dans sa poitrine ; plus il est abîmé, plus il bat vite. */
  private drawEmber(now: number): void {
    const s = this.session.state;
    const id = bearerOf(s)?.id;
    const v = id ? this.views.get(id) : undefined;
    if (!v && !this.ember) return;
    const g = (this.ember ??= this.add.graphics().setBlendMode(Phaser.BlendModes.ADD));
    g.clear();
    const heart = this.creature(s.survival?.heartId ?? '');
    if (!v?.container.visible || !heart || heart.dead) return;
    const left = heart.hp / Math.max(1, maxHpOf(this.session.world, heart));
    const beat = Math.pow(Math.abs(Math.sin(now / (260 + 420 * left))), 3);
    g.setDepth(v.depth + 1);
    const at = { x: v.feet.x, y: v.feet.y - 42 };
    g.fillStyle(0xff4a1c, 0.1 + 0.1 * beat).fillCircle(at.x, at.y, 17 + 6 * beat);
    g.fillStyle(0xff7a30, 0.22 + 0.2 * beat).fillCircle(at.x, at.y, 9 + 3 * beat);
    g.fillStyle(0xffd08a, 0.5 + 0.4 * beat).fillCircle(at.x, at.y, 3.5 + 1.5 * beat);
  }
  private ember: Phaser.GameObjects.Graphics | null = null;

  /** Les planches du pont se brisent et tombent dans la brume. */
  private breakBridge(id: string): void {
    const b = survivalMapOf(this.session.state).bridges.find((x) => x.id === id);
    if (!b) return;
    b.cells.forEach(([x, y], i) => {
      const image = this.mapView?.recordAt(x, y, 1)?.image;
      if (!image?.visible) return;
      const plank = this.add
        .image(image.x, image.y, image.texture.key, image.frame.name)
        .setOrigin(image.originX, image.originY)
        .setScale(image.scaleX, image.scaleY)
        .setTint(image.tintTopLeft)
        .setDepth(image.depth);
      image.setVisible(false);
      const side = i % 2 ? 1 : -1;
      this.tweens.add({
        targets: plank,
        y: plank.y + 210,
        x: plank.x + side * (14 + (i % 3) * 9),
        angle: side * (24 + (i % 3) * 14),
        alpha: 0,
        delay: 40 * (i % 5),
        duration: 900,
        ease: 'Quad.easeIn',
        onComplete: () => plank.destroy(),
      });
    });
  }

  /** Survie : flèches des côtés attaqués, avant la vague puis pendant ses deux premiers rounds. */
  private syncArrivals(): void {
    const s = this.session.state;
    const map = this.mapView?.index;
    // Les flèches servent à préparer : la vague partie, elles cacheraient ceux qui arrivent.
    const sides = !!s.combat || !map || !!this.tour ? null : arrivalSides(s);
    if (!sides || !map || map.def.id !== survivalMapOf(s).id) {
      this.arrivals.clear();
      this.routes.clear();
      return;
    }
    this.routes.show(map, enemyRoutes(s, this.session.world));
    const at = sides.flatMap((side) => {
      const p = map.def.spawns[side];
      return p ? [{ x: p.x, y: p.y, name: sideName(s, this.session.world, side) }] : [];
    });
    this.arrivals.show(map, at, heartCell(s, survivalMapOf(s).heart));
  }

  // -------------------------------------------------------------------------
  // Rogue Riders : véhicules

  /**
   * Tout le convoi à l'écran, au zoom qu'il faut. `covered` : hauteur cachée en bas par une fenêtre ;
   * `panel` : la halte occupe la gauche.
   */
  private frameRoad(covered = 0, panel = false): void {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    const left = panel ? this.panelPx() : 0;
    // De Grand-Mère à la place derrière le dernier wagon, plus un char.
    const end = lastSlotX(this.session.state) + 4;
    // Et le bandeau de la poursuite, en haut.
    const top = panel ? 0 : 70;
    // Un écran très large serait trop bas : les deux bords de la route doivent tenir aussi.
    let zoom = Phaser.Math.Clamp(
      Math.min(
        ((width - left) * (panel ? 44 : 33)) / 2050 / end,
        (height - top) / ((end + 19) * 16 + 60),
      ),
      ROAD_ZOOM_MIN,
      ROAD_ZOOM_MAX,
    );
    const near =
      panel ||
      TALKING.includes(this.session.state.road?.step ?? '') ||
      this.session.state.road?.rider
        ? 1
        : this.closer;
    if (near === 1) this.closer = 1;
    zoom *= near;
    this.framed = { covered, panel, key: this.frameKey() };
    cam.zoomTo(zoom, 700, 'Sine.easeInOut', true);
    const at = gridToScreen(end / 2 - 0.5, 10.6, 1);
    this.cameraCtl.centerOn(at.x - left / 2 / zoom, at.y + (covered - top) / 2 / zoom, true);
  }

  private framed: { covered: number; panel: boolean; key: string } | null = null;
  private readonly panelPx = (): number => Math.min(580, this.scale.width * 0.4);
  /** Ce qui change le cadre : la longueur du convoi et la taille de la fenêtre. */
  private frameKey(): string {
    return `${lastSlotX(this.session.state)}|${this.scale.width}x${this.scale.height}`;
  }

  /** La carte, ou le convoi sur la Route : la souris au bord ne pousse pas la vue plus loin. */
  private viewLimits(): ViewLimits {
    const { width, height } = this.index.def;
    const w = this.road ? Math.min(width, lastSlotX(this.session.state) + 8) : width;
    return {
      left: gridToScreen(0, height, 0).x,
      right: gridToScreen(w, 0, 0).x,
      top: gridToScreen(0, 0, 0).y,
      bottom: gridToScreen(w, height, 0).y,
    };
  }

  /** Vue figée : le jeu cadre la Route ; partout ailleurs, le zoom ne bouge pas. */
  private keepFraming(): void {
    const cam = this.cameras.main;
    if (!this.road) {
      this.framed = null;
      if (cam.zoom === FIXED_ZOOM) return;
      cam.zoomEffect.reset();
      cam.setZoom(FIXED_ZOOM);
      return;
    }
    if (this.busy || this.wasAt || this.framed?.key === this.frameKey()) return;
    const step = this.session.state.road?.step ?? '';
    const last = this.framed ?? {
      covered: step === 'salvo' ? 120 : TALKING.includes(step) ? 310 : 0,
      panel: HALTED.includes(step),
    };
    this.frameRoad(last.covered, last.panel);
  }

  /** À pied : l'équipe va jusqu'à cet endroit. */
  private footGo(i: number): void {
    const s = this.session.state;
    const p = s.road?.walk ? spotsOf(s.road.walk.id)[i] : undefined;
    const lead = this.creature(s.selectedIds[0] ?? '') ?? this.creature(s.survival?.heroId ?? '');
    if (!p || !lead || s.combat) return;
    const plan = this.approach(lead, p);
    if (!plan) return void this.game.events.emit('toast', 'Aucun chemin n’y mène.');
    if (plan.length > 0) this.session.dispatch(plan);
    const at = gridToScreen(p.x, p.y, 1);
    this.cameraCtl.centerOn(at.x - 180 / this.cameras.main.zoom, at.y, true);
  }

  /** À l'arrêt, le convoi entier à droite de la fenêtre ; il se recadre quand il s'allonge. */
  private frameHalt(): void {
    const road = this.session.state.road;
    if (road?.walk && this.marks && this.haltSeen !== road.walk.id) {
      // À pied : la carte entière, à droite de la liste.
      this.haltSeen = road.walk.id;
      const { width, height } = this.index.def;
      const left = this.panelPx();
      this.keepFraming();
      const at = gridToScreen(width / 2, height / 2, 0);
      this.cameraCtl.centerOn(at.x - left / 2 / this.cameras.main.zoom, at.y, false);
    }
    if (road?.step === 'salvo' && !this.busy) {
      const now = `place${road.trip?.at ?? road.stage ?? ''}`;
      if (now !== this.haltSeen) this.frameRoad(120);
      this.haltSeen = now;
    }
    const told = !!road && (TALKING.includes(road.step) || !!road.rider);
    if (!road || (!told && !HALTED.includes(road.step)) || this.queue.length > 0) return;
    const key = `${road.step}${road.stage ?? 1}:${road.vehicles.length}${told ? '!' : ''}`;
    if (key === this.haltSeen) return;
    this.haltSeen = key;
    this.frameRoad(told ? 310 : 0, !told);
  }
  private haltSeen = '';

  // Lot D : la caméra va voir, puis revient d'où elle était.
  private wasAt: { x: number; y: number; zoom: number } | null = null;

  private goSee(at: Pt, ms = 380): void {
    if (this.skipFrom) return;
    const cam = this.cameras.main;
    this.wasAt ??= { x: cam.midPoint.x, y: cam.midPoint.y, zoom: cam.zoom };
    cam.pan(at.x, at.y, ms, 'Sine.easeInOut', true);
  }

  private lookBack(): void {
    const at = this.wasAt;
    if (!at) return;
    this.wasAt = null;
    const cam = this.cameras.main;
    cam.pan(at.x, at.y, 450, 'Sine.easeInOut', true);
    if (cam.zoom !== at.zoom) cam.zoomTo(at.zoom, 450, 'Sine.easeInOut', true);
  }

  private readonly assault = new Assault();
  /** Ce combat a déjà eu son entrée en scène. */
  private announced = false;

  /** Ils sont là : musique, coup d'œil sur eux, leur nom, puis retour sur les nôtres. */
  private openFight(done: () => void, wave?: number): void {
    const s = this.session.state;
    sound.setMood(moodOf(s));
    if (this.skipFrom) return done();
    if (!wave) sound.play(moodOf(s) === 'boss' ? 'boss-arrive' : 'cor-vague', { duck: true });
    const foes = s.creatures.filter(
      (c) => c.side === 'enemy' && !c.dead && c.mapId === s.mapId && !c.structure,
    );
    const seen = foes.flatMap((c) => {
      const v = this.views.get(c.id);
      return v?.container.visible ? [v.feet] : [];
    });
    if (seen.length > 0) {
      const mid = (k: 'x' | 'y'): number => seen.reduce((n, p) => n + p[k], 0) / seen.length;
      this.goSee({ x: mid('x'), y: mid('y') }, 700);
      if (this.road) sound.play('roues', { volume: 0.8 });
    }
    // Le temps se suspend pendant qu'on les découvre.
    if (this.road) {
      this.setPace(SLOW);
      this.moaned.clear();
      const loved = s.creatures.find(
        (c) => !c.dead && !!c.companion && s.road?.flags?.includes(`${c.companion}-coeur`),
      );
      const hers = !!loved && Math.random() < 0.5;
      const who = hers ? loved : this.creature(s.survival?.heroId ?? '');
      window.setTimeout(() => this.bark(who, hers ? 'coeur' : 'debut', true), 500);
    }
    const back = window.setTimeout(() => this.lookBack(), 1700);
    this.assault.play(s, this.session.world, assaultText(s, wave), () => {
      window.clearTimeout(back);
      if (this.pace === SLOW) this.setPace(1);
      this.lookBack();
      done();
    });
  }

  /** Le choc des deux camps. */
  private clash(): void {
    sound.setMood(moodOf(this.session.state));
    sound.play('combat', { duck: true });
    this.cameras.main.shake(420, 0.011);
  }

  /** Ralenti d'une seconde : un moment qu'il ne faut pas rater. */
  private linger(ms = 1000): void {
    this.setPace(SLOW);
    window.setTimeout(() => {
      if (this.pace === SLOW) this.setPace(1);
    }, ms);
  }

  /** Un char ou un wagon se disloque : on y va, il éclate au ralenti. */
  private crash(id: string, next: () => void): void {
    const v = this.rolling.find((x) => x.id === id);
    if (!v || this.skipFrom) return this.rollOut(id, next);
    const at = middleOf(v);
    // Plusieurs d'un coup, contre un pont : un seul ralenti.
    const first = !this.wrecks;
    this.wrecks = true;
    this.goSee(at, 320);
    this.time.delayedCall(first ? 340 : 160, () => {
      if (first) this.linger();
      this.cameras.main.shake(first ? 620 : 300, first ? 0.014 : 0.008);
      sound.play('rocher', { volume: 1 });
      sound.play('pont-coupe', { volume: 0.9 });
      this.fx.flare({ ...at, depth: 2_300_000 }, 0xffb04a, 260, 520, 0.8);
      wreckage(this, at, vehicleSize(v.kind).w * 110);
      this.rollOut(id, () => this.time.delayedCall(first ? 380 : 120, next));
    });
  }
  private wrecks = false;

  /** Redessine les cases d'après les véhicules affichés, en gardant les pions. */
  private redrawRoad(): void {
    const base = this.session.world.maps[ROAD_MAP];
    if (!this.road || !base || !this.mapView) return;
    const index = roadIndex(base, this.rolling, this.session.state.road?.scene);
    if (index !== this.mapView.index) {
      const painter = this.mapView.release();
      this.mapView = new MapView(this, index, painter);
      this.fog.repaint();
      this.debug.refresh(index);
      this.hoverKey = '';
      this.rangeKey = '#';
      for (const v of this.views.values()) {
        v.setIndex(index);
        if (!this.gliding.has(v.id)) v.reseat();
      }
    }
    this.road.setVehicles(this.rolling);
  }

  /** Les animations sont finies : la carte affichée est celle de la partie. */
  private catchUpRoad(): void {
    const now = this.session.state.road?.vehicles;
    if (!this.road || !now) return;
    this.rolling = structuredClone(now);
    this.redrawRoad();
    this.refreshZones();
  }

  /** Planches jetées ou tranchées : visibles dès l'annonce. */
  private catchUpHooks(): void {
    const now = this.session.state.road?.vehicles ?? [];
    let changed = false;
    for (const v of this.rolling) {
      const hooked = !!now.find((x) => x.id === v.id)?.hooked;
      if (!!v.hooked === hooked) continue;
      if (hooked) v.hooked = true;
      else delete v.hooked;
      changed = true;
    }
    if (changed) this.redrawRoad();
  }

  /** Ce qui compose un véhicule à l'écran : ses cases, et ceux qu'il porte. */
  private partsOf(id: string): { tiles: Phaser.GameObjects.Image[]; riders: CharacterView[] } {
    const v = this.rolling.find((x) => x.id === id);
    if (!v) return { tiles: [], riders: [] };
    const cells = new Set(vehicleCells(v).map((c) => `${c.x},${c.y}`));
    const tiles = (this.mapView?.records ?? [])
      .filter((r) => cells.has(`${r.cell.x},${r.cell.y}`))
      .flatMap((r) => [r.image, ...(r.prop ? [r.prop] : []), ...r.rims]);
    const riders = [...this.views.values()].filter(
      (x) => vehicleAt({ road: { ...roadOf(this.session.state), vehicles: [v] } }, x.gridPos) === v,
    );
    return { tiles, riders };
  }

  /** Pions portés par un char qui glisse : rien ne les replace avant la fin (syncAll). */
  private readonly gliding = new Set<string>();

  /** Fait glisser un véhicule de `by` cases (à partir de `from`), sans changer la carte. */
  private slide(id: string, from: Pt, by: Pt, ms: number, ease: string, done?: () => void): void {
    const { tiles, riders } = this.partsOf(id);
    for (const r of riders) this.gliding.add(r.id);
    const all = [...tiles, ...riders.map((r) => r.container)];
    const rest = all.map((o) => ({ o, x: o.x, y: o.y }));
    const k = { t: 0 };
    const at = (): void => {
      const x = from.x + by.x * k.t;
      const y = from.y + by.y * k.t;
      const d = gridToScreen(x, y, 0);
      for (const r of rest) if (r.o.active) r.o.setPosition(r.x + d.x, r.y + d.y);
      this.road?.offsets.set(id, { x, y });
    };
    at();
    this.tweens.add({
      targets: k,
      t: 1,
      duration: ms,
      ease,
      onUpdate: at,
      onComplete: () => {
        this.road?.offsets.delete(id);
        for (const r of riders) this.gliding.delete(r.id);
        done?.();
      },
    });
  }

  /** Les chars et ceux qu'ils portent, ensemble ; `next` quand tout est en place. */
  private slideVehicles(
    batch: Extract<GameEvent, { type: 'vehicleMoved' }>[],
    next: () => void,
  ): void {
    if (!this.road || this.skipFrom) {
      for (const e of batch) this.shiftRolling(e);
      this.redrawRoad();
      return next();
    }
    // Un équipage déjà posé à l'arrivée repart de là où son char est encore.
    for (const e of batch)
      for (const id of e.riders) {
        const v = this.views.get(id);
        if (!v || v.moving || this.aboard(e.vehicleId, v.gridPos)) continue;
        const was = {
          x: v.gridPos.x + e.from.x - e.to.x,
          y: v.gridPos.y + e.from.y - e.to.y,
          layer: v.gridPos.layer,
        };
        if (this.aboard(e.vehicleId, was)) v.snapTo(was, this.creature(id)?.facing ?? 0);
      }
    const ms = 850;
    let left = batch.length;
    const crews = batch.map((b) => ({
      b,
      riders: this.partsOf(b.vehicleId).riders.map((r) => ({ r, p: r.gridPos })),
    }));
    for (const e of batch)
      this.slide(
        e.vehicleId,
        { x: 0, y: 0 },
        { x: e.to.x - e.from.x, y: e.to.y - e.from.y },
        ms,
        'Sine.easeInOut',
        () => {
          left -= 1;
          if (left > 0) return;
          for (const { b } of crews) this.shiftRolling(b);
          this.redrawRoad();
          for (const { b, riders } of crews)
            for (const { r, p } of riders)
              r.snapTo(
                { x: p.x + b.to.x - b.from.x, y: p.y + b.to.y - b.from.y, layer: p.layer },
                this.creature(r.id)?.facing ?? 0,
              );
          this.fog.refresh(
            this.session.state,
            this.session.world,
            this.mapView as MapView,
            (id) => this.session.canControl(id),
            this.garrison(),
          );
          next();
        },
      );
    this.say({ sound: 'rocher', volume: 0.25 });
  }

  /** Cette case est-elle à bord de ce véhicule, là où l'écran le montre ? */
  private aboard(id: string, p: Pt): boolean {
    const v = this.rolling.find((x) => x.id === id);
    return !!v && vehicleAt({ road: { ...roadOf(this.session.state), vehicles: [v] } }, p) === v;
  }

  private shiftRolling(e: Extract<GameEvent, { type: 'vehicleMoved' }>): void {
    const v = this.rolling.find((x) => x.id === e.vehicleId);
    if (!v) return;
    v.x = e.to.x;
    v.y = e.to.y;
  }

  /** Un char remonte de l'arrière. */
  private rollIn(id: string, next: () => void): void {
    if (this.skipFrom) return next();
    this.slide(id, { x: 12, y: 0 }, { x: -12, y: 0 }, 900, 'Cubic.easeOut', next);
  }

  /** Un véhicule reste en arrière et disparaît dans la poussière. */
  private rollOut(id: string, next: () => void): void {
    const done = (): void => {
      this.rolling = this.rolling.filter((x) => x.id !== id);
      this.redrawRoad();
      next();
    };
    if (this.skipFrom) return done();
    const { tiles, riders } = this.partsOf(id);
    this.tweens.add({
      targets: [...tiles, ...riders.map((r) => r.container)],
      alpha: 0,
      delay: 200,
      duration: 260,
    });
    this.slide(id, { x: 0, y: 0 }, { x: 14, y: 0 }, 460, 'Cubic.easeIn', () => {
      for (const r of riders) {
        r.container.setAlpha(1);
        r.snapTo(r.gridPos, this.creature(r.id)?.facing ?? 0);
      }
      done();
    });
  }

  // -------------------------------------------------------------------------
  // Survol de la carte

  /** La boule de pierre dévale ses cases, de marche en marche, et s'éloigne dans la salle basse. */
  private rollBall(from: Creature | undefined, cells: readonly Pos[]): void {
    if (!from) return;
    const end = Math.max(...cells.map((p) => p.y));
    const path = Array.from({ length: end - from.pos.y + 1 }, (_, i) => {
      const y = from.pos.y + i;
      const z = this.index.cellAt(from.pos.x, y, 0)?.z ?? 0;
      return { ...gridToScreen(from.pos.x, y, z), depth: depthOf(from.pos.x, y, z, true) };
    });
    const start = path[0];
    const ball = start ? addDecor(this, 'boule-seule', start.x, start.y) : null;
    if (!ball) return;
    const turn = { at: 0 };
    this.tweens.add({
      targets: turn,
      at: path.length - 1,
      duration: 950,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        const i = Math.min(path.length - 2, Math.floor(turn.at));
        const a = path[i];
        const b = path[i + 1];
        if (!a || !b) return;
        const k = turn.at - i;
        ball.setPosition(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - 20);
        ball.setDepth(b.depth + 7).setAngle(-turn.at * 75);
      },
      onComplete: () => {
        this.fx.puff({ x: ball.x, y: ball.y, depth: ball.depth }, 1.6);
        ball.destroy();
      },
    });
  }

  /** Première run sur cette carte : la caméra en montre les points clés. */
  private offerTour(): void {
    const s = this.session.state;
    if (!s.survival || s.survival.phase !== 'prep' || s.survival.wave > 0) return;
    const key = `jeuIso.survol.${survivalMapOf(s).id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      return;
    }
    this.time.delayedCall(700, () => this.startTour());
  }

  private startTour(): void {
    const s = this.session.state;
    if (!s.survival || s.combat || !this.mapView || this.tour) return;
    const map = survivalMapOf(s);
    const at = (x: number, y: number, layer: 0 | 1, text: string) => {
      const p = gridToScreen(x, y, this.index.cellAt(x, y, layer)?.z ?? 0);
      return { x: p.x, y: p.y, text };
    };
    // Seulement les arrivées de la prochaine vague, quand on les connaît.
    const next = arrivalSides(s);
    const sides = Object.entries(this.index.def.spawns).filter(([k]) =>
      next ? next.includes(k) : k.startsWith('vague-'),
    );
    this.tour = [
      ...map.bridges.map((b) => {
        const [x, y] = b.cells[Math.floor(b.cells.length / 2)] ?? [0, 0];
        return at(x, y, 1, `Le ${b.name} : un héros proche peut le couper`);
      }),
      ...(map.bridges.length > 0 && !next
        ? []
        : sides.map(([k, p]) =>
            at(
              p.x,
              p.y,
              0,
              k === map.passage?.spawn && s.survival!.wave + 1 < map.passage.wave
                ? `Galerie murée : elle s’ouvrira à la vague ${map.passage.wave}`
                : `Arrivée ${sideName(s, this.session.world, k)}`,
            ),
          )),
      ...s.creatures.flatMap((c) => {
        const lever = leverOf(s, c);
        return lever
          ? [at(c.pos.x, c.pos.y, c.pos.layer, `${lever.action} : 2 actions, une fois par vague`)]
          : [];
      }),
      bearerOf(s)
        ? at(
            ...heartCell(s, map.heart),
            0,
            'Cendre porte le cœur : si l’un des deux tombe, la run est perdue',
          )
        : at(map.heart[0], map.heart[1], 0, `${map.heartName} : s’il tombe, la run est perdue`),
    ];
    this.tourStep();
  }

  private tourStep(): void {
    const stop = this.tour?.shift();
    if (!stop) {
      this.endTour();
      return;
    }
    this.cameras.main.pan(stop.x, stop.y, 650, 'Sine.easeInOut', true);
    this.game.events.emit('caption', stop.text);
    this.tourTimer = this.time.delayedCall(2300, () => this.tourStep());
  }

  /** Fin du survol (ou un clic, une touche) : retour au héros. Dit s'il y en avait un. */
  private endTour(): boolean {
    if (!this.tour) return false;
    this.tour = null;
    this.tourTimer?.remove();
    this.tourTimer = null;
    this.game.events.emit('caption', null);
    this.centerOnSelection(true);
    this.syncArrivals();
    return true;
  }

  // -------------------------------------------------------------------------
  // Lecture des événements

  private onStateChange(_state: GameState, events: GameEvent[], meta: SessionMeta): void {
    this.noteDeparted();
    this.hoverKey = '';
    this.rangeKey = '#';
    this.refreshZones();
    if (!meta.reset && this.displayedMapId === this.session.state.mapId) this.syncProps();
    if (meta.reset) {
      this.queue.length = 0;
      this.playing = false;
      this.waitingMove = false;
      this.pendingTransition = false;
      this.gliding.clear();
      this.setMode({ kind: 'auto' });
      this.buildMap();
      this.centerOnSelection(false);
      this.freeDice();
      this.game.events.emit('combat-busy', false);
      return;
    }
    // Survie, entre les vagues : un ouvrage posé ou repris n'a pas d'événement à jouer.
    const run = this.session.state.survival;
    if (
      run?.phase === 'prep' &&
      !this.playing &&
      events.length === 0 &&
      this.displayedMapId === this.session.state.mapId
    ) {
      this.syncAll();
    }
    // Une recrue, un renfort : sur la carte tout de suite, sans attendre la prochaine action.
    if (run?.phase === 'prep') this.welcome();
    if (run?.phase === 'prep' && run.wave === 0) this.offerTour();
    this.queue.push(...events);
    if (!this.playing) this.playNext();
  }

  private float(c: Creature | undefined, text: string, color: string, size = 15): void {
    const v = c ? this.views.get(c.id) : undefined;
    if (!v || !c) return;
    // Lot 8 : rien ne s'affiche sur une créature hors de vue.
    if (!this.shownCreature(c)) return;
    // Refonte du HUD : les textes d'une même créature s'empilent au lieu de se chevaucher.
    const now = this.time.now;
    const recent = (this.floatStack.get(c.id) ?? []).filter((t) => now - t < 1400);
    recent.push(now);
    this.floatStack.set(c.id, recent);
    const lift = ((recent.length - 1) % 4) * (size + 10);
    floatText(this, v.feet.x, v.feet.y - FLOAT_Y - lift / this.cameras.main.zoom, text, color, {
      size,
    });
  }

  /** Point d'effet d'une créature affichée, ou null si le joueur ne la voit pas. */
  /** Pion d'une créature ; ses pas s'entendent. */
  private newView(c: Creature, index: MapIndex): CharacterView {
    const v = new CharacterView(this, c, index, this.labelOf(c), this.heroAncestry);
    let odd = false;
    v.onStep = (at) => {
      // Un pas sur deux cases : à la vitesse des pions, un par case ferait un roulement.
      odd = !odd;
      const now = this.creature(c.id);
      const s = this.session.state;
      if (!odd || !now || !this.shownCreature(now)) return;
      // En exploration, on n'entend que celui qui mène.
      if (!s.combat && s.selectedIds[0] !== c.id) return;
      this.say(stepCue(templateOf(this.session.world, now), this.index.cellAtPos(at)), v.feet);
    };
    return v;
  }

  /**
   * Joue un son, placé à gauche ou à droite selon l'endroit de l'écran, et plus bas hors du cadre.
   * Sans endroit : au centre.
   */
  private say(cue: Cue | null, at?: { x: number; y: number } | null): void {
    if (!cue || this.skipFrom) return;
    const { sound: name, ...o } = cue;
    if (!at) return sound.play(name, o);
    const view = this.cameras.main.worldView;
    const x = (at.x - view.centerX) / Math.max(1, view.width / 2);
    const y = (at.y - view.centerY) / Math.max(1, view.height / 2);
    const away = Math.max(Math.abs(x), Math.abs(y));
    const near = away <= 1 ? 1 : Math.max(0.25, 1 / away);
    sound.play(name, {
      ...o,
      pan: Math.max(-1, Math.min(1, x)) * 0.6,
      volume: (o.volume ?? 1) * near,
    });
  }

  /** Bruit d'une créature : rien si on ne la voit pas, sauf un ouvrage, qu'on entend de partout. */
  private sayOf(id: string | undefined, cue: Cue | null): void {
    const c = this.creature(id ?? '');
    const v = c ? this.views.get(c.id) : undefined;
    if (c && v && (c.structure || this.shownCreature(c))) this.say(cue, v.feet);
  }

  private fxPoint(id: string | undefined): FxPoint | null {
    const c = id ? this.creature(id) : undefined;
    const v = c ? this.views.get(c.id) : undefined;
    if (!c || !v || !this.shownCreature(c)) return null;
    return { x: v.feet.x, y: v.feet.y, depth: v.depth };
  }

  /** Bruit d'une blessure : l'arme du dernier jet, si c'est bien elle qui frappe. */
  private sayHit(c: Creature, e: Extract<GameEvent, { type: 'damage' }>): void {
    const t = templateOf(this.session.world, c);
    const heart = c.structure === 'heart';
    // Le cœur sonne à chaque coup, au premier plan, où que soit la caméra.
    if (heart) {
      this.blow = null;
      if (e.amount > 0) sound.play('coeur-touche', { volume: 1 });
      return;
    }
    // Un sort a déjà son bruit.
    if (this.castName !== null) return;
    if (e.amount <= 0) return this.sayOf(c.id, { sound: 'pare', volume: 0.7 });
    const blow = this.blow?.targetId === c.id ? this.blow : null;
    this.blow = null;
    const o = {
      critical: e.critical,
      far: blow?.far ?? false,
      by: blow?.by,
      blocked: e.blocked > 0,
    };
    for (const cue of hitCues(t, blow?.weapon, o)) this.sayOf(c.id, cue);
  }

  /** Une vague arrive : le cor, ou l'entrée du boss avec son cri. */
  private sayWave(): void {
    const s = this.session.state;
    const mood = moodOf(s);
    sound.setMood(mood);
    if (mood !== 'boss') return sound.play('cor-vague', { duck: true });
    sound.play('boss-arrive', { duck: true });
    const boss = s.creatures.find((c) => c.id === s.survival?.boss?.creatureId);
    if (boss)
      sound.play(bossCue(boss.templateId).sound, { ...bossCue(boss.templateId), delay: 1.5 });
  }

  private sayBoss(id: string): void {
    const c = this.creature(id);
    if (c) sound.play(bossCue(c.templateId).sound, { ...bossCue(c.templateId), duck: true });
  }

  /** Effet d'un sort ou d'un souffle ; renvoie la durée avant ses conséquences. */
  private playSpell(e: Extract<GameEvent, { type: 'spellCast' }>, c: Creature | undefined): number {
    const breath =
      e.spellId === 'breath' && c ? templateOf(this.session.world, c).abilities.breath : undefined;
    const spell = e.spellId === 'breath' ? undefined : spellById(e.spellId);
    this.castName = spell?.name ?? breath?.name ?? null;
    const cells: FxPoint[] = [];
    for (const p of e.cells) {
      const cell = this.index.cellAtPos(p);
      if (!cell || this.fog.seen(this.index, p) === SEEN_NONE) continue;
      const s = gridToScreen(p.x, p.y, cell.z);
      cells.push({ x: s.x, y: s.y, depth: depthOf(p.x, p.y, cell.z, true) });
    }
    return this.fx.cast({
      spellId: e.spellId,
      damage: spell?.damage?.type ?? breath?.damage.type,
      targeting: spell?.targeting ?? 'cone',
      from: this.fxPoint(e.creatureId),
      targets: (e.targetIds ?? []).map((id) => this.fxPoint(id)).filter((p) => p !== null),
      cells,
    });
  }

  /** Tours de l'ordinateur (ennemis, gardes), dans une partie que ce navigateur mène. */
  private othersPlay(): boolean {
    const combat = this.session.state.combat;
    if (!combat || combat.outcome || !this.session.drivesAi) return false;
    if (awaitsOrder(this.session.state)) return false;
    const c = this.creature(combat.activeId);
    return !!c && (c.side === 'enemy' || !!c.npcAlly);
  }
  /** Dernier round où la caméra a cadré la route pour le choix du pilote. */
  private orderSeen = 0;

  /** Rien de cet événement ne se voit : inutile d'attendre. */
  private unseen(e: GameEvent): boolean {
    if (!this.session.state.combat) return false;
    const ids = [
      'creatureId' in e ? e.creatureId : undefined,
      'characterId' in e ? e.characterId : undefined,
      'targetId' in e ? e.targetId : undefined,
      ...('targetIds' in e ? (e.targetIds ?? []) : []),
    ].filter((id): id is string => !!id);
    if (ids.length === 0) return false;
    const path = 'path' in e ? e.path : 'cells' in e ? e.cells : [];
    if (path.some((p) => this.fog.seen(this.index, p) > SEEN_NONE)) return false;
    return ids.every((id) => {
      const c = this.creature(id);
      return !!c && !this.shownCreature(c);
    });
  }

  /** Plus aucun dé à venir dans ce que l'on joue : les barres peuvent parler. */
  private freeDice(): void {
    if (!diceHeld() || this.queue.some((x) => rollsDie(this.session.state, x))) return;
    holdDice(false);
    this.game.events.emit('dice-free');
  }

  /** Le coup s'écrit dans la petite fenêtre du bas. */
  private tell(e: GameEvent): void {
    const line = fightLine(
      (id) => this.creature(id),
      e,
      (c) => this.shownCreature(c),
    );
    if (line) this.game.events.emit('fight-line', line);
  }

  /** Le dé roule d'abord ; le geste, le chiffre et la suite ne viennent qu'une fois qu'il est posé. */
  private rollDie(e: RollEvent, next: (ms: number) => void, last = false): void {
    const c = this.creature(e.creatureId);
    const on = e.targetId && e.targetId !== e.creatureId ? this.creature(e.targetId) : undefined;
    const d = e.detail;
    const speed = settings().dice;
    this.game.events.emit(
      'd20',
      {
        natural: d.natural,
        who: c?.name ?? '',
        what: `${d.label}${on ? ` sur ${this.shownCreature(on) ? on.name : 'quelque chose'}` : ''},`,
        sum: `${d.natural} ${d.modifier >= 0 ? '+' : '−'} ${Math.abs(d.modifier)} = ${d.total}`,
        verdict: verdictOf(d.degree),
        tone: toneOf(d.degree),
      },
      DICE_MS[speed],
      () => {
        this.freeDice();
        if (last) this.startFinale(e);
        if (d.degree === 'critSuccess' && on?.side === 'enemy') this.bark(c, 'critique');
        this.playRoll(e, next);
      },
    );
  }

  /** Partie reprise en plein combat : on montre tout de suite à qui le tour. */
  private lightActive(): void {
    const combat = this.session.state.combat;
    const c = combat && !combat.outcome ? this.creature(combat.activeId) : undefined;
    const v = c ? this.views.get(c.id) : undefined;
    if (!c || !v || !this.shownCreature(c)) return this.halo.off();
    this.halo.on(v, this.session.canControl(c.id) ? 'mine' : c.side === 'party' ? 'ally' : 'foe');
  }

  // --- Le dernier coup ---------------------------------------------------------------------------

  private finale = false;
  /** Plus rien à jouer que la victoire : ce coup est le dernier, on le regarde au ralenti. */
  private lastBlow(e: GameEvent): boolean {
    if (this.finale || this.skipFrom) return false;
    if (e.type !== 'roll' && e.type !== 'damage') return false;
    if (!this.queue.some((x) => x.type === 'combatEnded' && x.result === 'victory')) return false;
    if (!this.queue.some((x) => x.type === 'creatureDown')) return false;
    return !this.queue.some(
      (x) => x.type === 'roll' || (e.type === 'damage' && x.type === 'damage'),
    );
  }
  private startFinale(e: GameEvent): void {
    this.finale = true;
    const at = this.fxPoint('targetId' in e ? e.targetId : 'creatureId' in e ? e.creatureId : '');
    const cam = this.cameras.main;
    this.wasAt ??= { x: cam.midPoint.x, y: cam.midPoint.y, zoom: cam.zoom };
    if (at) {
      cam.pan(at.x, at.y + 20, 420, 'Sine.easeInOut', true);
      cam.zoomTo(Math.min(1.5, cam.zoom * 1.5), 420, 'Sine.easeInOut', true);
    }
    sound.hush(1.6);
    this.setPace(FINALE);
    // Quoi qu'il arrive ensuite, le temps reprend.
    window.setTimeout(() => this.endFinale(), 6000);
  }
  private endFinale(): void {
    if (!this.finale) return;
    this.finale = false;
    this.setPace(1);
    this.lookBack();
  }

  /** Un boss bascule sur la route : tout s'arrête pour le regarder tomber (demande de Rémi, 02/01/2027). */
  private bossFalls(c: Creature, v: CharacterView, next: (ms: number) => void): void {
    const cam = this.cameras.main;
    const from = this.wasAt ?? { x: cam.midPoint.x, y: cam.midPoint.y, zoom: cam.zoom };
    this.wasAt = from;
    this.finale = true;
    this.setPace(1);
    sound.hush(2.6);
    cam.pan(v.feet.x, v.feet.y + 40, 520, 'Sine.easeInOut', true);
    cam.zoomTo(Math.min(2.2, from.zoom * 2.1), 520, 'Sine.easeInOut', true);
    const who = c.name.split(',')[0] ?? c.name;
    window.setTimeout(() => {
      this.game.events.emit('banner', `${who} bascule !`);
      sound.play('critique');
      cam.flash(160, 255, 236, 200);
      // Un dixième de la vitesse : on voit le pied manquer la planche.
      this.setPace(0.14);
      v.fall(null);
      const at = { x: v.feet.x, y: v.feet.y };
      window.setTimeout(() => {
        this.setPace(0.55);
        sound.play('chute');
        sound.play('rocher', { volume: 0.8 });
        cam.shake(520, 0.016);
        // Un grand nuage de poussière, là où la route l'a pris.
        for (const [dx, dy, r] of [
          [0, 90, 240],
          [-70, 70, 150],
          [80, 110, 170],
        ] as const)
          this.fx.flare({ x: at.x + dx, y: at.y + dy, depth: 2_300_000 }, 0xd9b183, r, 900, 0.85);
      }, 2300);
      window.setTimeout(() => {
        this.endFinale();
        next(300);
      }, 3900);
    }, 560);
  }

  /** La vue s'approche un instant de celui qui va jouer, puis revient : on sait où regarder. */
  private nod(v: CharacterView): void {
    if (this.wasAt || this.cameraCtl.isDragging) return;
    const cam = this.cameras.main;
    const from = { x: cam.midPoint.x, y: cam.midPoint.y, zoom: cam.zoom };
    this.wasAt = from;
    const x = from.x + (v.feet.x - from.x) * 0.3;
    const y = from.y + (v.feet.y - from.y) * 0.3;
    cam.pan(x, y, 260, 'Sine.easeOut', true);
    cam.zoomTo(from.zoom * 1.1, 260, 'Sine.easeOut', true);
    window.setTimeout(() => {
      if (this.wasAt !== from) return;
      this.wasAt = null;
      cam.pan(from.x, from.y, 380, 'Sine.easeInOut', true);
      cam.zoomTo(from.zoom, 380, 'Sine.easeInOut', true);
    }, 460);
  }

  // --- Zoom en poursuite -------------------------------------------------------------------------

  /** Ce que le joueur a ajouté au cadrage du jeu : 1, la vue d'ensemble. */
  private closer = 1;
  private wheelZoom(p: Phaser.Input.Pointer, dy: number): void {
    if (!this.road || !settings().zoom || this.wasAt || this.finale || dy === 0) return;
    const cam = this.cameras.main;
    if (cam.zoomEffect.isRunning || cam.panEffect.isRunning) return;
    const auto = cam.zoom / this.closer;
    const closer = Phaser.Math.Clamp(this.closer * (dy < 0 ? 1.12 : 1 / 1.12), 0.8, 2.6);
    // Le point sous la souris ne bouge pas.
    const before = cam.getWorldPoint(p.x, p.y);
    this.closer = closer;
    cam.setZoom(auto * closer);
    cam.preRender();
    const after = cam.getWorldPoint(p.x, p.y);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
  }

  // --- Voix --------------------------------------------------------------------------------------

  private readonly moaned = new Set<string>();
  /** Un des nôtres crie quelque chose ; pas à chaque fois, sauf `sure`. */
  private bark(c: Creature | undefined, kind: Bark, sure = false): void {
    const s = this.session.state;
    if (!this.road || !c || this.skipFrom || c.side !== 'party' || c.npcAlly || c.structure) return;
    if (!c.companion && c.id !== s.survival?.heroId) return;
    if (!sure && Math.random() > 0.5) return;
    const kit = s.survival?.hero?.kit;
    const gender = c.companion ? riderGender(c.companion) : captainGender(kit);
    const line = barkOf(c.companion ?? kit ?? '', gender, kind);
    if (!line || !sound.speak(line.id)) return;
    this.game.events.emit('fight-line', { who: c.name, text: `« ${line.text} »`, tone: 'note' });
  }

  /** Le dernier qui a tenté quelque chose : c'est lui qui crie quand un ennemi tombe. */
  private striker: string | null = null;
  /** Le jet d'une créature : son élan, son tir, et le total au-dessus d'elle. */
  private playRoll(e: RollEvent, next: (ms: number) => void): void {
    if (this.creature(e.creatureId)?.side === 'party') this.striker = e.creatureId;
    const c = this.creature(e.creatureId);
    const d = e.detail;
    // Habillage : élan de l'attaquant (les jets de sauvegarde ont aussi une source).
    const foe = e.targetId ? this.views.get(e.targetId) : undefined;
    const weapon = weaponNamed(d.label);
    const attack = !!foe && (!!weapon || d.label === 'Baliste');
    const bySpell = this.castName !== null && d.label.startsWith(this.castName);
    if (attack && !bySpell) {
      this.castName = null;
      this.views.get(e.creatureId)?.strikeAt(foe.feet);
      // Tir : au-delà de l'allonge, la flèche part.
      const a = this.creature(e.creatureId);
      const b = this.creature(e.targetId ?? '');
      const by0 = e.from ? this.shadeAt(e.from) : undefined;
      const from = this.fxPoint(by0 ?? e.creatureId);
      const to = this.fxPoint(e.targetId);
      const far = !!a && !!b && (!!e.from || distanceFeet(a.pos, b.pos) > 15);
      if (from && to && far) this.fx.shot(from, to);
      this.blow = null;
      if (a && b) {
        const by = templateOf(this.session.world, a);
        const on = templateOf(this.session.world, b);
        this.sayOf(a.id, d.label === 'Baliste' ? { sound: 'baliste' } : swingCue(by, weapon, far));
        if (/ailure/.test(d.degree)) {
          const miss = missCue(b, on);
          if (miss) this.sayOf(b.id, { ...miss, delay: far ? 0.3 : 0.16 });
        } else this.blow = { targetId: b.id, weapon, far, by: by.id };
      }
    }
    if (d.label === 'Initiative') {
      this.float(c, `Initiative ${d.total}`, '#9fd8ff', 13);
      return next(90);
    }
    const sign = d.modifier >= 0 ? '+' : '−';
    // Le journal est masqué en combat : le jet dit aussi ce qu'il est.
    const label = d.label.length > 34 ? `${d.label.slice(0, 33)}…` : d.label;
    this.float(
      c,
      `${label}\n${d.natural} ${sign} ${Math.abs(d.modifier)} = ${d.total} · ${DEGREE_LABELS[d.degree]}`,
      DEGREE_COLORS[d.degree] ?? '#ffffff',
      13,
    );
    return next(550);
  }

  private playNext(): void {
    // Menu ouvert, ou roue du destin : la suite attend.
    if (isPaused() && !this.session.online) {
      this.playing = true;
      this.time.delayedCall(120, () => this.playNext());
      return;
    }
    const e = this.queue.shift();
    if (!e) {
      this.playing = false;
      this.departed.clear();
      this.wrecks = false;
      this.lookBack();
      this.catchUpRoad();
      this.syncAll();
      sound.setMood(moodOf(this.session.state));
      this.freeDice();
      this.game.events.emit('combat-busy', false);
      return;
    }
    this.playing = true;
    this.game.events.emit('combat-busy', true);
    const next = (ms: number): void => {
      if (ms <= 0) this.playNext();
      else this.time.delayedCall(ms, () => this.playNext());
    };
    const hide = COSMETIC.has(e.type) && (!!this.skipFrom || this.unseen(e));
    const rolled = rollsDie(this.session.state, e);
    const last = this.lastBlow(e);
    if (rolled && !hide && this.game.events.listenerCount('d20') > 0)
      return this.rollDie(e, next, last);
    if (last) this.startFinale(e);
    if (rolled) this.freeDice();
    if (this.road && (this.skipFrom || !hide)) this.tell(e);
    if (hide) return next(0);
    const inCombat = !!this.session.state.combat || e.type !== 'moved';
    switch (e.type) {
      case 'moved': {
        const v = this.views.get(e.characterId);
        v?.startPath(e.path);
        if (inCombat && v) {
          this.anyMoving = true;
          this.waitingMove = true;
        } else next(0);
        return;
      }
      case 'roll':
        return this.playRoll(e, next);
      case 'damage': {
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (c && v) v.sync(c, maxHpOf(this.session.world, c), true);
        v?.recoil();
        const at = this.fxPoint(e.creatureId);
        if (c && at && this.castName === null) {
          const traits = c.structure ? [] : (templateOf(this.session.world, c).traits ?? []);
          const dry = traits.some((t) => /undead|construct|elemental|ooze|plant/.test(t));
          this.fx.hit(at, c.structure ? 'wood' : dry ? 'bone' : 'blood', e.critical);
        }
        if (c) this.sayHit(c, e);
        if (c && e.amount > 0 && c.hp > 0 && c.hp <= maxHpOf(this.session.world, c) * 0.35)
          if (!this.moaned.has(c.id)) {
            this.moaned.add(c.id);
            this.bark(c, 'mal', true);
          }
        if (c?.structure === 'heart' && e.amount > 0) {
          this.game.events.emit('heart-hit', e.amount);
          if (at)
            this.fx.flare({ x: at.x, y: at.y - 40, depth: at.depth }, 0xff3b2f, 150, 420, 0.9);
        }
        this.float(
          c,
          e.amount > 0
            ? `−${e.amount}${e.critical ? ' !' : ''}${e.blocked ? ` (bloqué ${e.blocked})` : ''}${e.absorbed ? ` (${e.absorbed} absorbé${e.absorbed > 1 ? 's' : ''})` : ''}`
            : 'Sans effet',
          e.amount > 0 ? '#ff5a4f' : '#c9d1d9',
          e.amount > 0 ? (e.critical ? 20 : 17) : 14,
        );
        return next(350);
      }
      case 'reaction':
        this.float(this.creature(e.creatureId), e.name, '#ffe066', 14);
        return next(600);
      case 'strikeMissed':
        this.float(this.creature(e.creatureId), 'Dans le vide', '#c9d1d9', 14);
        return next(400);
      case 'healed': {
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (c && v) v.sync(c, maxHpOf(this.session.world, c), true);
        const at = this.fxPoint(e.creatureId);
        if (at && this.castName === null) {
          this.fx.mend(at);
          if (!c?.structure) this.say({ sound: 'soin', volume: 0.7 }, at);
        }
        this.float(c, `+${e.amount}`, '#6fe36f', 17);
        return next(350);
      }
      case 'spellCast': {
        const c = this.creature(e.creatureId);
        const name =
          e.spellId === 'breath'
            ? (templateOf(this.session.world, c ?? ({} as Creature)).abilities.breath?.name ??
              'Souffle')
            : spellById(e.spellId).name;
        this.float(c, name, '#d7b6ff', 15);
        if (e.cells.length > 0) {
          this.flash.show(this.index, e.cells, AREA_COLOR, 0.6);
          this.time.delayedCall(900, () => this.flash.clear());
        }
        return next(this.playSpell(e, c));
      }
      case 'creatureDown': {
        const gone = this.fxPoint(e.creatureId);
        this.syncAll();
        const c = this.creature(e.creatureId);
        if (gone && (c?.structure || c?.summon)) this.fx.puff(gone, c.structure ? 1.4 : 1);
        if (c) this.sayOf(c.id, downCue(c, templateOf(this.session.world, c)));
        if (c?.side === 'enemy' && !c.structure)
          this.bark(this.creature(this.striker ?? ''), 'tue');
        this.float(
          c,
          c?.structure
            ? 'Détruit !'
            : e.dead && !(this.session.state.road && c?.companion)
              ? 'Mort'
              : this.session.state.road
                ? 'À terre'
                : 'Hors de combat',
          '#ff8a80',
          14,
        );
        const boss = !!c && c.id === this.session.state.survival?.boss?.creatureId;
        // Sur la Route, chacun des vôtres compte : recrue à terre, garde ou pilote mort.
        const ours =
          !!this.road && !!c && c.side === 'party' && !c.structure && !c.summon && !c.helper;
        const mourned = ours || (!!c && e.dead && isHero(c) && !c.summon);
        // Même pendant des tours passés : on ne perd pas un héros sans le voir tomber.
        if (this.skipFrom && mourned) this.skipFrom = null;
        if (c && !this.skipFrom && (boss || mourned)) {
          this.solemn(c, boss);
          // Un boss tombé : deux secondes sans musique ni fenêtre, pour le voir mort.
          if (boss) sound.hush(2.4);
          return next(boss ? 2400 : 1100);
        }
        return next(400);
      }
      // Lot 7 : mode survie.
      case 'lastFoe': {
        const c = this.creature(e.creatureId);
        this.awareness.clear();
        this.syncAll();
        this.game.events.emit('banner', 'Il n’en reste qu’un !');
        const v = this.views.get(e.creatureId);
        if (c && v && !this.skipFrom) {
          this.lookAt(v.feet.x, v.feet.y, true);
          this.float(c, 'Repéré : il fonce sur le cœur', '#ffb45e', 15);
        }
        return next(this.skipFrom ? 0 : 800);
      }
      case 'waveStarted': {
        this.addMissingViews();
        this.syncAll();
        this.announced = true;
        this.sayWave();
        return this.openFight(() => next(150), e.wave);
      }
      case 'xp':
        // La fenêtre de dialogue la montre, avec son bruit (ui/talk.ts).
        return next(0);
      case 'waveEnded': {
        this.removeGoneViews();
        this.syncProps();
        this.syncAll();
        if (e.result === 'repelled') sound.play('vague-finie', { duck: true });
        sound.setMood(e.result === 'won' ? 'victoire' : e.result === 'lost' ? 'defaite' : 'calme');
        return next(300);
      }
      case 'trapTriggered': {
        this.syncProps();
        this.float(
          this.creature(e.creatureId),
          e.kind === 'pit' ? 'Fosse à pieux !' : e.kind === 'net' ? 'Filet !' : 'Chausse-trappes !',
          '#c4c9d0',
          13,
        );
        this.sayOf(e.creatureId, { sound: 'piege' });
        return next(350);
      }
      case 'flatCheck': {
        const t = this.creature(e.targetId);
        const view = t ? this.views.get(t.id) : undefined;
        if (e.ok || !t || !view) return next(0);
        const text = `${e.awareness === 'concealed' ? 'Masqué' : 'Caché'} : ${e.natural} contre ${e.dc}, raté`;
        if (this.shownCreature(t)) this.float(t, text, '#ffb26b', 15);
        // Cible cachée : on connaît sa case, pas sa silhouette.
        else {
          const at = gridToScreen(t.pos.x, t.pos.y, this.index.cellAtPos(t.pos)?.z ?? 0);
          floatText(this, at.x, at.y - FLOAT_Y / 2, text, '#ffb26b', { size: 15 });
        }
        return next(650);
      }
      case 'conditionChanged':
        this.syncAll();
        this.float(this.creature(e.creatureId), e.text, '#d7b6ff', 12);
        return next(300);
      case 'combatStarted':
        this.setMode({ kind: 'auto' });
        this.syncAll();
        if (this.road) {
          this.wasAt = null;
          this.frameRoad();
        }
        // Déjà annoncé au placement ou à l'arrivée de la vague : il ne reste que le choc.
        if (this.announced) {
          this.announced = false;
          if (this.road) {
            this.game.events.emit('banner', 'À l’abordage !');
            this.linger(900);
          }
          this.clash();
          return next(700);
        }
        return this.openFight(() => {
          this.clash();
          next(250);
        });
      case 'inSight':
        this.syncAll();
        this.announced = true;
        return this.openFight(() => next(120));
      // Lot 12 : la porte du donjon s'ouvre ou se ferme (le passage et la vue changent).
      case 'ladder': {
        this.syncAll();
        this.float(
          this.creature(e.structureId),
          e.raised ? 'Échelle !' : 'Échelle renversée',
          e.raised ? '#ffb347' : '#9fe08a',
          14,
        );
        this.sayOf(e.structureId, { sound: 'echelle' });
        return next(450);
      }
      case 'bossPhase': {
        this.syncAll();
        const v = this.views.get(e.creatureId);
        if (v) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        this.game.events.emit('banner', e.name);
        this.game.events.emit('toast', e.text, 'warn');
        this.sayBoss(e.creatureId);
        this.cameras.main.shake(420, 0.008);
        return next(1400);
      }
      case 'bossOmen': {
        const cell = this.index.cellAtPos(e.at);
        const p = cell ? gridToScreen(cell.x, cell.y, cell.z) : null;
        if (p) this.cameraCtl.centerOn(p.x, p.y, true);
        this.game.events.emit('banner', e.name);
        this.game.events.emit(
          'toast',
          `${e.text} Quittez la zone rouge avant le prochain round.`,
          'warn',
        );
        const engine = this.creature(e.creatureId)?.templateId === 'catapulte';
        this.sayOf(e.creatureId, { sound: engine ? 'catapulte' : 'presage', duck: !engine });
        return next(1300);
      }
      case 'bossZone': {
        if (e.name === 'Catapulte') return this.lob(e, next);
        const cells: FxPoint[] = [];
        for (const p of e.cells) {
          const cell = this.index.cellsAt(p.x, p.y).find((c) => c.walkable);
          if (!cell || this.fog.seen(this.index, cell) === SEEN_NONE) continue;
          const at = gridToScreen(cell.x, cell.y, cell.z);
          cells.push({ x: at.x, y: at.y, depth: depthOf(cell.x, cell.y, cell.z, true) });
        }
        this.cameras.main.shake(300, 0.007);
        this.syncAll();
        const jet = e.name === 'Lance-flammes';
        const own =
          e.name === 'Huile bouillante'
            ? 'huile'
            : e.name === 'Tir de catapulte' || e.name === 'Boule de pierre'
              ? 'rocher'
              : null;
        if (e.name === 'Boule de pierre') this.rollBall(this.creature(e.creatureId), e.cells);
        if (own) this.say({ sound: own }, cells[0]);
        if (cells.length === 0) return next(200);
        const wait = this.fx.cast({
          spellId: jet ? 'breatheFire' : 'boss',
          damage: e.damage,
          targeting: jet ? 'cone' : 'burst',
          from: jet ? this.fxPoint(e.creatureId) : null,
          targets: [],
          cells,
          silent: !!own,
        });
        return next(wait);
      }
      case 'portcullis': {
        this.syncAll();
        this.float(this.creature(e.creatureId), 'La herse tombe !', '#ffb347', 17);
        this.sayOf(e.creatureId, { sound: 'herse' });
        this.cameras.main.shake(200, 0.004);
        return next(600);
      }
      case 'bridgeCut': {
        this.float(this.creature(e.creatureId), 'Pont coupé !', '#ffb347', 16);
        this.sayOf(e.creatureId, { sound: 'pont-coupe' });
        this.breakBridge(e.bridgeId);
        this.cameras.main.shake(320, 0.007);
        return next(260);
      }
      case 'vehicleMoved': {
        // Tous les chars glissent ensemble.
        const batch = [e];
        for (;;) {
          const more = this.queue[0];
          // Le même char, deux fois de suite : il repart de son arrivée.
          if (more?.type !== 'vehicleMoved' || batch.some((b) => b.vehicleId === more.vehicleId))
            break;
          this.queue.shift();
          batch.push(more);
        }
        return this.slideVehicles(batch, () => next(40));
      }
      case 'vehicleJoined': {
        const v = this.session.state.road?.vehicles.find((x) => x.id === e.vehicleId);
        if (!v || this.rolling.some((x) => x.id === v.id)) return next(0);
        this.rolling.push(structuredClone(v));
        this.redrawRoad();
        this.addMissingViews();
        sound.play('presage', { volume: 0.5 });
        return this.rollIn(v.id, () => next(40));
      }
      case 'vehicleLost': {
        if (e.wreck) return this.crash(e.vehicleId, () => next(40));
        sound.play('rocher', { volume: 0.7 });
        this.cameras.main.shake(260, 0.005);
        return this.rollOut(e.vehicleId, () => next(40));
      }
      case 'vehicleHit': {
        const v = this.rolling.find((x) => x.id === e.vehicleId);
        if (v) {
          const at = gridToScreen(v.x + 2, v.y + 1, 3);
          floatText(this, at.x, at.y, `−${e.amount}`, '#ffb347', { size: 17 });
          this.say({ sound: 'rocher', volume: 0.5 }, at);
          this.cameras.main.shake(180, 0.004);
        }
        return next(260);
      }
      case 'climbed': {
        // Les Éteints se hissent à bord : la caméra reste sur le convoi.
        this.addMissingViews();
        this.syncAll();
        for (const id of e.creatureIds)
          this.float(
            this.creature(id),
            this.session.state.road?.dark === undefined ? 'Il arrive !' : 'Il monte !',
            '#aebbe8',
            13,
          );
        sound.play('presage', { volume: 0.6 });
        return next(520);
      }
      case 'roadCall': {
        // Les prévisions restent dans le bandeau ; ce qui arrive s'affiche en grand.
        if (e.text.startsWith('Au prochain round')) return next(0);
        this.catchUpHooks();
        this.game.events.emit('banner', e.text);
        sound.play(e.tone === 'bad' ? 'presage' : 'tour', { volume: 0.7 });
        return next(950);
      }
      case 'roadSight': {
        if (this.skipFrom) return next(0);
        const end = lastSlotX(this.session.state);
        this.wrecks = false;
        sound.play('presage', { volume: 0.7 });
        if (e.sight === 'arch') {
          this.goSee(gridToScreen(end / 2, 9.5, DECK + 2));
          passArch(this, end / 2);
          return next(500);
        }
        const up = e.side === 'north';
        this.goSee(gridToScreen(end / 2, up ? 4 : 15, DECK));
        const wait = passBridge(this, e.side ?? 'south', end / 2);
        // Le bandeau s'affiche pendant qu'il approche.
        return next(Math.max(200, wait - 1250));
      }
      case 'potShot': {
        const v = this.rolling.find((x) => x.id === e.vehicleId);
        if (!v || this.skipFrom) return next(0);
        const from = middleOf(v, DECK + 2);
        const to = gridToScreen(e.at.x, e.at.y, DECK);
        this.goSee(from, 300);
        this.time.delayedCall(420, () => {
          sound.play('catapulte');
          this.goSee(to, 850);
          pot(this, from, to, 950, () => next(0));
        });
        return;
      }
      case 'roadBeast': {
        const end = lastSlotX(this.session.state);
        this.goSee(
          e.at ? gridToScreen(e.at.x, e.at.y, DECK) : gridToScreen(end / 2, 9.5, DECK),
          320,
        );
        this.time.delayedCall(360, () => {
          this.linger(900);
          this.road?.beastPass(e.beast, e.at);
          this.cameras.main.shake(1000, 0.008);
          sound.play('rocher', { volume: 1 });
          sound.play('presage', { volume: 0.8 });
          next(900);
        });
        return;
      }
      case 'speech': {
        const v = this.views.get(e.creatureId);
        if (this.skipFrom || !this.road) return next(0);
        if (v) this.goSee({ x: v.feet.x, y: v.feet.y - 20 });
        this.game.events.emit('speech', e.creatureId, e.text, () => next(120));
        return;
      }
      case 'shout': {
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (v) this.road?.shout(v.feet, e.text, this.cameras.main.zoom);
        const voice = voiceFor(e.text);
        if (v && voice) sound.speak(voice.id);
        return next(v ? 700 : 0);
      }
      case 'fell': {
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (!c || !v || !this.shownCreature(c)) return next(0);
        if (c.chief && !e.to && !e.away && !this.skipFrom) return this.bossFalls(c, v, next);
        const word = e.away === 'fled' ? 'Enfui' : e.away === 'taken' ? 'Emporté !' : 'Chute !';
        this.float(c, word, '#ffb347', 17);
        if (!e.away) this.sayOf(c.id, { sound: 'chute' });
        v.fall(e.to);
        return next(860);
      }
      case 'doorToggled': {
        this.syncAll();
        this.float(this.creature(e.doorId), e.open ? 'Ouverte' : 'Fermée', '#e8d9a8', 13);
        this.sayOf(e.doorId, { sound: e.open ? 'porte-ouvre' : 'porte-ferme' });
        return next(300);
      }
      case 'turnStarted': {
        this.castName = null;
        this.lookBack();
        this.syncAll();
        const v = this.views.get(e.creatureId);
        // Lot 8 : la caméra ne va pas montrer une créature hors de vue.
        const tc = this.creature(e.creatureId);
        // Et elle ne bouge que si celui qui joue est hors de l'écran : une case garde sa place.
        const aside = v && tc && this.shownCreature(tc) && !this.onScreen(v) && !this.wholeConvoy();
        if (aside) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        this.setMode({ kind: 'auto' });
        const mine = this.session.canControl(e.creatureId);
        if (mine) sound.play('tour');
        // Bandeau et halo pour tous ; un temps d'arrêt seulement quand la main revient au joueur.
        if (v && tc && this.shownCreature(tc) && !this.skipFrom) {
          this.halo.on(v, mine ? 'mine' : tc.side === 'party' ? 'ally' : 'foe');
          const news: TurnNews = { c: tc, mine, look: this.heroAncestry };
          this.game.events.emit('turn-news', news);
          if (mine && !aside) this.nod(v);
        } else this.halo.off();
        return next(mine ? 420 : 300);
      }
      case 'combatEnded':
        this.syncAll();
        this.halo.off();
        this.game.events.emit('turn-news', null);
        this.endFinale();
        if (!this.session.state.survival) {
          if (e.result === 'victory') sound.play('vague-finie', { duck: true });
          sound.setMood(e.result === 'victory' ? 'calme' : 'defaite');
        }
        this.game.events.emit('combat-ended', e.result);
        return next(700);
      case 'mapChanged':
        this.pendingTransition = true;
        return next(0);
      case 'selected':
        this.syncAll();
        return next(0);
      // Lot 5
      case 'itemsChanged': {
        // Les objets gagnés s'affichent l'un après l'autre sans bloquer les clics.
        const at = Math.max(this.time.now, this.itemFloatAt) + 260;
        const c = this.creature(e.creatureId);
        this.time.delayedCall(at - this.time.now - 260, () => this.float(c, e.text, '#ffd23f', 13));
        sound.play('ui-objet');
        this.itemFloatAt = at;
        return next(0);
      }
      case 'moneyChanged':
        sound.play(Math.abs(e.delta) >= 2000 ? 'ui-or-gros' : 'ui-or');
        this.game.events.emit(
          'toast',
          `${e.delta > 0 ? '+' : '−'}${formatMoney(Math.abs(e.delta))} (bourse : ${formatMoney(this.session.state.money)})`,
          'info',
        );
        return next(0);
      case 'questUpdated': {
        const q = QUESTS[e.questId];
        const what =
          e.status === 'reussie'
            ? 'quête réussie'
            : e.status === 'echouee'
              ? 'quête échouée'
              : 'journal mis à jour';
        if (q) this.game.events.emit('toast', `${q.title} : ${what} (L)`, 'info');
        sound.play('quete');
        this.syncProps();
        return next(0);
      }
      case 'lootDropped':
        this.syncProps();
        this.game.events.emit('toast', 'Du butin à fouiller sur le lieu du combat.', 'info');
        return next(0);
      // Lot 7 : convocations.
      case 'summoned': {
        this.addMissingViews();
        this.syncAll();
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (v) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        this.float(c, c?.shade ? 'L’ombre' : 'Convoqué !', '#9fd8ff', 14);
        const at = this.fxPoint(e.creatureId);
        if (!c || !v || !at) return next(500);
        const traits = templateOf(this.session.world, c).traits ?? [];
        const kind = traits.includes('undead')
          ? 'undead'
          : traits.includes('elemental')
            ? 'elemental'
            : 'animal';
        v.appear(this.fx.summon(at, kind));
        return next(1200);
      }
      case 'banished': {
        const v = this.views.get(e.creatureId);
        if (v) {
          this.fx.puff({ x: v.feet.x, y: v.feet.y, depth: v.depth });
          this.say({ sound: 'evanoui' }, v.feet);
          floatText(this, v.feet.x, v.feet.y - FLOAT_Y, 'Disparaît', '#9fd8ff', { size: 13 });
        }
        this.time.delayedCall(250, () => this.removeGoneViews());
        return next(350);
      }
      case 'minionTurn': {
        this.syncAll();
        this.setMode({ kind: 'auto' });
        if (e.started) {
          const v = this.views.get(e.creatureId);
          if (v) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        }
        return next(e.started ? 250 : 0);
      }
      case 'teleported': {
        const v = this.views.get(e.creatureId);
        if (v) this.fx.puff({ x: v.feet.x, y: v.feet.y, depth: v.depth });
        this.syncAll();
        if (v) {
          this.fx.puff({ x: v.feet.x, y: v.feet.y, depth: v.depth });
          this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        }
        return next(350);
      }
      case 'pushed': {
        const v = this.views.get(e.creatureId);
        v?.startPath(e.path);
        if (v) {
          this.anyMoving = true;
          this.waitingMove = true;
        } else next(0);
        return;
      }
      case 'reactionAsked': {
        // Lot 6 : la question s'affiche (ui/reactionPrompt.ts) ; un repère au-dessus du héros.
        this.float(this.creature(e.creatureId), 'Réaction ?', '#ffd23f', 14);
        if (this.session.answersReaction()) sound.play('reaction');
        next(0);
        break;
      }
      case 'dialogueUpdated':
      case 'dialogueEnded':
        this.syncProps();
        this.syncAll();
        return next(0);
    }
  }

  // -------------------------------------------------------------------------
  // Sélection (F6)

  private selectIndex(i: number, add: boolean): void {
    const party = this.session.state.creatures.filter((c) => isHero(c));
    const c = party[i];
    if (c) this.selectCharacter(c.id, add);
  }

  private selectCharacter(id: string, add: boolean): void {
    if (!this.session.canControl(id)) {
      this.game.events.emit('toast', this.session.refusal(id));
      return;
    }
    const current = this.session.state.selectedIds;
    if (!add) this.session.select([id]);
    else if (current.includes(id)) this.session.select(current.filter((s) => s !== id));
    else this.session.select([...current, id]);
  }

  private selectAll(): void {
    const { creatures, selectedIds } = this.session.state;
    const party = creatures
      .filter((c) => c.side === 'party' && !c.dead && this.session.canControl(c.id))
      .map((c) => c.id);
    const leader = selectedIds[0] ?? party[0];
    if (!leader) return;
    this.session.select([leader, ...party.filter((id) => id !== leader)]);
  }

  private centerOnSelection(animate: boolean): void {
    const { selectedIds, combat } = this.session.state;
    const focus = combat ? [combat.activeId] : selectedIds;
    const views = [...this.views.values()].filter(
      (v) => !v.isGone && (focus.length === 0 || focus.includes(v.id)),
    );
    if (views.length === 0) return;
    const x = views.reduce((s, v) => s + v.feet.x, 0) / views.length;
    const y = views.reduce((s, v) => s + v.feet.y, 0) / views.length;
    this.lookAt(x, y, animate);
  }

  /** Ce pion est-il bien visible, entre la barre d'initiative et la barre d'actions ? */
  private onScreen(v: CharacterView): boolean {
    const cam = this.cameras.main;
    const x = (v.feet.x - cam.worldView.x) * cam.zoom;
    const y = (v.feet.y - cam.worldView.y) * cam.zoom;
    const bottom = this.scale.height - Math.max(this.hudBottom(), 190) - 40;
    return x > 90 && x < this.scale.width - 90 && y > 150 && y < bottom;
  }

  /** Centre ce point dans la partie visible, au-dessus des barres du bas. */
  private lookAt(x: number, y: number, animate: boolean): void {
    // La fenêtre de dialogue cache le bas de l'écran : on regarde au-dessus d'elle.
    const said = document.querySelector<HTMLElement>('.tk:not(.hidden):not(.fight)');
    const talk = said?.offsetHeight ?? (this.session.state.road?.walk ? 320 : 0);
    const offset = (this.hudBottom() + talk) / 2 / this.cameras.main.zoom;
    this.cameraCtl.centerOn(x, y - 20 + offset, animate);
  }

  // -------------------------------------------------------------------------
  // Souris

  private isOverUi(pointer: Phaser.Input.Pointer): boolean {
    if (this.overPanel) return true;
    const bottom = Math.max(this.hudBottom(), this.lastUi.bottom);
    if (pointer.y > this.scale.height - bottom) return true;
    // Refonte du HUD : le petit menu au-dessus de la barre d'actions.
    return [...this.hudRects(), ...this.lastUi.rects].some(
      (r) =>
        pointer.x >= r.x && pointer.x <= r.x + r.w && pointer.y >= r.y && pointer.y <= r.y + r.h,
    );
  }

  private hudRects(): { x: number; y: number; w: number; h: number }[] {
    return (
      (this.registry.get('hudRects') as { x: number; y: number; w: number; h: number }[]) ?? []
    );
  }

  /** Créature sous le pointeur, ou la suivante de la pile après un clic resté sans effet. */
  private creatureAt(wx: number, wy: number, cell: Cell | undefined): Creature | undefined {
    const stack = this.stackAt(wx, wy, cell);
    return stack[this.pick.shift % Math.max(1, stack.length)];
  }

  /**
   * Créatures sous le pointeur : pions touchés, puis occupant de la case. Celles que l'action en
   * cours vise d'habitude passent devant (un ennemi derrière un garde), puis la plus proche.
   */
  private stackAt(wx: number, wy: number, cell: Cell | undefined): Creature[] {
    // Lot 8 : une créature hors de vue n'est ni survolée ni cliquée ; une créature cachée (case
    // connue, marquée « ? ») se vise sur sa case.
    const hits = [...this.views.values()]
      .filter((v) => v.container.visible && v.hitTest(wx, wy))
      .sort((a, b) => b.depth - a.depth)
      .map((v) => this.creature(v.id))
      .filter((c) => c !== undefined);
    const state = this.session.state;
    const on = cell ? occupant(state, state.mapId, cell) : undefined;
    if (on && !hits.includes(on)) {
      const shown = this.views.get(on.id)?.container.visible !== false;
      if (shown || (this.awarenessOf(on) === 'hidden' && state.combat)) hits.push(on);
    }
    return hits
      .map((c, i) => ({ c, i, rank: this.aimRank(c) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.c);
  }

  /**
   * Hors combat : ce que vise la souris. Un ouvrage dessiné devant une case ne la cache pas : on
   * marche derrière une palissade en cliquant l'herbe qu'on y voit. Un mort ne gêne pas.
   */
  private exploreTarget(wx: number, wy: number, cell: Cell | undefined): Creature | undefined {
    return this.stackAt(wx, wy, cell).find(
      (c) =>
        (c.structure || !c.dead) &&
        // Un garde frôlé en déplaçant un héros ne détourne pas le clic : il faut viser sa case.
        (!c.npcAlly || !cell || samePos(c.pos, cell)) &&
        (!c.structure || c.structure === 'door' || !cell?.walkable || samePos(c.pos, cell)),
    );
  }

  /** Un ouvrage ou un garde, en une ligne. */
  private defenderLine(c: Creature): string {
    const t = this.session.world.templates[c.templateId];
    const hard = t?.hardness ? `, Solidité ${t.hardness + (c.plated ? 3 : 0)}` : '';
    if (c.dead) return `${c.name} : détruit (reconstruit après la vague).`;
    const who = c.npcAlly ? ' — mené par l’ordinateur' : '';
    return `${c.name} : ${c.hp}/${t ? maxHpOf(this.session.world, c) : '?'} PV${c.plated ? ' (ferré)' : ''}${hard}${who}.`;
  }

  /** Préférence entre des pions qui se recouvrent : 0 pour ce que l'action vise d'habitude. */
  private aimRank(c: Creature): number {
    if (c.dead) return 3;
    const me = this.activePartyMember();
    if (!me) return 0;
    const m = this.mode;
    const ally = c.side === me.side;
    let helps = m.kind === 'battleMedicine' || (m.kind === 'item' && m.itemId !== 'masque-demon');
    if (m.kind === 'spell') {
      const spell = spellForm(spellById(m.spellId), m.actions);
      helps = heals(spell.id) || (!spell.damage && !spell.attack && !spell.save);
    }
    // Une porte ne passe jamais devant qui se tient dans son embrasure.
    if (c.structure === 'door' || c.structure === 'gate') return 2;
    // Le baril est un ouvrage allié qu'on vise pour l'allumer.
    if (c.structure === 'barrel' && !helps) return 1;
    if (ally === helps) return 0;
    return c.structure ? 2 : 1;
  }

  /** L'action en cours vise-t-elle cette créature, et non la case sous la souris ? */
  private aimsAt(me: Creature, target: Creature | undefined): target is Creature {
    if (!target || target.dead) return false;
    const m = this.mode;
    switch (m.kind) {
      case 'spell':
        return (
          !this.isAreaSpell(m) && spellForm(spellById(m.spellId), m.actions).targeting !== 'summon'
        );
      case 'item':
      case 'battleMedicine':
      case 'delay':
        return true;
      case 'breath':
      case 'seek':
      case 'shade':
      case 'leap':
      case 'tumble':
      case 'climb':
      case 'sneak':
      case 'step':
        return false;
      case 'maneuver':
        return !m.grab && this.isOffensiveTarget(me, target);
      default:
        return this.isOffensiveTarget(me, target);
    }
  }

  /** L'ombre postée sur cette case, d'où part une dague. */
  private shadeAt(p: Pos): string | undefined {
    return this.session.state.creatures.find((c) => c.shade && samePos(c.pos, p))?.id;
  }

  /** Clic sur un portrait : comme un clic sur la créature si on la vise, sinon la caméra y va. */
  private clickCard(id: string): void {
    const c = this.creature(id);
    if (!c) return;
    const me = this.activePartyMember();
    const cell = this.index.cellAtPos(c.pos);
    if (me && !this.busy && this.aimsAt(me, c)) {
      if (this.askFriend(me, c)) return;
      const err = this.combatClick(me, c, cell);
      if (err) this.refuse(err);
      return;
    }
    const v = this.views.get(id);
    if (v) this.lookAt(v.feet.x, v.feet.y, true);
  }

  /**
   * Lot 8, étape 2 : comment le personnage qui regarde (Fog.viewerId) détecte cette créature.
   * Ses alliés sont toujours observés.
   */
  private awarenessOf(c: Creature): Awareness {
    if (c.side === 'party') return 'observed';
    const cached = this.awareness.get(c.id);
    if (cached) return cached;
    const s = this.session.state;
    const viewer = this.fog.viewerId ? this.creature(this.fog.viewerId) : undefined;
    let a: Awareness;
    if (!viewer || viewer.mapId !== c.mapId) a = 'observed';
    else if (c.dead) a = this.fog.seen(this.index, c.pos) > SEEN_NONE ? 'observed' : 'undetected';
    else {
      a = detectionOf(s, this.session.world, viewer, c);
      // Hors combat, on n'entend pas ce qui ne fait pas de bruit : seul ce qu'on voit compte.
      if (!s.combat && a === 'hidden') a = 'undetected';
    }
    this.awareness.set(c.id, a);
    return a;
  }

  /** Lot 8 : la créature est-elle affichée (vue par notre personnage ou la garnison, ou alliée) ? */
  private shownCreature(c: Creature): boolean {
    if (!this.mapView) return true;
    const a = this.awarenessOf(c);
    return a === 'observed' || a === 'concealed' || !!this.spotterOf(c);
  }

  /** En survie, ceux qui défendent la place et se disent ce qu'ils voient. */
  private garrison(): Creature[] {
    const s = this.session.state;
    if (!s.survival) return [];
    return s.creatures.filter(
      (c) => c.side === 'party' && !c.structure && !c.dead && !c.unconscious && c.mapId === s.mapId,
    );
  }

  /** Défenseur qui voit cette créature quand le personnage qui joue ne la voit pas. */
  private spotterOf(c: Creature): Creature | null {
    if (c.side === 'party' || c.dead) return null;
    const a = this.awarenessOf(c);
    if (a === 'observed' || a === 'concealed') return null;
    let by = this.spotters.get(c.id);
    if (by === undefined) {
      by =
        this.garrison().find((x) => {
          if (x.id === this.fog.viewerId) return false;
          const d = detectionOf(this.session.state, this.session.world, x, c);
          return d === 'observed' || d === 'concealed';
        }) ??
        // Rogue Riders : sur la route en plein jour, un char ne se cache pas.
        (this.road ? this.garrison().find((x) => x.id !== this.fog.viewerId) : undefined) ??
        null;
      this.spotters.set(c.id, by);
    }
    return by;
  }

  /** Lot 8 : applique le brouillard aux pions, aux objets et aux lumières (à chaque image). */
  private applyFog(): void {
    if (!this.mapView) return;
    const s = this.session.state;
    if (this.awarenessRev !== `${s.rev}|${this.fog.viewerId}`) {
      this.awarenessRev = `${s.rev}|${this.fog.viewerId}`;
      this.awareness.clear();
      this.spotters.clear();
    }
    const hidden: string[] = [];
    const heard = new Map<string, Pos>();
    const dark = s.road?.step === 'chase' ? s.road.dark : undefined;
    for (const v of this.views.values()) {
      const c = this.creature(v.id);
      if (!c) continue;
      v.setLit(dark !== undefined && v.gridPos.x >= dark - 1);
      const a = this.awarenessOf(c);
      const spotted = !!this.spotterOf(c);
      const show = a === 'observed' || a === 'concealed' || spotted;
      if (!show) hidden.push(c.id);
      if (a === 'hidden' && !c.dead && !spotted) heard.set(c.id, c.pos);
      // Pendant un déplacement animé, un pion visible à l'arrivée ou au passage reste affiché.
      const passing =
        !show &&
        !samePos(v.gridPos, c.pos) &&
        !c.stealth?.[this.fog.viewerId ?? ''] &&
        this.fog.seen(this.index, v.gridPos) > SEEN_NONE;
      v.setFogVisible(show || passing);
      if (c.side !== 'party') {
        v.setConcealed(a === 'concealed');
        v.setSpotted(spotted);
      }
      // Lot 10, étape 2 : un allié invisible reste affiché, à demi effacé.
      else v.setConcealed((c.effects ?? []).some((e) => e.kind === 'invisible'));
    }
    this.syncHeardMarkers(heard);
    this.syncDroppedMarkers();
    for (const n of s.npcs) {
      const v = this.npcViews.get(n.id);
      if (v) v.container.setVisible(this.fog.known(this.index, n.pos));
    }
    for (const b of s.containers) {
      const v = this.boxViews.get(b.id);
      if (v) v.image.setVisible(this.fog.known(this.index, b.pos));
    }
    for (const t of s.traps ?? []) {
      const v = this.trapViews.get(t.id);
      if (v) v.setVisible(this.fog.known(this.index, t.pos));
    }
    const key = hidden.sort().join(',');
    if (key !== this.fogHiddenKey) {
      this.fogHiddenKey = key;
      this.game.events.emit('fog-hidden', new Set(hidden));
    }
    for (const v of this.lightViews.values())
      v.setVisible(
        v.kind === 'orb'
          ? this.fog.seen(this.index, v.pos) > SEEN_NONE
          : this.fog.known(this.index, v.pos),
      );
  }

  /** Lot 9 : une épée au sol sur la case d'une arme lâchée (Désarmer critique). */
  private syncDroppedMarkers(): void {
    const want = new Map<string, Pos>();
    for (const c of this.session.state.creatures)
      for (const d of c.dropped ?? []) want.set(`${c.id}:${d.itemId}`, d.pos);
    for (const [key, t] of this.droppedMarkers) {
      if (want.has(key)) continue;
      t.destroy();
      this.droppedMarkers.delete(key);
    }
    for (const [key, pos] of want) {
      let t = this.droppedMarkers.get(key);
      if (!t) {
        const cell = this.index.cellAtPos(pos);
        if (!cell) continue;
        const p = gridToScreen(pos.x, pos.y, cell.z);
        t = this.add
          .text(p.x + 10, p.y + 4, '🗡', { fontFamily: FONT_TEXT, fontSize: '16px' })
          .setOrigin(0.5)
          .setDepth(depthOf(pos.x, pos.y, cell.z, false) + 1);
        this.droppedMarkers.set(key, t);
      }
      t.setVisible(this.fog.known(this.index, pos));
    }
  }

  /** Lot 8, étape 2 : un « ? » sur la case d'une créature cachée (on l'entend sans la voir). */
  private syncHeardMarkers(heard: Map<string, Pos>): void {
    for (const [id, m] of this.heardMarkers) {
      const p = heard.get(id);
      if (p && samePos(p, m.pos)) continue;
      m.text.destroy();
      this.heardMarkers.delete(id);
    }
    for (const [id, pos] of heard) {
      if (this.heardMarkers.has(id)) continue;
      const cell = this.index.cellAtPos(pos);
      if (!cell) continue;
      const p = gridToScreen(pos.x, pos.y, cell.z);
      const text = this.add
        .text(p.x, p.y - 18, '?', {
          fontFamily: FONT_TEXT,
          fontStyle: 'bold',
          fontSize: '22px',
          color: '#ffd27a',
          stroke: '#000000',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setAlpha(0.85)
        .setDepth(depthOf(pos.x, pos.y, cell.z, true) + 1);
      this.tweens.add({
        targets: text,
        alpha: { from: 0.45, to: 0.95 },
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
      this.heardMarkers.set(id, { pos: { ...pos }, text });
    }
  }

  /** Un ouvrage ou un piège construit par le joueur se trouve-t-il ici ? */
  private ownWorkAt(p: { x: number; y: number }): boolean {
    const s = this.session.state;
    const works = s.survival?.works;
    const mine = [...(works?.placed ?? []), ...(works?.herses ?? []).map((h) => h.id)];
    return (
      s.creatures.some((c) => mine.includes(c.id) && c.pos.x === p.x && c.pos.y === p.y) ||
      (s.traps ?? []).some((t) => t.id.startsWith('bati-') && t.pos.x === p.x && t.pos.y === p.y)
    );
  }

  /**
   * Case visée par l'outil de construction. Pour une herse ou une reprise, on clique sur l'image de
   * l'ouvrage, qui monte bien au-dessus de sa case.
   */
  private toolCell(wx: number, wy: number, cell: Cell | undefined): Cell | undefined {
    if (
      this.tool !== 'portcullis' &&
      this.tool !== 'remove' &&
      this.tool !== 'mend' &&
      this.tool !== 'plate'
    )
      return cell;
    const works = this.session.state.survival?.works;
    const damaged = damagedWorks(this.session.state, this.session.world);
    const fits = (c: Creature): boolean =>
      this.tool === 'portcullis'
        ? c.structure === 'gate'
        : this.tool === 'mend'
          ? damaged.includes(c)
          : this.tool === 'plate'
            ? !!plateTarget(this.session.state, c.pos).work
            : !!works?.placed.includes(c.id) || !!works?.herses?.some((h) => h.id === c.id);
    const under = this.session.state.creatures
      .filter(
        (c) => fits(c) && (!c.dead || this.tool === 'mend') && this.views.get(c.id)?.covers(wx, wy),
      )
      .sort((a, b) => b.pos.x + b.pos.y - a.pos.x - a.pos.y)[0];
    return under ? this.index.cellAtPos(under.pos) : cell;
  }

  /** Héros dont c'est le tour, s'il peut agir et si ce joueur le commande. */
  private activePartyMember(): Creature | undefined {
    const combat = this.session.state.combat;
    if (!combat || combat.outcome) return undefined;
    const c = this.creature(combat.activeId);
    return c && c.side === 'party' && canAct(c) && this.session.canControl(c.id) ? c : undefined;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.endTour()) return;
    if (pointer.button !== 0) return;
    // À la halte, un wagon se saisit : le clic attend de savoir si l'on glisse.
    const held = this.wagonUnder(pointer);
    if (held && wagonsOf(this.session.state).length > 1) {
      this.wagonDrag = { id: held.id, x: pointer.x, y: pointer.y, moved: false };
      return;
    }
    this.clickAt(pointer);
  }

  /** Halte ou départ : le wagon sous la souris, si l'on peut réordonner le convoi. */
  private wagonUnder(pointer: Phaser.Input.Pointer): RoadVehicle | undefined {
    const st = this.session.state;
    const step = st.road?.step;
    if (!this.road || st.combat || this.tool || this.busy) return undefined;
    if (step !== 'halt' && step !== 'crew') return undefined;
    if (st.road?.walk || this.isOverUi(pointer) || !this.mapView) return undefined;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = pickGround(this.index, world.x, world.y);
    const v = cell ? vehicleAt(st, cell) : undefined;
    return v && isWagon(v) ? v : undefined;
  }

  private dragWagon(pointer: Phaser.Input.Pointer): void {
    const d = this.wagonDrag;
    if (!d) return;
    if (!d.moved && Math.hypot(pointer.x - d.x, pointer.y - d.y) < 12) return;
    if (!d.moved) {
      this.preview.clear();
      this.fromHere.clear();
    }
    d.moved = true;
    const from = wagonsOf(this.session.state).find((w) => w.id === d.id);
    const to = this.wagonUnder(pointer);
    this.cursorLook = 'grabbing';
    this.input.setDefaultCursor('grabbing');
    if (!from || !to || to.id === d.id) {
      this.dropMark.clear();
      this.game.events.emit('hud-tooltip', [
        `${from?.name ?? 'Ce wagon'} : déposez-le sur un autre wagon pour prendre sa place`,
      ]);
      return;
    }
    this.dropMark.show(
      this.index,
      vehicleCells(to).map((c) => ({ x: c.x, y: c.y, layer: c.layer ?? 0 })),
      0xf3d68c,
      0.55,
    );
    this.game.events.emit('hud-tooltip', [`Relâchez : ${from.name} prend la place de ${to.name}`]);
  }

  private dropWagon(pointer: Phaser.Input.Pointer): void {
    const d = this.wagonDrag;
    if (!d) return;
    this.wagonDrag = null;
    this.dropMark.clear();
    if (d.moved) {
      this.cursorLook = '';
      this.aimCursor();
      this.hoverKey = '';
    }
    // Pas de glissé : c'était un clic ordinaire.
    if (!d.moved) return this.clickAt(pointer);
    this.game.events.emit('hud-tooltip', null);
    const to = this.wagonUnder(pointer);
    const ids = wagonsOf(this.session.state).map((w) => w.id);
    if (!to || to.id === d.id) return;
    const next = ids.filter((id) => id !== d.id);
    next.splice(ids.indexOf(to.id), 0, d.id);
    const err = this.session.act({ type: 'roadHalt', act: { do: 'order', ids: next } });
    if (err) this.game.events.emit('toast', err);
    else sound.play('ui-clic');
  }

  /** Entrée pendant une visée : lancer sur les cibles déjà choisies, ou sur ce que la souris vise. */
  private confirmAim(): void {
    const me = this.activePartyMember();
    const m = this.mode;
    if (!me || this.busy || m.kind === 'auto') return;
    const picked =
      'picks' in m && m.picks?.length ? this.creature(m.picks.at(-1) ?? '') : undefined;
    if (picked && (m.kind === 'spell' || (m.kind === 'sew' && m.picks.length > 1))) {
      const whole = m.kind === 'spell' && spellById(m.spellId).id === 'forceBarrage';
      this.shiftClick = whole;
      const err = this.combatClick(me, picked, undefined);
      this.shiftClick = false;
      if (err) this.refuse(err);
      return;
    }
    const pointer = this.input.activePointer;
    if (this.card) return this.clickCard(this.card);
    if (this.isOverUi(pointer)) return this.refuse('Choisissez d’abord une cible.');
    this.clickAt(pointer);
  }

  /** Un clic qui ne fait rien dit pourquoi, là où l'on regarde. */
  private refuse(text: string): void {
    this.game.events.emit('toast', text, 'refus');
  }

  private clickAt(pointer: Phaser.Input.Pointer): void {
    if (this.isOverUi(pointer) || !this.mapView) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = pickGround(this.index, world.x, world.y);
    const state = this.session.state;
    const target = state.combat
      ? this.creatureAt(world.x, world.y, cell)
      : this.exploreTarget(world.x, world.y, cell);
    const shift = pointer.event instanceof MouseEvent && pointer.event.shiftKey;
    const aimer = state.combat ? this.activePartyMember() : undefined;
    const aimed = aimer ? this.aimCell(aimer, world.x, world.y, cell) : cell;

    if (!state.combat && this.tool) {
      const spot = this.toolCell(world.x, world.y, cell);
      if (!spot) return;
      const pos = { x: spot.x, y: spot.y, layer: spot.layer };
      if (this.tool === 'guard') {
        this.postGuard(target, pos);
        return;
      }
      const err = this.session.act(
        this.tool === 'remove'
          ? { type: 'removeWork', pos }
          : this.tool === 'mend'
            ? { type: 'mendWork', pos }
            : this.tool === 'plate'
              ? { type: 'plateWork', pos }
              : { type: 'buildWork', kind: this.tool, pos },
      );
      if (err) this.game.events.emit('toast', err);
      return;
    }

    if (!state.combat) {
      if (this.busy) return;
      const npc = target ? undefined : this.npcAt(world.x, world.y, cell);
      if (npc) {
        this.talkTo(npc);
        return;
      }
      const box = target?.side === 'enemy' ? undefined : this.containerAt(world.x, world.y, cell);
      if (box) {
        this.search(box);
        return;
      }
      if (target?.side === 'enemy') {
        const err = this.session.engage(target.id);
        if (err) this.game.events.emit('toast', err);
        return;
      }
      // Lot 12 : hors combat, un clic sur la porte du donjon l'ouvre ou la ferme (héros à côté).
      if (target?.structure === 'door' && !target.dead) {
        const st = this.session.state;
        const prep = st.survival?.phase === 'prep';
        const hero = st.creatures.find(
          (c) =>
            (prep || st.selectedIds.includes(c.id)) &&
            this.session.canControl(c.id) &&
            !c.dead &&
            c.mapId === target.mapId &&
            (prep ||
              Math.max(Math.abs(c.pos.x - target.pos.x), Math.abs(c.pos.y - target.pos.y)) === 1),
        );
        if (!hero) {
          this.game.events.emit(
            'toast',
            `${target.name} (${target.doorOpen ? 'ouverte' : 'fermée'}) : placez un héros sélectionné à côté pour l’ouvrir ou la fermer.`,
          );
          return;
        }
        const r = this.session.dispatch([{ type: 'door', creatureId: hero.id, doorId: target.id }]);
        if (r.rejected[0]) this.game.events.emit('toast', r.rejected[0]);
        return;
      }
      // Lot 7 : un ouvrage ou un garde du fortin : sa fiche en une ligne.
      if (target && (target.structure || target.npcAlly)) {
        this.game.events.emit('toast', this.defenderLine(target), 'info');
        return;
      }
      if (target?.side === 'party') {
        this.selectCharacter(target.id, shift);
        return;
      }
      if (state.selectedIds.length === 0 || !cell) return;
      const walk = state.road?.walk;
      const spot = walk ? spotsOf(walk.id).findIndex((p) => samePos(p, cell)) : -1;
      if (walk && spot >= 0 && isFound(walk, spot)) return this.footGo(spot);
      if (!this.session.moveSelection(cell)) this.game.events.emit('toast', 'Case inaccessible');
      return;
    }

    const me = this.activePartyMember();
    if (!me || this.busy) return;
    const here = { x: pointer.x, y: pointer.y };
    const again = this.struck && Math.hypot(here.x - this.struck.x, here.y - this.struck.y) < 14;
    this.struck = null;
    if (again && this.mode.kind === 'auto' && !this.aimsAt(me, target)) {
      this.game.events.emit('toast', 'La cible est tombée. Recliquez pour marcher ici.', 'info');
      return;
    }
    const strikes = this.aimsAt(me, target);
    if (this.askFriend(me, target)) return;
    this.shiftClick = shift;
    const err = this.combatClick(me, target, aimed);
    this.shiftClick = false;
    if (!err) {
      if (strikes) this.struck = here;
      return;
    }
    // Rien ne s'est passé et d'autres pions sont dessous : le prochain clic au même endroit y va.
    const stack = this.stackAt(world.x, world.y, cell).filter((c) => !c.dead);
    if (stack.length > 1) {
      this.pick = { x: pointer.x, y: pointer.y, shift: this.pick.shift + 1 };
      this.hoverKey = '';
      const next = stack[this.pick.shift % stack.length];
      this.refuse(`${err} Recliquez ici pour viser ${next?.name}.`);
    } else this.refuse(err);
  }

  /** Outil « poster » : un clic choisit le garde, le suivant sa case. */
  private postGuard(target: Creature | undefined, pos: Pos): void {
    this.hoverKey = '';
    if (target?.npcAlly && !target.dead) {
      this.posted = target.id;
      this.game.events.emit('toast', `${target.name} : cliquez sur la case de son poste.`, 'info');
      return;
    }
    if (!this.posted) {
      this.game.events.emit('toast', 'Cliquez d’abord sur un garde.');
      return;
    }
    const err = this.session.act({ type: 'placeGuard', guardId: this.posted, pos });
    if (err) this.game.events.emit('toast', err);
    else this.posted = null;
  }

  /** Construction : cases interdites près des arrivées, fantôme de l'ouvrage et cases couvertes. */
  private updateGhost(cell: Cell | undefined, ok: boolean): void {
    const s = this.session.state;
    const kind = !s.combat && this.tool && this.tool in WORKS ? (this.tool as WorkKind) : null;
    const key = kind ? `${s.rev}|${kind}|${cell ? this.index.keyOf(cell) : -1}` : '';
    if (key === this.toolKey) return;
    const base = kind ? `${s.rev}|${kind}|` : '';
    if (!base || !this.toolKey.startsWith(base)) {
      this.forbidden.clear();
      if (kind && kind !== 'portcullis') {
        const gap = spawnGap(kind);
        const spawns = Object.entries(this.index.def.spawns).filter(([n]) =>
          n.startsWith('vague-'),
        );
        this.forbidden.show(
          this.index,
          this.index.def.cells.filter(
            (c) =>
              c.walkable &&
              spawns.some(([, a]) => Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y)) < gap),
          ),
          AREA_BAD_COLOR,
          0.3,
        );
      }
    }
    this.toolKey = key;
    this.ghost?.destroy();
    this.ghost = null;
    this.covered.clear();
    if (!kind || !cell || kind === 'portcullis') return;
    const at = gridToScreen(cell.x, cell.y, cell.z);
    this.ghost = addDecor(this, GHOSTS[kind], at.x, at.y);
    this.ghost
      ?.setAlpha(0.7)
      .setTint(ok ? 0xffffff : 0xff7a6a)
      .setDepth(depthOf(cell.x, cell.y, cell.z, true) + 2);
    const feet = COVER_FEET[kind];
    if (!feet) return;
    const from = { x: cell.x, y: cell.y, layer: cell.layer };
    const seen = this.index.def.cells.filter(
      (c) =>
        c.walkable &&
        distanceFeet(from, c) <= feet &&
        (kind !== 'ballista' ||
          coverOnLine(s, this.session.world, this.index.def.id, from, cell.z + 1, c, c.z, []) !==
            'blocked'),
    );
    this.covered.show(this.index, seen, REACH_COLOR, 0.32);
  }

  /** À cheval, au guidon ou dans la caisse : comment le peindre. */
  private rideOf(c: Creature): { cut: number; lift: number; up: number; horse?: boolean } | null {
    if (c.saddle) return { cut: 0.3, lift: 0, up: SADDLE_HIGH, horse: true };
    const v = c.dead || !this.road ? undefined : vehicleAt(this.session.state, c.pos);
    if (!v || !isRidden(v)) return null;
    const inBox = v.kind === 'sidecar' && c.pos.y !== v.y;
    return {
      cut: inBox ? 0.42 : 0.3,
      lift: rideLift(c.pos.y),
      up: v.kind === 'cheval' ? SADDLE_UP : 0,
    };
  }

  /** Rogue Riders : saut d'un plancher à l'autre, course comprise. */
  private hopOver(me: Creature, cell: Cell): ReturnType<typeof hopPlan> {
    const s = this.session.state;
    return s.road ? hopPlan(s, this.session.world, me, cell) : null;
  }

  /** Clic au-delà du vide : course puis bond. '' si c'est fait, null si l'on y va à pied. */
  private hopTo(me: Creature, cell: Cell): string | null {
    if (!this.session.state.road || this.session.planCombatMove(cell)) return null;
    const hop = this.hopOver(me, cell);
    if (!hop) return null;
    const r = this.session.dispatch([
      ...(hop.path ? [{ type: 'stride' as const, creatureId: me.id, path: hop.path }] : []),
      { type: 'leap' as const, creatureId: me.id, to: hop.to },
    ]);
    return r.rejected[0] ?? '';
  }

  /** La munition de la catapulte : elle monte, retombe, et tout s'embrase, la route comprise. */
  private lob(e: Extract<GameEvent, { type: 'bossZone' }>, next: (ms: number) => void): void {
    const from = this.fxPoint(e.creatureId);
    const spots = e.cells.map((p) => {
      const z = this.index.cellsAt(p.x, p.y).find((c) => c.walkable)?.z ?? 0;
      const at = gridToScreen(p.x, p.y, z);
      return { x: at.x, y: at.y, depth: depthOf(p.x, p.y, z, true) };
    });
    const land = (): void => {
      this.cameras.main.shake(420, 0.012);
      this.syncAll();
      if (to) {
        const flash = this.add.graphics({ x: to.x, y: to.y - 16 }).setDepth(2_100_000);
        flash.fillStyle(0xff8a3c, 0.55).fillEllipse(0, 0, 300, 190);
        flash.fillStyle(0xffe2a0, 0.8).fillEllipse(0, 0, 170, 110);
        this.tweens.add({
          targets: flash.setScale(0.25),
          scale: 1.25,
          alpha: 0,
          duration: 480,
          ease: 'Cubic.easeOut',
          onComplete: () => flash.destroy(),
        });
      }
      next(
        this.fx.cast({
          spellId: 'fireball',
          damage: e.damage,
          targeting: 'burst',
          from: null,
          targets: [],
          cells: spots,
        }),
      );
    };
    const to = spots[Math.floor(spots.length / 2)];
    if (!from || !to) return land();
    const pot = this.add.graphics().setDepth(2_100_000);
    pot.fillStyle(0x15100c, 1).fillCircle(0, 0, 11);
    pot.fillStyle(0xff8a3c, 1).fillCircle(0, 0, 8);
    pot.fillStyle(0xffe9ae, 1).fillCircle(-2, -2, 4);
    const y0 = from.y - 60;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 750,
      onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        pot.setPosition(
          from.x + (to.x - from.x) * k,
          y0 + (to.y - y0) * k - Math.sin(k * Math.PI) * 190,
        );
      },
      onComplete: () => {
        pot.destroy();
        land();
      },
    });
  }

  /** Clic pendant notre tour : renvoie ce qui l'empêche, ou null si l'action est partie. */
  private combatClick(
    me: Creature,
    target: Creature | undefined,
    cell: Cell | undefined,
  ): string | null {
    let err: string | null = null;
    const mode = this.mode;
    if (mode.kind === 'spell') {
      const r = this.castFromMode(me, mode, target, cell);
      if (r === 'keep') return null;
      err = r;
    } else if (mode.kind === 'oil') {
      err = cell
        ? this.session.act({
            type: 'pourOil',
            creatureId: me.id,
            cauldronId: mode.cauldronId,
            point: { x: cell.x, y: cell.y, layer: cell.layer },
          })
        : 'Choisissez une case.';
    } else if (mode.kind === 'flame') {
      err = cell
        ? this.session.act({
            type: 'fireFlamer',
            creatureId: me.id,
            engineId: mode.engineId,
            point: { x: cell.x, y: cell.y, layer: cell.layer },
          })
        : 'Choisissez une direction.';
    } else if (mode.kind === 'shell') {
      err = cell
        ? this.session.act({
            type: 'fireCatapult',
            creatureId: me.id,
            engineId: mode.engineId,
            point: { x: cell.x, y: cell.y, layer: cell.layer },
          })
        : 'Visez un char, ou un wagon.';
    } else if (mode.kind === 'breath') {
      err = cell
        ? this.session.act({
            type: 'breath',
            creatureId: me.id,
            point: { x: cell.x, y: cell.y, layer: cell.layer },
          })
        : 'Choisissez une direction.';
    } else if (mode.kind === 'delay') {
      // Lot 9 : Retarder : la créature cliquée sur la carte, comme dans la barre d'initiative.
      err =
        target && target.id !== me.id
          ? this.session.act({ type: 'delay', creatureId: me.id, afterId: target.id })
          : 'Cliquez la créature après laquelle jouer (sur la carte ou dans la barre d’initiative).';
    } else if (mode.kind === 'item') {
      err = target
        ? this.session.act({
            type: 'activateItem',
            creatureId: me.id,
            itemId: mode.itemId,
            targetId: target.id,
          })
        : 'Choisissez une cible.';
    } else if (mode.kind === 'battleMedicine') {
      err =
        target && target.side === 'party'
          ? this.session.act({ type: 'battleMedicine', creatureId: me.id, targetId: target.id })
          : 'Choisissez un allié au contact.';
    } else if (mode.kind === 'sew') {
      err = this.aimSewing(me, mode.picks, target);
      if (err === 'keep') return null;
    } else if (mode.kind === 'multishot') {
      err = this.aimShots(me, mode, target);
      if (err === 'keep') return null;
    } else if (mode.kind === 'shade') {
      const to = cell ? { x: cell.x, y: cell.y, layer: cell.layer } : undefined;
      err = to
        ? this.session.act({ type: 'shade', creatureId: me.id, to })
        : 'Choisissez une case libre.';
    } else if (mode.kind === 'leap') {
      const to = cell ? this.leapCell(me, cell) : undefined;
      err = to
        ? this.session.act(
            mode.how
              ? { type: 'launch', creatureId: me.id, how: mode.how, to }
              : { type: 'leap', creatureId: me.id, to },
          )
        : 'Bond impossible vers cette case.';
    } else if (mode.kind === 'tumble') {
      const to = cell ? this.leapCell(me, cell) : undefined;
      err = to
        ? this.session.act({ type: 'tumble', creatureId: me.id, to })
        : 'Choisissez une case en surbrillance, de l’autre côté d’un ennemi.';
    } else if (mode.kind === 'maneuver' && mode.grab) {
      const to = cell ? this.leapCell(me, cell) : undefined;
      err = to
        ? this.session.act({
            type: 'maneuver',
            creatureId: me.id,
            kind: mode.maneuver,
            targetId: mode.grab,
            to,
            ...(mode.assured ? { assured: true } : {}),
          })
        : 'Choisissez une case en surbrillance.';
    } else if (mode.kind === 'maneuver' && mode.maneuver === 'reposition') {
      if (!target) err = 'Choisissez d’abord un ennemi au contact.';
      else {
        const ev = evaluateManeuver(
          this.session.state,
          this.session.world,
          me,
          'reposition',
          target,
        );
        if (ev.possible) {
          this.setMode({ ...mode, grab: target.id });
          return null;
        }
        err = ev.reason ?? 'Impossible.';
      }
    } else if (mode.kind === 'climb') {
      const option = cell ? this.climbOptionAt(me, cell) : undefined;
      err = option
        ? this.session.act({ type: 'climb', creatureId: me.id, to: option.to })
        : 'Choisissez une case en surbrillance (au-delà d’une palissade, d’un mur ou d’une fenêtre).';
    } else if (mode.kind === 'seek') {
      err = cell
        ? this.session.act({
            type: 'seek',
            creatureId: me.id,
            point: { x: cell.x, y: cell.y, layer: cell.layer },
          })
        : 'Choisissez une case.';
    } else if (mode.kind === 'sneak') {
      const path = cell ? this.session.planSneak(cell) : null;
      err = path
        ? this.session.act({ type: 'sneak', creatureId: me.id, path })
        : 'Case hors de portée (moitié de votre Vitesse).';
    } else if (target && this.isOffensiveTarget(me, target)) {
      err = this.actOnEnemy(me, target);
    } else if (cell) {
      if (mode.kind === 'suddenCharge' && mode.shield) {
        const plan = this.session.planCombatMove(cell);
        err =
          plan && plan.strides.length === 1 && plan.strides[0]
            ? this.session.act({
                type: 'suddenCharge',
                creatureId: me.id,
                path: plan.strides[0],
                weaponId: mode.weaponId,
                shield: true,
              })
            : 'Trop loin : une seule action Marcher.';
      } else if (mode.kind === 'strike' && mode.art) err = 'Choisissez un ennemi au contact.';
      else if (mode.kind === 'step')
        err = this.session.act({ type: 'step', creatureId: me.id, to: cell });
      else if (mode.kind === 'strike')
        err = this.session.act({
          type: 'strikeCell',
          creatureId: me.id,
          weaponId: mode.weaponId,
          cell: { x: cell.x, y: cell.y, layer: cell.layer },
        });
      else if (mode.kind === 'auto') err = this.hopTo(me, cell) ?? this.session.combatMove(cell);
      else err = 'Choisissez une cible.';
    }
    if (!err) {
      this.pick.shift = 0;
      this.setMode({ kind: 'auto' });
    }
    return err;
  }

  /**
   * Cible d'une action offensive : tout ennemi ; un allié seulement quand une action offensive
   * est choisie dans la barre (Frapper, Démoraliser, Chasser une proie, Charge soudaine).
   */
  private isOffensiveTarget(me: Creature, target: Creature): boolean {
    if (target.dead || target.id === me.id) return false;
    if (target.side === 'enemy') return true;
    const k = this.mode.kind;
    return (
      k === 'strike' ||
      k === 'demoralize' ||
      k === 'ballista' ||
      k === 'huntPrey' ||
      k === 'suddenCharge'
    );
  }

  /** Lot 8, étape 3 : escalade possible vers la colonne visée. */
  private climbOptionAt(me: Creature, cell: Cell): ClimbOption | undefined {
    return climbOptions(this.session.state, this.session.world, me).find(
      (o) => o.to.x === cell.x && o.to.y === cell.y,
    );
  }

  /** L'action en cours se vise-t-elle sur des cases que l'on allume ? */
  private picksCell(): boolean {
    const m = this.mode;
    return ['leap', 'climb', 'tumble'].includes(m.kind) || (m.kind === 'maneuver' && !!m.grab);
  }

  /** Cases d'arrivée du saut en cours : Bond, tremplin ou filin. */
  private landings(me: Creature): Pos[] {
    const s = this.session.state;
    const world = this.session.world;
    if (this.mode.kind === 'tumble') return tumbleOptions(s, world, me).map((o) => o.to);
    if (this.mode.kind === 'maneuver' && this.mode.grab) {
      const held = this.creature(this.mode.grab);
      return held ? repositionCells(s, world, me, held).map((x) => x.to) : [];
    }
    const how = this.mode.kind === 'leap' ? this.mode.how : undefined;
    return how ? launchTargets(s, world, me, how) : leapTargets(s, world, me);
  }

  /** Case d'arrivée d'un Bond correspondant à la colonne visée. */
  private leapCell(me: Creature, cell: Cell): Pos | undefined {
    const c = this.landings(me).find((x) => x.x === cell.x && x.y === cell.y);
    return c ? { x: c.x, y: c.y, layer: c.layer } : undefined;
  }

  /** Le sort vise-t-il une zone choisie à la souris (et non des créatures) ? */
  private isAreaSpell(mode: Extract<CombatMode, { kind: 'spell' }>): boolean {
    const t = spellForm(spellById(mode.spellId), mode.actions).targeting;
    return (
      t === 'cone' ||
      t === 'burst2x2' ||
      t === 'line' ||
      t === 'burst' ||
      t === 'point' ||
      t === 'wall' ||
      t === 'emanation' ||
      (mode.spellId === 'heal' && mode.actions === 3)
    );
  }

  /** Le sort en cours peut-il viser ce point ? Null : ce mode ne vise pas un point. */
  private pointOk(me: Creature, c: Cell): boolean | null {
    const mode = this.mode;
    const s = this.session.state;
    const world = this.session.world;
    const point = { x: c.x, y: c.y, layer: c.layer };
    if (mode.kind === 'oil') {
      const b = this.creature(mode.cauldronId);
      return !!b && evaluateOil(s, world, b, c).possible;
    }
    if (mode.kind !== 'spell') return null;
    const spell = spellForm(spellById(mode.spellId), mode.actions);
    if (spell.targeting === 'summon') return !summonCellProblem(s, world, me, spell, point);
    if (!['burst', 'burst2x2', 'point', 'wall'].includes(spell.targeting)) return null;
    return resolveSpell(
      s,
      world,
      me,
      spell.id,
      mode.actions,
      [],
      point,
      true,
      mode.rank,
      !!mode.itemId,
      !!mode.turned,
    ).ok;
  }

  /**
   * Case visée par un sort de zone : celle sous la souris (le sol plutôt que le haut du mur dessiné
   * devant), sinon la plus proche, à deux cases au plus, où le sort peut partir.
   */
  private aimCell(me: Creature, wx: number, wy: number, cell: Cell | undefined): Cell | undefined {
    if (this.mode.kind !== 'spell' && this.mode.kind !== 'oil') return cell;
    const under = cellsUnder(this.index, wx, wy);
    const key = `${this.session.state.rev}|${JSON.stringify(this.mode)}|${under.map((c) => this.index.keyOf(c)).join()}`;
    if (key === this.snap.key) return this.snap.cell;
    const found = this.findAim(me, under, cell);
    this.snap = { key, cell: found };
    return found;
  }

  private findAim(me: Creature, under: readonly Cell[], cell: Cell | undefined): Cell | undefined {
    const first = under[0];
    if (!first || this.pointOk(me, first) === null) return cell;
    const ground = [...under].sort((a, b) => Number(b.walkable) - Number(a.walkable));
    const direct = ground.find((c) => this.pointOk(me, c));
    if (direct) return direct;
    const near: { c: Cell; d: number }[] = [];
    for (const base of ground.slice(0, 2))
      for (let dx = -2; dx <= 2; dx++)
        for (let dy = -2; dy <= 2; dy++)
          for (const c of this.index.cellsAt(base.x + dx, base.y + dy))
            if (c.walkable && (dx || dy)) near.push({ c, d: dx * dx + dy * dy });
    near.sort((a, b) => a.d - b.d);
    return near.find((x) => this.pointOk(me, x.c))?.c ?? ground[0] ?? cell;
  }

  private spellPoint(
    mode: Extract<CombatMode, { kind: 'spell' }>,
    cell: Cell | undefined,
  ): Pos | undefined {
    const t = spellForm(spellById(mode.spellId), mode.actions).targeting;
    if (
      (t === 'cone' ||
        t === 'burst2x2' ||
        t === 'line' ||
        t === 'burst' ||
        t === 'point' ||
        t === 'wall') &&
      cell
    )
      return { x: cell.x, y: cell.y, layer: cell.layer };
    return undefined;
  }

  /**
   * Clic en mode sort. Renvoie 'keep' quand le mode continue (2e cible d'Arc électrique),
   * un message d'erreur, ou null si le sort est lancé.
   */
  private castFromMode(
    me: Creature,
    mode: Extract<CombatMode, { kind: 'spell' }>,
    target: Creature | undefined,
    cell: Cell | undefined,
  ): string | null | 'keep' {
    const base = {
      type: 'castSpell' as const,
      creatureId: me.id,
      spellId: mode.spellId,
      actions: mode.actions,
      ...(mode.rank !== undefined ? { rank: mode.rank } : {}),
      ...(mode.itemId ? { itemId: mode.itemId } : {}),
      ...(mode.energy ? { energy: mode.energy } : {}),
      ...(mode.turned ? { turned: true } : {}),
    };
    // Lot 7 : convocation : la case où la créature apparaît.
    if (spellForm(spellById(mode.spellId), mode.actions).targeting === 'summon') {
      if (!cell) return 'Choisissez une case libre à 30 ft.';
      return this.session.act({
        ...base,
        point: { x: cell.x, y: cell.y, layer: cell.layer },
        ...(mode.summonId ? { summonId: mode.summonId } : {}),
      });
    }
    if (this.isAreaSpell(mode)) {
      const point = this.spellPoint(mode, cell);
      const t = spellForm(spellById(mode.spellId), mode.actions).targeting;
      if (
        (t === 'cone' ||
          t === 'burst2x2' ||
          t === 'line' ||
          t === 'burst' ||
          t === 'point' ||
          t === 'wall') &&
        !point
      )
        return 'Choisissez une case.';
      return this.session.act({ ...base, ...(point ? { point } : {}) });
    }
    if (!target) return 'Choisissez une cible.';
    const spell = spellForm(spellById(mode.spellId), mode.actions);
    if (spell.id === 'forceBarrage') return this.aimShards(me, mode, target, base);
    const max = spell.maxTargets ?? 1;
    if (mode.picks.includes(target.id)) return this.session.act({ ...base, targetIds: mode.picks });
    const picks = [...mode.picks, target.id];
    const s = this.session.state;
    const r = resolveSpell(
      s,
      this.session.world,
      me,
      mode.spellId,
      mode.actions,
      picks,
      undefined,
      true,
      mode.rank,
      !!mode.itemId,
    );
    if (!r.ok) return r.reason ?? 'Cible invalide.';
    if (picks.length < max) {
      // Une autre cible possible ? Sinon on lance tout de suite.
      const other = s.creatures.some(
        (c) =>
          !picks.includes(c.id) &&
          resolveSpell(
            s,
            this.session.world,
            me,
            mode.spellId,
            mode.actions,
            [...picks, c.id],
            undefined,
            true,
            mode.rank,
            !!mode.itemId,
          ).ok,
      );
      if (other) {
        this.setMode({ ...mode, picks });
        this.game.events.emit(
          'toast',
          `${target.name} choisi : 2e cible, ou recliquez dessus pour une seule.`,
          'info',
        );
        return 'keep';
      }
    }
    return this.session.act({ ...base, targetIds: picks });
  }

  /** Coudre : un premier ennemi, puis l'autre ; avec le Point double, un troisième s'il y en a un. */
  private aimSewing(
    me: Creature,
    before: readonly string[],
    target: Creature | undefined,
  ): string | null {
    const s = this.session.state;
    const world = this.session.world;
    if (!target) return 'Choisissez un ennemi.';
    const send = (targetIds: string[]): string | null =>
      this.session.act({ type: 'sew', creatureId: me.id, targetIds });
    if (before.includes(target.id))
      return before.length > 1 ? send([...before]) : 'Choisissez un autre ennemi.';
    const why = sewProblem(s, world, me, target, before);
    if (why) return why;
    const picks = [...before, target.id];
    const more =
      picks.length < threadEnds(s) && s.creatures.some((c) => !sewProblem(s, world, me, c, picks));
    if (picks.length >= 2 && !more) return send(picks);
    if (!more) return `Personne d’autre à portée de fil autour de ${target.name}.`;
    this.setMode({ kind: 'sew', picks });
    if (picks.length >= 2)
      this.game.events.emit(
        'toast',
        `Un troisième ennemi, ou recliquez sur ${target.name} pour coudre ces deux-là.`,
        'info',
      );
    return 'keep';
  }

  /** Double ou Triple tir : un clic par flèche, sur la même cible si la règle le permet. */
  private aimShots(
    me: Creature,
    mode: Extract<CombatMode, { kind: 'multishot' }>,
    target: Creature | undefined,
  ): string | null {
    if (!target) return 'Choisissez une cible.';
    const picks = [...mode.picks, target.id];
    const why = this.shotsProblem(me, mode, picks);
    if (why) return why;
    if (picks.length === mode.count && mode.bolt)
      return this.session.act({ type: 'twinStrike', creatureId: me.id, targetIds: picks });
    if (picks.length === mode.count)
      return this.session.act({
        type: 'multishot',
        creatureId: me.id,
        weaponId: mode.weaponId,
        targetIds: picks,
      });
    this.setMode({ ...mode, picks });
    return 'keep';
  }

  private shotsProblem(
    me: Creature,
    mode: Extract<CombatMode, { kind: 'multishot' }>,
    picks: readonly string[],
  ): string | null {
    const { state, world } = this.session;
    return mode.bolt
      ? twinProblem(state, world, me, picks)
      : multishotProblem(state, world, me, mode.weaponId, mode.count, picks);
  }

  /** Rang auquel ce mode lance le sort. */
  private modeRank(me: Creature, mode: Extract<CombatMode, { kind: 'spell' }>): number {
    return (
      mode.rank ??
      castRank(this.session.world, me, mode.spellId) ??
      Math.max(1, spellById(mode.spellId).rank)
    );
  }

  /**
   * Projectile magique : un clic par projectile, sur la même créature si on veut. Maj + clic envoie
   * tous ceux qui restent sur la cible.
   */
  private aimShards(
    me: Creature,
    mode: Extract<CombatMode, { kind: 'spell' }>,
    target: Creature,
    base: Omit<Extract<Intent, { type: 'castSpell' }>, 'targetIds'>,
  ): string | null | 'keep' {
    const n = barrageShards(spellById(mode.spellId), this.modeRank(me, mode), mode.actions);
    const left = Math.max(1, n - mode.picks.length);
    const picks = [...mode.picks, ...Array<string>(this.shiftClick ? left : 1).fill(target.id)];
    const r = resolveSpell(
      this.session.state,
      this.session.world,
      me,
      mode.spellId,
      mode.actions,
      picks,
      undefined,
      true,
      mode.rank,
      !!mode.itemId,
    );
    if (!r.ok) return r.reason ?? 'Cible invalide.';
    if (picks.length < n) {
      this.setMode({ ...mode, picks });
      return 'keep';
    }
    return this.session.act({ ...base, targetIds: picks });
  }

  /** « Gobelin ×2, Ogre ×1 » : projectiles déjà attribués. */
  private shardShares(picks: readonly string[]): string {
    const n = new Map<string, number>();
    for (const id of picks) n.set(id, (n.get(id) ?? 0) + 1);
    return [...n].map(([id, k]) => `${this.creature(id)?.name ?? id} ×${k}`).join(', ');
  }

  /** Pousser : la cible bascule-t-elle dans le vide, ou bute-t-elle contre un obstacle ? */
  private shoveLines(me: Creature, target: Creature): string[] {
    const s = this.session.state;
    const world = this.session.world;
    const near = pushPath(s, world, me, target, 5);
    const far = pushPath(s, world, me, target, 10);
    if (near.over || far.over) {
      const when = near.over ? 'Réussite' : 'Réussite critique';
      if (flies(world, target)) return [`${when} : il bat des ailes et ne tombe pas`];
      if (s.road && !s.road.scene && !s.road.walk)
        return [
          `${when} : TOMBE SUR LA ROUTE, éliminé (Réflexes DD ${GRAB_EDGE_DC} pour se rattraper)`,
        ];
      if (s.road) return [`${when} : tombe du convoi, 5 dégâts et à terre`];
      return [
        `${when} : TOMBE DANS LE RAVIN, ${CHASM_FEET / 2} dégâts (Réflexes DD ${GRAB_EDGE_DC} pour se rattraper)`,
      ];
    }
    return near.path.length < 2 ? ['Il est bloqué derrière : il ne reculera pas'] : [];
  }

  /** Test nu à réussir d'abord, contre une cible masquée ou cachée. */
  private flatLines(me: Creature, targets: readonly Creature[]): string[] {
    return targets.flatMap((t) => {
      const a = detectionOf(this.session.state, this.session.world, me, t);
      const dc = flatCheckDc(a);
      if (dc <= 0) return [];
      const who = targets.length > 1 ? `${t.name}, ` : '';
      return `D’abord un test nu DD ${dc} (${who}${a === 'concealed' ? 'masquée' : 'cachée'}) : ${Math.round(flatCheckChance(dc) * 100)} %, sinon l’action est perdue`;
    });
  }

  /** Infobulle d'un sort sur une cible ou une zone. */
  private spellTooltip(
    me: Creature,
    mode: Extract<CombatMode, { kind: 'spell' }>,
    target: Creature | undefined,
    cell: Cell | undefined,
  ): { lines: string[]; cells: Pos[]; ok: boolean } {
    const world = this.session.world;
    const s = this.session.state;
    const spell = spellForm(spellById(mode.spellId), mode.actions);
    const av = spellAvailability(world, me, spell.id);
    const rank = mode.rank ?? castRank(world, me, spell.id) ?? Math.max(1, spell.rank);
    const source = mode.itemId
      ? ` — ${itemById(mode.itemId).name}`
      : av.source === 'bond'
        ? ' — objet lié'
        : '';
    const shaped = me.spellshape ? ` · ${SPELLSHAPES[me.spellshape].name}` : '';
    const head = `${spell.name}${spell.rank === 0 || rank > spell.rank ? ` (rang ${rank})` : ''} (${mode.actions} action${mode.actions > 1 ? 's' : ''})${source}${shaped}`;
    // Lot 7 : convocation : la créature choisie et la case d'arrivée.
    if (spell.targeting === 'summon') {
      const t = mode.summonId ? world.templates[mode.summonId] : undefined;
      const point = cell ? { x: cell.x, y: cell.y, layer: cell.layer } : undefined;
      const problem = summonCellProblem(s, world, me, spell, point);
      return {
        lines: [
          head,
          t ? `${t.name} — ${t.summary}` : spell.summary,
          problem
            ? `Impossible : ${problem}`
            : 'Cliquez : la créature apparaît ici et agit aussitôt.',
        ],
        cells: point ? [point] : [],
        ok: !problem,
      };
    }
    const pct = (x: number): string => `${Math.round(x * 100)} %`;
    const area = this.isAreaSpell(mode);
    const barrage = spell.id === 'forceBarrage';
    const shards = barrage ? barrageShards(spell, rank, mode.actions) : 1;
    const picks = area
      ? []
      : barrage && target
        ? [...mode.picks, target.id].slice(0, shards)
        : target
          ? [...mode.picks.filter((id) => id !== target.id), target.id]
          : mode.picks;
    const r = resolveSpell(
      s,
      world,
      me,
      spell.id,
      mode.actions,
      picks,
      this.spellPoint(mode, cell),
      true,
      mode.rank,
      !!mode.itemId,
      !!mode.turned,
    );
    if (!area && !target)
      return { lines: [head, spellSummaryAt(spell, rank)], cells: [], ok: false };
    if (!r.ok) {
      const lines = [head, `Impossible : ${r.reason ?? ''}`];
      let cells = r.cells;
      if (area && cell && spell.targeting === 'burst') {
        cells = columnsToCells(this.index, burstRadiusColumns(cell, spell.areaFeet ?? 20));
        lines.push('En rouge : la zone voulue. Aucune case voisine ne convient non plus.');
      } else if (!area && target) cells = [target.pos];
      return { lines, cells, ok: false };
    }
    // Une zone ne trahit pas ce que l'équipe ne perçoit pas ; ce qu'elle entend reste sans nom.
    const heard = (t: Creature): boolean => area && t.side !== me.side && !this.shownCreature(t);
    const targets = r.targets.filter((t) => !heard(t) || this.awarenessOf(t) === 'hidden');
    const nameOf = (t: Creature): string => (heard(t) ? 'Une créature cachée' : t.name);
    // Un sort qui vise (et non une zone) demande le test nu, comme une Frappe.
    const lines = [head, ...(area ? [] : this.flatLines(me, targets))];
    if (this.snapped && area) lines.push('Au plus près de la souris : la zone dessinée.');
    const firstPick = !barrage && mode.picks[0] ? this.creature(mode.picks[0]) : undefined;
    if (firstPick && target && firstPick.id !== target.id)
      lines.push(`1re cible : ${firstPick.name} (recliquez-la pour ne viser qu’elle)`);
    const dmg = spellDamageAt(spell, rank);
    // Ce que la cible oppose à ce type de dégâts, si le groupe s'en est souvenu.
    const defense = (t: Creature): string =>
      dmg && t.side === 'enemy' && defensesKnown(s, t)
        ? throughLore(s, world, t, { [dmg.type]: 1 })
            .notes.map((n) => ` · ${n}`)
            .join('')
        : '';
    const num = (x: number): string => x.toFixed(1).replace('.', ',');
    const dmgText = spellDamageText(s, world, me, spell, rank);
    /** Moyenne d'un coup sur cette cible, d'après ce que le groupe sait de ses défenses. */
    const mean = (t: Creature, amount: number): number =>
      dmg && t.side === 'enemy' && defensesKnown(s, t) && amount > 0
        ? throughLore(s, world, t, { [dmg.type]: amount }).total
        : amount;
    const avgHit = spellAverage(s, world, me, spell, rank);
    if (spell.attack && target) {
      const ev = evaluateSpellAttack(s, world, me, target, r.range);
      lines.push(
        `Toucher ${pct(ev.chances.success + ev.chances.critSuccess)} · critique ${pct(ev.chances.critSuccess)} · ${dmgText}${defense(target)}`,
        ...(dmg
          ? [
              `Dégâts moyens : ${num(mean(target, avgHit))} (${num(ev.chances.success * mean(target, avgHit) + ev.chances.critSuccess * mean(target, avgHit * 2))} en tenant compte du toucher)`,
            ]
          : []),
        `Jet : ${ev.modifierParts.map((p) => `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`).join(', ')}`,
        `Défense ${ev.dc} : ${ev.dcParts.map((p, i) => (i === 0 ? `${p.label} ${p.value}` : `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`)).join(', ')}`,
      );
    } else if ((barrage || spell.id === 'forceBolt') && dmg) {
      lines.push(
        `Touche automatiquement : ${dmg.count}d${dmg.sides}+${dmg.flat ?? 0} force${barrage ? ' par projectile' : ''} (moyenne ${num(avgHit)})${target ? defense(target) : ''}`,
      );
      if (barrage) {
        const before = mode.picks.length;
        if (before > 0) lines.push(`Déjà visés : ${this.shardShares(mode.picks)}`);
        lines.push(
          before + 1 < shards
            ? `Projectile ${before + 1} sur ${shards} (Maj + clic : tous ceux qui restent)`
            : shards > 1
              ? `Dernier projectile (${shards} sur ${shards}) : le sort part`
              : '1 projectile',
        );
      }
    } else if (spell.id === 'heal') {
      const sides = templateOf(world, me).abilities.healingHands ? 10 : 8;
      lines.push(
        `Rend 1d${sides}${mode.actions === 2 ? ' + 8' : ''} PV${mode.actions === 3 ? ' à toutes les créatures vivantes de la zone' : ''}`,
      );
    } else if (spell.id === 'layOnHands') {
      lines.push(
        `Rend ${dmg?.flat ?? 6} PV${target?.id === me.id ? '' : ', et +2 à la CA pendant 1 round'}`,
      );
    } else if (spell.save) {
      lines.push(
        `${SAVE_LABELS[spell.save]} contre DD ${r.dc}${spell.basicSave ? ` (basique) · ${dmgText}` : ''}`,
      );
    } else {
      lines.push(spell.summary);
    }
    if (spell.save) {
      // Les alliés d'abord, et tous : on ne découvre pas après coup qu'on a brûlé un garde.
      const allies = targets.filter((t) => t.side === me.side);
      const foes = targets.filter((t) => t.side !== me.side);
      const room = Math.max(3, 8 - allies.length);
      const shown = [...allies, ...foes.slice(0, room)];
      for (const t of shown) {
        if (heard(t)) {
          lines.push(`  ${nameOf(t)}`);
          continue;
        }
        const cover =
          spell.save === 'reflex' && (spell.targeting === 'cone' || spell.targeting === 'burst')
            ? areaCoverBonus(t, coverBetween(s, world, me, t))
            : 0;
        const mod = saveParts(world, t, spell.save, cover, spell.id === 'grease').reduce(
          (a, p) => a + p.value,
          0,
        );
        const ch = degreeChances(mod, r.dc);
        const hurt =
          spell.basicSave && dmg
            ? ch.success * mean(t, avgHit / 2) +
              ch.failure * mean(t, avgHit) +
              ch.critFailure * mean(t, avgHit * 2)
            : 0;
        lines.push(
          `  ${t.name}${t.side === me.side ? ' (ALLIÉ)' : ''} : ${pct(ch.failure + ch.critFailure)} de rater${hurt > 0 ? `, ${num(hurt)} dégâts en moyenne` : ''}${cover ? `, abri +${cover}` : ''}${defense(t)}`,
        );
      }
      const more = targets.length - shown.length;
      if (more > 0)
        lines.push(`  … et ${more} autre${more > 1 ? 's' : ''} ennemi${more > 1 ? 's' : ''}`);
    } else if (area && spell.targeting !== 'wall' && spell.id !== 'translocate') {
      const names = targets.map(
        (t) => `${nameOf(t)}${t.side !== me.side && heals(spell.id) ? ' (ennemi !)' : ''}`,
      );
      lines.push(
        names.length > 0 ? `Touche : ${names.join(', ')}` : 'Personne de visible dans la zone',
      );
    }
    if (spell.targeting === 'wall') {
      lines.push(`Mur de ${r.cells.length} cases`, 'R : tourner le mur');
    } else if (area && targets.length === 0 && !['grease', 'translocate'].includes(spell.id))
      lines.push('Aucune créature visible dans la zone.');
    lines.push('Clic : lancer · Échap : annuler');
    const friendly =
      r.targets.some((t) => t.side === me.side) && !!spell.damage && !heals(spell.id);
    return { lines, cells: r.cells, ok: !friendly };
  }

  /** Arme utilisée par un clic sur un ennemi : celle choisie, sinon la première possible (corps à corps d'abord). */
  /**
   * L'arme est-elle lancée ? Choisi dans la barre d'actions ; ou, au clic direct, quand elle revient
   * en main (Grisk) et que la cible est hors d'allonge.
   */
  private throwsAt(me: Creature, target: Creature, weaponId: string): boolean {
    if (this.mode.kind === 'strike') return this.mode.weaponId === weaponId && !!this.mode.thrown;
    // Un javelot se lance de toute façon ; Torvald et les armes qui reviennent, dès qu'on vise loin.
    const w = weaponById(weaponId);
    return (
      w.kind === 'melee' &&
      !!w.thrown &&
      me.held.includes(weaponId) &&
      (comesBack(this.session.world, me, weaponId) ||
        !!templateOf(this.session.world, me).abilities.ragingThrower) &&
      !inMeleeReach(this.session.world, me, target)
    );
  }

  private weaponFor(me: Creature, target: Creature): string | null {
    if (this.mode.kind === 'strike') return this.mode.weaponId;
    const attacks = attacksOf(this.session.world, me);
    const sorted = [...attacks].sort(
      (a, b) =>
        Number(weaponById(a.weaponId).kind === 'ranged') -
        Number(weaponById(b.weaponId).kind === 'ranged'),
    );
    for (const a of sorted) {
      if (evaluateStrike(this.session.state, this.session.world, me, target, a.weaponId).possible)
        return a.weaponId;
    }
    return sorted[0]?.weaponId ?? null;
  }

  /** Ennemi hors d'allonge : le trajet jusqu'à lui s'il reste une action pour le frapper. */
  private walkAndStrike(me: Creature, target: Creature) {
    const left = this.session.state.combat?.actionsLeft ?? 0;
    if (this.mode.kind !== 'auto' || left < 2 || target.side !== 'enemy') return null;
    const weaponId = this.weaponFor(me, target);
    if (!weaponId || weaponById(weaponId).kind !== 'melee') return null;
    if (this.throwsAt(me, target, weaponId)) return null;
    if (evaluateStrike(this.session.state, this.session.world, me, target, weaponId).possible)
      return null;
    if (!knowsWhere(detectionOf(this.session.state, this.session.world, me, target))) return null;
    const plan = this.session.planCharge(target.id, left - 1);
    const end = plan?.path[plan.path.length - 1];
    return plan && end ? { ...plan, end, weaponId } : null;
  }

  /** Suite de « Marcher + Frapper » : la Frappe part une fois arrivé et les réactions réglées. */
  private strikeOnArrival(): void {
    const next = this.followUp;
    if (!next || this.busy || this.session.state.pendingReaction) return;
    this.followUp = null;
    const me = this.activePartyMember();
    const target = this.creature(next.targetId);
    if (!me || !target || target.dead) return;
    const ev = evaluateStrike(this.session.state, this.session.world, me, target, next.weaponId);
    const err = ev.possible
      ? this.session.act({
          type: 'strike',
          creatureId: me.id,
          targetId: target.id,
          weaponId: next.weaponId,
        })
      : `Arrêté en chemin : ${ev.reason ?? 'Frappe impossible.'}`;
    if (err) this.game.events.emit('toast', err);
  }

  private actOnEnemy(me: Creature, target: Creature): string | null {
    const art = this.mode.kind === 'strike' ? this.mode.art : undefined;
    if (art === 'confident' || art === 'impaling' || art === 'bleeding')
      return this.session.act({
        type: 'finisher',
        creatureId: me.id,
        targetId: target.id,
        kind: art,
      });
    if (art === 'brutal' && this.mode.kind === 'strike')
      return this.session.act({
        type: 'viciousSwing',
        creatureId: me.id,
        targetId: target.id,
        weaponId: this.mode.weaponId,
      });
    if (art)
      return this.session.act({
        type: art === 'flurry' ? 'flurryOfBlows' : 'tigerSlash',
        creatureId: me.id,
        targetId: target.id,
      });
    const plan = this.walkAndStrike(me, target);
    if (plan) {
      const n = plan.strides.length + 1;
      if (this.armed !== target.id) {
        this.armed = target.id;
        this.hoverKey = '';
        this.game.events.emit(
          'toast',
          `Recliquez pour Marcher + Frapper ${target.name} (${n} actions).`,
          'info',
        );
        return null;
      }
      this.armed = null;
      const r = this.session.dispatch(
        plan.strides.map((path) => ({ type: 'stride' as const, creatureId: me.id, path })),
      );
      if (r.rejected[0]) return r.rejected[0];
      this.followUp = { targetId: target.id, weaponId: plan.weaponId };
      return null;
    }
    if (this.mode.kind === 'suddenCharge') {
      const { shield } = this.mode;
      const plan = this.session.planCharge(target.id, shield ? 1 : 2);
      if (!plan)
        return `${target.name} est trop loin pour une ${shield ? 'Avancée défensive' : 'Charge soudaine'}, ou déjà au contact.`;
      return this.session.act({
        type: 'suddenCharge',
        creatureId: me.id,
        path: plan.path,
        targetId: target.id,
        weaponId: this.mode.weaponId,
        ...(shield ? { shield } : {}),
      });
    }
    if (this.mode.kind === 'ballista')
      return this.session.act({
        type: 'fireBallista',
        creatureId: me.id,
        ballistaId: this.mode.ballistaId,
        targetId: target.id,
      });
    if (this.mode.kind === 'demoralize')
      return this.session.act({ type: 'demoralize', creatureId: me.id, targetId: target.id });
    if (this.mode.kind === 'maneuver')
      return this.session.act({
        type: 'maneuver',
        creatureId: me.id,
        kind: this.mode.maneuver,
        targetId: target.id,
        // Pousser : on suit la cible (au plus près, comme le permet la règle).
        ...(this.mode.maneuver === 'shove' ? { follow: true } : {}),
        ...(this.mode.assured ? { assured: true } : {}),
      });
    if (this.mode.kind === 'feint')
      return this.session.act({ type: 'feint', creatureId: me.id, targetId: target.id });
    if (this.mode.kind === 'recall')
      return this.session.act({ type: 'recall', creatureId: me.id, targetId: target.id });
    if (this.mode.kind === 'huntPrey')
      return this.session.act({ type: 'huntPrey', creatureId: me.id, targetId: target.id });
    const weaponId = this.weaponFor(me, target);
    if (!weaponId) return 'Aucune arme.';
    // Lot 9, étape 3 : lancer l'arme (trait lancer).
    const thrown = this.throwsAt(me, target, weaponId);
    return this.session.act({
      type: 'strike',
      creatureId: me.id,
      targetId: target.id,
      weaponId,
      ...(thrown ? { thrown: true } : {}),
    });
  }

  /** Texte d'infobulle d'une Frappe (C7). */
  private strikeTooltip(me: Creature, target: Creature, weaponId: string, penalty = 0): string[] {
    const thrown = this.throwsAt(me, target, weaponId);
    const art = this.mode.kind === 'strike' ? this.mode.art : undefined;
    const known = defensesKnown(this.session.state, target);
    const ev = evaluateStrike(this.session.state, this.session.world, me, target, weaponId, {
      thrown,
      penalty,
      defenses: known,
      ...(art === 'slash' ? { extraDice: SLASH_DICE } : {}),
      ...(art && art !== 'slash' && art !== 'flurry' ? { finisher: true } : {}),
    });
    const pct = (x: number): string => `${Math.round(x * 100)} %`;
    const spotter = this.spotterOf(target);
    const hidden = this.awarenessOf(target) === 'hidden' && !spotter;
    const lines = [
      `${thrown ? 'Lancer sur' : 'Frapper'} ${hidden ? 'la créature cachée' : target.name} — ${ev.weapon.name}`,
    ];
    if (spotter && !ev.from)
      lines.push(
        spotter.name === me.name
          ? `Vu par un autre ${me.name}, pas par celui-ci`
          : `Vu par ${spotter.name}, pas par ${me.name}`,
      );
    if (!ev.possible)
      return [
        ...lines,
        `Impossible : ${ev.reason ?? ''}`,
        ...(this.wayKey && this.dotted ? ['Points dorés : de là, vous le verriez'] : []),
      ];
    // Lot 8, étape 2 : test nu avant le jet d'attaque.
    if (ev.flatDc > 0)
      lines.push(
        `D’abord un test nu DD ${ev.flatDc} (${ev.awareness === 'concealed' ? 'masquée' : 'cachée'}) : ${pct((21 - ev.flatDc) / 20)}, sinon l’action est perdue`,
      );
    if (ev.from) lines.push('La dague part de l’ombre');
    // Décompte sait déjà : son dé et le résultat, au lieu des chances.
    const die = foreseen(this.session.state, me);
    if (die !== null) {
      const total = die + ev.modifier;
      lines.push(
        `Dé joué : ${die} · total ${total} contre ${ev.dc} · ${DEGREE_LABELS[degreeOf(total, ev.dc, die)]}`,
      );
    } else
      lines.push(
        `Toucher ${pct(ev.chances.success + ev.chances.critSuccess)} · critique ${pct(ev.chances.critSuccess)}`,
      );
    const num = (x: number): string => x.toFixed(1).replace('.', ',');
    lines.push(
      ev.against?.notes.length
        ? `Dégâts moyens : ${num(ev.against.total)} au lieu de ${num(ev.averageHit)} : ${ev.against.notes.join(', ')}`
        : `Dégâts moyens : ${num(ev.averageHit)}${die === null ? ` (${num(ev.expectedDamage)} en tenant compte du toucher)` : ''}`,
    );
    lines.push(
      `Jet : ${ev.modifierParts.map((p) => `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`).join(', ')}`,
    );
    lines.push(
      `Défense ${ev.dc} : ${ev.dcParts.map((p, i) => (i === 0 ? `${p.label} ${p.value}` : `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`)).join(', ')}`,
    );
    if (art === 'flurry') lines.push('Déluge de coups : deux Frappes comme celle-ci');
    const style = templateOf(this.session.world, me).abilities;
    if (art === 'confident')
      lines.push(
        `Ratée : ${style.preciseFinisher ? '' : 'la moitié de '}${style.preciseStrike ?? 0}d6 quand même (rien sur un échec critique)`,
      );
    if (art === 'bleeding')
      lines.push(`Touchée : saigne de ${style.preciseStrike ?? 0}d6 par tour`);
    if (art === 'impaling') {
      const back = behind(this.session.state, this.session.world, me, target);
      lines.push(
        back ? `Traverse jusqu’à ${back.name}` : 'Impossible : personne juste derrière, aligné',
      );
    }
    if (art === 'slash') lines.push('Entaille du tigre : touchée, la cible recule de 5 ft');
    if (ev.weapon.bomb) {
      const attack = attackFor(this.session.world, me, weaponId);
      if (attack) lines.push(`En plus : ${bombText(templateOf(this.session.world, me), attack)}`);
      const near = splashed(this.session.state, this.session.world, me, target).slice(1);
      if (near.length > 0) lines.push(`Éclabousse aussi : ${near.map((c) => c.name).join(', ')}`);
    }
    // Lot 9, étape 3 : polyvalent (type choisi) et effet critique spécialisé, s'il y a lieu.
    const type = bestDamageType(this.session.world, target, ev.weapon);
    if (known && type !== ev.weapon.damageType)
      lines.push(`Polyvalente : dégâts ${TYPE_LABELS[type] ?? type} (meilleur contre la cible)`);
    if (ev.weapon.group && critSpecApplies(this.session.world, me, target, ev.weapon, ev.offGuard))
      lines.push(`Sur un critique : ${CRIT_SPEC_TEXT[ev.weapon.group]}`);
    return lines;
  }

  /** Survol : exploration (F5, F7) ou combat (C6, C7). */
  private updateHover(): void {
    // Un wagon en main : ni trajet, ni bulle de case.
    if (this.wagonDrag?.moved) return;
    const pointer = this.input.activePointer;
    const cam = this.cameras.main;
    const state = this.session.state;
    let cell: Cell | undefined;
    let wx = 0;
    let wy = 0;
    if (Math.hypot(pointer.x - this.pick.x, pointer.y - this.pick.y) > 8) this.pick.shift = 0;
    if (this.struck && Math.hypot(pointer.x - this.struck.x, pointer.y - this.struck.y) >= 14)
      this.struck = null;
    const card = this.card ? this.creature(this.card) : undefined;
    if (!this.card && !this.isOverUi(pointer) && !this.cameraCtl.isDragging) {
      const world = cam.getWorldPoint(pointer.x, pointer.y);
      wx = world.x;
      wy = world.y;
      cell = pickGround(this.index, wx, wy);
      if (!state.combat && this.tool) cell = this.toolCell(wx, wy, cell);
    }
    let target: Creature | undefined;
    if (cell || wx)
      target = state.combat ? this.creatureAt(wx, wy, cell) : this.exploreTarget(wx, wy, cell);
    const pointedAt = cell;
    const aimer = state.combat && cell && !this.busy ? this.activePartyMember() : undefined;
    if (aimer) cell = this.aimCell(aimer, wx, wy, cell);
    this.snapped = cell !== pointedAt;
    if (card && card.mapId === state.mapId) {
      target = card;
      cell = this.index.cellAtPos(card.pos);
      this.snapped = false;
    }
    const key = `${cell ? this.index.keyOf(cell) : -1}|${target?.id ?? ''}|${state.rev}|${this.busy}|${this.mode.kind}|${cam.zoom.toFixed(3)}|${this.tool ?? ''}|${this.card ?? ''}`;
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.pointedId = target && !target.structure ? target.id : null;
    this.mapView?.seeThrough(cell?.walkable && !card ? cell : null, wx, wy);
    for (const [id, v] of this.views) v.setHovered(id === target?.id);
    this.game.events.emit('hud-tooltip', null);
    this.markPicks();
    if (!this.tool || state.combat || !(this.tool in WORKS)) this.updateGhost(undefined, true);
    const me = this.activePartyMember();
    if (me && !this.busy) this.showWay(me, target);
    const aimed = !!card || (!!me && !this.busy && !!state.combat && this.aimsAt(me, target));
    this.aimCursor(!!me && !this.busy && !!state.combat && this.wouldHurtFriend(me, target));
    this.preview.showTarget(
      aimed && target ? this.index.cellAtPos(target.pos) : undefined,
      target?.side === 'enemy',
      !!card,
    );

    if (!state.combat && this.tool === 'guard') {
      this.preview.clear();
      const who = this.posted ? this.creature(this.posted) : undefined;
      const why =
        who && cell && !target?.npcAlly
          ? postProblem(state, this.session.world, who.id, cell)
          : null;
      this.preview.showHover(cell, !why);
      this.game.events.emit('hud-tooltip', [
        target?.npcAlly && !target.dead
          ? `${target.name} : cliquez pour choisir son poste`
          : who
            ? `Poste de ${who.name}`
            : 'Cliquez d’abord sur un garde',
        ...(who && !target?.npcAlly ? [why ?? 'Clic : le poster ici'] : []),
        'Échap : terminer',
      ]);
      return;
    }
    if (!state.combat && this.tool && this.tool !== 'guard') {
      this.preview.clear();
      const lines: string[] = [];
      let ok: boolean;
      if (this.tool === 'remove') {
        ok = !!cell && this.ownWorkAt(cell);
        lines.push(
          ok
            ? 'Clic : reprendre cet ouvrage (ses pièces reviennent)'
            : 'On ne reprend que ce qu’on a construit.',
        );
      } else if (this.tool === 'plate') {
        const target = cell ? plateTarget(state, cell) : { problem: 'Hors du sol.' };
        ok = !!target.work;
        lines.push(
          target.work
            ? `${target.work.name} : +${PLATE.hp} PV, Solidité +${PLATE.hardness}. Clic : ferrer (${PLATE.cost} pièces)`
            : (target.problem ?? ''),
        );
      } else if (this.tool === 'mend') {
        const c = cell && damagedAt(state, this.session.world, cell);
        const why = c ? mendProblem(state, this.session.world, c) : 'Rien à réparer ici.';
        ok = !why;
        if (c) {
          const n = mendCost(state, this.session.world, c);
          lines.push(
            `${c.name} : ${c.dead ? 'à refaire' : `${c.hp} PV`} · ${n} pièce${n > 1 ? 's' : ''} pour tout réparer`,
          );
        }
        lines.push(why ?? 'Clic : réparer');
      } else {
        const def = WORKS[this.tool];
        const why = cell
          ? workProblem(state, this.session.world, this.tool, {
              x: cell.x,
              y: cell.y,
              layer: cell.layer,
            })
          : 'Hors du sol.';
        ok = !why;
        lines.push(
          `${def.name} (${priceTag(workCost(state, def.kind))}) : ${def.text}`,
          why ?? 'Clic : construire ici',
        );
      }
      this.preview.showHover(cell, ok);
      this.updateGhost(cell, ok);
      this.game.events.emit('hud-tooltip', [...lines, 'Échap : terminer']);
      return;
    }

    if (state.combat) {
      this.updateCombatHover(cell, target);
      return;
    }
    const npc = target ? undefined : this.npcAt(wx, wy, cell);
    const box = target?.side === 'enemy' || npc ? undefined : this.containerAt(wx, wy, cell);
    if ((npc || box) && !this.busy) {
      this.preview.showHover(cell, true);
      this.preview.clear();
      if (npc) {
        const def = npcDef(npc.id);
        const mark = questMarker(state.quests, npc.id);
        this.game.events.emit(
          'hud-tooltip',
          [
            `${def.name} — ${def.summary}`,
            mark === '!' ? 'A besoin d’aide (« ! »)' : mark === '?' ? 'Quête à rendre (« ? »)' : '',
            'Clic : s’approcher et parler',
          ].filter(Boolean),
        );
      } else if (box) {
        const n = box.items.reduce((k, i) => k + i.qty, 0);
        const what = [
          n > 0 ? `${n} objet${n > 1 ? 's' : ''}` : '',
          box.money > 0 ? formatMoney(box.money) : '',
        ].filter(Boolean);
        this.game.events.emit(
          'hud-tooltip',
          [
            box.name,
            what.length ? what.join(', ') : 'Vide',
            box.items[0]
              ? `Dont : ${box.items
                  .slice(0, 3)
                  .map((i) => itemById(i.itemId).name)
                  .join(', ')}`
              : '',
            'Clic : s’approcher et fouiller',
          ].filter(Boolean),
        );
      }
      return;
    }
    if (target?.side === 'enemy' && !this.busy) {
      this.preview.showHover(cell, false);
      this.preview.clear();
      const t = templateOf(this.session.world, target);
      this.game.events.emit('hud-tooltip', [
        `${target.name} — créature de niveau ${t.level < 0 ? `−${-t.level}` : t.level}`,
        'Clic : engager le combat',
      ]);
      return;
    }
    // Un pion, un ouvrage : la case allumée est la sienne, et le clic ne fait pas marcher.
    if (target && !this.busy) {
      this.preview.showHover(this.index.cellAtPos(target.pos), true);
      this.preview.clear();
      if (target.structure === 'door' && !target.dead)
        this.game.events.emit('hud-tooltip', [
          target.name,
          `Clic : ${target.doorOpen ? 'fermer' : 'ouvrir'}${state.survival?.phase === 'prep' ? ' ; les trajets ennemis sont recalculés' : ' (un héros sélectionné à côté)'}`,
        ]);
      else if (target.structure || target.npcAlly)
        this.game.events.emit('hud-tooltip', [this.defenderLine(target)]);
      return;
    }
    const leader = state.creatures.find((c) => c.id === state.selectedIds[0]);
    if (!cell || this.busy || !leader) {
      this.preview.showHover(cell, true);
      this.preview.clear();
      return;
    }
    const living = state.creatures.filter((c) => c.mapId === state.mapId && !c.dead);
    const isOccupied = (c: Cell): boolean =>
      living.some((ch) => ch.id !== leader.id && samePos(ch.pos, c));
    if (isOccupied(cell)) {
      this.preview.showHover(cell, false);
      this.preview.showInaccessible(cell, cam.zoom, 'Case occupée');
      return;
    }
    if (state.road?.step === 'salvo') {
      const ok = onConvoy(cell) && cell.walkable;
      this.preview.showHover(cell, ok);
      if (ok) this.preview.clear();
      else this.preview.showInaccessible(cell, cam.zoom);
      return;
    }
    const result = findPath(this.index, leader.pos, cell, {
      isOccupied,
      isBlocked: (c) =>
        living.some(
          (ch) => (ch.side === 'enemy' || (!!ch.structure && !ch.doorOpen)) && samePos(ch.pos, c),
        ),
      speedFeet: leader.speedFeet,
    });
    if (!result) {
      this.preview.showHover(cell, false);
      this.preview.showInaccessible(cell, cam.zoom);
    } else {
      this.preview.showHover(cell, true);
      if (result.path.length < 2) this.preview.clear();
      else
        this.preview.showPath(this.index, result.path, result.costFeet, result.strides, cam.zoom);
    }
  }

  private updateCombatHover(cell: Cell | undefined, target: Creature | undefined): void {
    const cam = this.cameras.main;
    const me = this.activePartyMember();
    if (!me || this.busy || (this.card && !this.aimsAt(me, target))) {
      this.preview.showHover(cell, true);
      this.preview.clear();
      return;
    }
    const mode = this.mode;
    if (mode.kind === 'breath') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const b = templateOf(this.session.world, me).abilities.breath;
      if (!b || !cell) {
        this.area.clear();
        this.game.events.emit('hud-tooltip', ['Souffle : visez une direction']);
        return;
      }
      const cols = coneColumns(me.pos, cell, b.range);
      this.area.show(this.index, columnsToCells(this.index, cols), AREA_COLOR, 0.5);
      this.game.events.emit('hud-tooltip', [
        `${b.name} (2 actions) : cône de ${b.range} ft`,
        `${b.damage.count}d${b.damage.sides} ${DAMAGE_TYPE_LABELS[b.damage.type] ?? b.damage.type}, Réflexes basique DD ${b.dc}${b.persistentOnFail ? ' ; échec : feu persistant' : ''}${b.pushOnFail ? ` ; échec : repoussé de ${b.pushOnFail} ft` : ''}`,
        'Touche aussi les alliés ; recharge 1d4 rounds.',
      ]);
      return;
    }
    if (mode.kind === 'spell') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const tip = this.spellTooltip(me, mode, target && !target.dead ? target : undefined, cell);
      if (tip.cells.length > 0)
        this.area.show(this.index, tip.cells, tip.ok ? AREA_COLOR : AREA_BAD_COLOR, 0.5);
      else this.area.clear();
      if (this.dotted && !target)
        tip.lines.push(
          'Points dorés : de là, vous verriez un ennemi que vous ne pouvez pas viser d’ici.',
        );
      this.game.events.emit('hud-tooltip', tip.lines);
      return;
    }
    if (mode.kind === 'flame') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const s = this.session.state;
      const b = this.creature(mode.engineId);
      const ev = b && cell ? evaluateFlamer(s, this.session.world, b, cell) : null;
      if (!ev?.possible) this.area.clear();
      else this.area.show(this.index, columnsToCells(this.index, ev.cells), AREA_COLOR, 0.5);
      const hit = [
        ...(ev?.hit ?? [])
          .filter((c) => this.shownCreature(c))
          .map((c) => `${c.name}${c.side === 'party' ? ' (allié !)' : ''}`),
        ...(ev?.chars ?? []).map((v) => v.name),
      ];
      this.game.events.emit('hud-tooltip', [
        `Lance-flammes : cône de ${FLAMER_FEET} ft`,
        ev?.reason
          ? `Impossible : ${ev.reason}`
          : hit.length > 0
            ? `Touchés : ${hit.join(', ')}`
            : 'Personne dans le cône',
        `${flamerDice(s)}d6 de feu, Réflexes de base DD ${flamerDc(s)}. Un tir par round.`,
      ]);
      return;
    }
    if (mode.kind === 'shell') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const s = this.session.state;
      const b = this.creature(mode.engineId);
      const ev = b && cell ? evaluateCatapult(s, this.session.world, b, cell) : null;
      if (!ev) this.area.clear();
      else
        this.area.show(
          this.index,
          columnsToCells(this.index, ev.cells),
          ev.possible ? AREA_COLOR : AREA_BAD_COLOR,
          0.5,
        );
      const hit = [
        ...(ev?.hit ?? [])
          .filter((c) => this.shownCreature(c))
          .map((c) => `${c.name}${c.side === 'party' ? ' (allié !)' : ''}`),
        ...(ev?.chars ?? []).map((v) => v.name),
      ];
      this.game.events.emit('hud-tooltip', [
        `Catapulte : explosion de ${shellRadius(s)} ft`,
        !ev
          ? 'Visez un char, ou un wagon'
          : ev.reason
            ? `Impossible : ${ev.reason}`
            : hit.length > 0
              ? `Touchés : ${hit.join(', ')}`
              : 'Personne dessous',
        `${shellDice(s)}d6 de feu, Réflexes de base DD ${shellDc(s)}. Une fois par combat, une munition sur ${shellsLeft(s)}.`,
      ]);
      return;
    }
    if (mode.kind === 'oil') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const b = this.creature(mode.cauldronId);
      const ev = b && cell ? evaluateOil(this.session.state, this.session.world, b, cell) : null;
      if (!ev) {
        this.area.clear();
        this.game.events.emit('hud-tooltip', ['Huile bouillante : visez une case']);
        return;
      }
      const color = ev.possible ? AREA_COLOR : AREA_BAD_COLOR;
      this.area.show(this.index, columnsToCells(this.index, ev.cells), color, 0.5);
      const seen = ev.hit.filter((c) => this.shownCreature(c));
      this.game.events.emit('hud-tooltip', [
        'Verser l’huile bouillante',
        !ev.possible
          ? `Impossible : ${ev.reason}`
          : seen.length > 0
            ? `Touchés : ${seen.map((c) => `${c.name}${c.side === 'party' ? ' (allié !)' : ''}`).join(', ')}`
            : 'Personne de visible sur ces quatre cases',
        `${OIL_DICE}d6 de feu, Réflexes de base DD ${OIL_DC}. Une fois par vague.`,
      ]);
      return;
    }
    if (mode.kind === 'sew') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const s = this.session.state;
      const first = mode.picks.map((id) => this.creature(id)?.name ?? '').join(', ');
      const why = target
        ? mode.picks.includes(target.id) && mode.picks.length > 1
          ? null
          : sewProblem(s, this.session.world, me, target, mode.picks)
        : null;
      this.game.events.emit('hud-tooltip', [
        !target
          ? first
            ? `Cousu à ${first} : choisissez l’autre bout`
            : 'Choisissez un ennemi'
          : first
            ? `Coudre ${target.name} à ${first}`
            : `Coudre ${target.name}…`,
        why
          ? `Impossible : ${why}`
          : `Chacun perdra ${hasTrait(s, 'ame') ? 'tout ce que perd l’autre' : hasVariant(s, 'couturiere', 'a') ? 'un tiers de ce que perd l’autre' : 'la moitié de ce que perd l’autre'}`,
        `Le fil casse au-delà de ${threadLength(s)} ft`,
      ]);
      return;
    }
    if (mode.kind === 'multishot') {
      this.preview.clear();
      this.preview.showHover(cell, true);
      const second = !!mode.bolt && mode.picks.length === 1;
      const label = mode.bolt
        ? second
          ? 'Le carreau'
          : 'La lame'
        : `Flèche ${mode.picks.length + 1} sur ${mode.count}`;
      if (!target) {
        this.game.events.emit('hud-tooltip', [`${label} : choisissez une cible`]);
        return;
      }
      const why = this.shotsProblem(me, mode, [...mode.picks, target.id]);
      const lines = this.strikeTooltip(
        me,
        target,
        second ? (mode.bolt ?? mode.weaponId) : mode.weaponId,
        mode.bolt ? 0 : shotPenalty(mode.count),
      );
      this.game.events.emit(
        'hud-tooltip',
        why ? [`${label} : ${target.name}`, `Impossible : ${why}`] : [label, ...lines],
      );
      return;
    }
    if (mode.kind === 'shade') {
      this.preview.clear();
      const why = cell
        ? shadeProblem(this.session.state, this.session.world, me, cell)
        : 'Choisissez une case libre.';
      this.preview.showHover(cell, !why);
      const near = cell
        ? this.session.state.creatures.filter(
            (c) =>
              c.side === 'enemy' &&
              !c.dead &&
              !!this.shownCreature(c) &&
              distanceFeet(c.pos, cell) <= 5,
          )
        : [];
      this.game.events.emit('hud-tooltip', [
        'Poster l’ombre ici',
        why
          ? `Impossible : ${why}`
          : near.length > 0
            ? `Pris au dépourvu : ${near.map((c) => c.name).join(', ')}`
            : 'Aucun ennemi au contact de cette case',
      ]);
      return;
    }
    if (mode.kind === 'tumble' || (mode.kind === 'maneuver' && mode.grab)) {
      const to = cell ? this.leapCell(me, cell) : undefined;
      this.preview.showHover(cell, !!to);
      this.game.events.emit('hud-tooltip', this.passageLines(me, mode, to));
      return;
    }
    if (mode.kind === 'leap') {
      this.preview.clear();
      const to = cell ? this.leapCell(me, cell) : undefined;
      this.preview.showHover(cell, !!to);
      if (to && mode.how) {
        this.game.events.emit('hud-tooltip', [
          mode.how === 'line' ? 'Glisser ici, sans jet' : 'S’élancer jusqu’ici',
        ]);
        return;
      }
      if (to && cell) {
        const index = this.index;
        const drop = (zOf(this.session.world, me) - (index.cellAtPos(to)?.z ?? 0)) * 5;
        const fall = drop - (templateOf(this.session.world, me).abilities.catFallFeet ?? 0);
        this.game.events.emit('hud-tooltip', [
          `Sauter (Bond, ${templateOf(this.session.world, me).abilities.greatLeap ?? leapFeet(me, this.session.world)} ft max)`,
          drop > 0
            ? fall > 5
              ? `Chute de ${drop} ft : ${Math.floor(fall / 2)} dégâts et à terre`
              : `Descente de ${drop} ft sans dommage`
            : 'Même hauteur',
        ]);
      } else this.game.events.emit('hud-tooltip', ['Sauter : choisissez une case en surbrillance']);
      return;
    }
    if (mode.kind === 'item') {
      this.preview.clear();
      this.preview.showHover(cell, !!target);
      this.game.events.emit('hud-tooltip', [
        target ? `${wornById(mode.itemId)?.name ?? ''} : ${target.name}` : 'Choisissez une cible',
        wornById(mode.itemId)?.summary ?? '',
      ]);
      return;
    }
    if (mode.kind === 'battleMedicine') {
      this.preview.clear();
      const ok =
        !!target &&
        target.side === 'party' &&
        (target.id === me.id || inMeleeReach(this.session.world, me, target));
      this.preview.showHover(cell, ok);
      const med = templateOf(this.session.world, me).skills?.medicine ?? 0;
      const ch = degreeChances(med, 15);
      this.game.events.emit('hud-tooltip', [
        target && target.side === 'party'
          ? `Médecine de guerre sur ${target.name}`
          : 'Médecine de guerre : choisissez un allié au contact',
        `Médecine ${med >= 0 ? '+' : ''}${med} contre DD 15 : réussite ${Math.round((ch.success + ch.critSuccess) * 100)} % (2d8 PV), échec critique ${Math.round(ch.critFailure * 100)} % (1d8 dégâts)`,
      ]);
      return;
    }
    if (target && this.isOffensiveTarget(me, target)) {
      this.preview.clear();
      this.preview.showHover(cell, true);
      if (mode.kind === 'suddenCharge') {
        const name = mode.shield ? 'Avancée défensive' : 'Charge soudaine';
        const plan = this.session.planCharge(target.id, mode.shield ? 1 : 2);
        if (!plan) {
          this.preview.showHover(cell, false);
          this.game.events.emit('hud-tooltip', [
            `${name} : ${target.name} est trop loin (${mode.shield ? 'une action' : '2 actions'} Marcher), ou déjà au contact`,
          ]);
          return;
        }
        this.preview.showPath(this.index, plan.path, plan.costFeet, plan.strides.length, cam.zoom);
        const lines = this.strikeTooltip(
          { ...me, pos: plan.path[plan.path.length - 1] ?? me.pos },
          target,
          mode.weaponId,
        );
        this.game.events.emit('hud-tooltip', [`${name} (${plan.costFeet} ft), puis :`, ...lines]);
        return;
      }
      if (this.mode.kind === 'maneuver') {
        const ev = evaluateManeuver(
          this.session.state,
          this.session.world,
          me,
          this.mode.maneuver,
          target,
        );
        const pct = (x: number): string => `${Math.round(x * 100)} %`;
        const mod = ev.parts.reduce((n, p) => n + p.value, 0);
        this.game.events.emit(
          'hud-tooltip',
          ev.possible
            ? [
                `${MANEUVER_LABELS[this.mode.maneuver]} ${target.name}${ev.weaponId ? ` (avec ${weaponById(ev.weaponId).name})` : ''}`,
                `Athlétisme ${mod >= 0 ? '+' : ''}${mod} contre DD ${ev.dc} · réussite ${pct(ev.success)} (critique ${pct(ev.crit)})`,
                ...this.flatLines(me, [target]),
                ...(this.mode.maneuver === 'shove' ? this.shoveLines(me, target) : []),
                ...this.sureLines(me, ev.dc),
                MANEUVER_HINTS[this.mode.maneuver],
              ]
            : [`${MANEUVER_LABELS[this.mode.maneuver]} : ${ev.reason ?? 'impossible'}`],
        );
        return;
      }
      if (this.mode.kind === 'feint') {
        const ev = evaluateFeint(this.session.state, this.session.world, me, target);
        const pct = (x: number): string => `${Math.round(x * 100)} %`;
        this.game.events.emit(
          'hud-tooltip',
          ev.possible
            ? [
                `Feinter ${target.name} : Duperie contre DD de Perception ${ev.dc} · réussite ${pct(ev.success)} (critique ${pct(ev.crit)})`,
                ...this.flatLines(me, [target]),
                'Réussite : pris au dépourvu contre votre prochaine attaque au corps à corps ce tour-ci ; critique : jusqu’à la fin de votre prochain tour',
                ...(templateOf(this.session.world, me).abilities.preciseStrike && !hasPanache(me)
                  ? [
                      'Panache : gardé si la feinte réussit ; ratée, jusqu’à la fin du prochain tour ; rien en échec critique',
                    ]
                  : []),
              ]
            : [`Feinter : ${ev.reason ?? 'impossible'}`],
        );
        return;
      }
      if (this.mode.kind === 'recall') {
        const ev = evaluateRecall(this.session.state, this.session.world, me, target);
        const mod = ev.parts.reduce((n, p) => n + p.value, 0);
        const ch = degreeChances(mod, ev.dc);
        this.game.events.emit(
          'hud-tooltip',
          ev.possible
            ? [
                `Se souvenir : ${target.name}`,
                `${LORE_LABELS[ev.skill]} ${mod >= 0 ? '+' : ''}${mod} contre DD ${ev.dc} · réussite ${Math.round((ch.success + ch.critSuccess) * 100)} %`,
                'Réussite : ses résistances, faiblesses et immunités entrent dans la fiche et les aperçus, pour toute la partie. Échec : ce héros ne retente pas.',
                ...(isChallenger(this.session.state)
                  ? [
                      `Le jet est secret. Échec critique (${Math.round(ch.critFailure * 100) + ' %'}) : le souvenir est faux.`,
                    ]
                  : []),
              ]
            : [`Se souvenir : ${ev.reason ?? 'impossible'}`],
        );
        return;
      }
      if (this.mode.kind === 'ballista') {
        const id = this.mode.ballistaId;
        const b = this.creature(id);
        const ev = b
          ? evaluateBallista(this.session.state, this.session.world, me, b, target)
          : null;
        this.game.events.emit(
          'hud-tooltip',
          ev?.possible
            ? [
                `Baliste sur ${target.name} : ${Math.round((ev.chances.success + ev.chances.critSuccess) * 100)} % de toucher (critique ${Math.round(ev.chances.critSuccess * 100)} %)`,
                ...this.flatLines(me, [target]),
                '3d8 + 4 perforants ; critique : double, et repoussé de 10 ft',
              ]
            : [`Baliste : ${ev?.reason ?? 'impossible'}`],
        );
      } else if (this.mode.kind === 'demoralize') {
        const t = templateOf(this.session.world, target);
        const mine = templateOf(this.session.world, me);
        const dc = 10 + t.will - target.frightened;
        const ch = degreeChances(mine.intimidation - me.frightened, dc);
        const far = distanceFeet(me.pos, target.pos) > 30;
        this.game.events.emit('hud-tooltip', [
          `Démoraliser ${target.name}`,
          far
            ? 'Impossible : cible à plus de 30 ft'
            : `DD de Volonté ${dc} · réussite ${Math.round((ch.success + ch.critSuccess) * 100)} %`,
          ...(far ? [] : this.flatLines(me, [target])),
        ]);
      } else if (this.mode.kind === 'huntPrey') {
        const why = preyProblem(this.session.state, this.session.world, me, target);
        this.preview.showHover(cell, !why);
        this.game.events.emit('hud-tooltip', [
          `Chasser une proie : ${target.name}`,
          ...(why ? [`Impossible : ${why}`] : []),
          'Ignore la pénalité du 2e facteur de portée, +1d8 au premier coup du round',
        ]);
      } else {
        const plan = this.walkAndStrike(me, target);
        if (plan) {
          this.preview.showPath(
            this.index,
            plan.path,
            plan.costFeet,
            plan.strides.length,
            cam.zoom,
          );
          this.game.events.emit('hud-tooltip', [
            `Marcher + Frapper (${plan.strides.length + 1} actions) : ${this.armed === target.id ? 'recliquez pour y aller' : 'cliquez, puis confirmez'}`,
            ...this.strikeTooltip({ ...me, pos: plan.end }, target, plan.weaponId),
          ]);
          return;
        }
        const weaponId = this.weaponFor(me, target);
        if (weaponId)
          this.game.events.emit('hud-tooltip', this.strikeTooltip(me, target, weaponId));
      }
      return;
    }
    this.armed = null;
    if (!cell) {
      this.preview.showHover(undefined, true);
      this.preview.clear();
      return;
    }
    if (this.mode.kind === 'strike' && !occupant(this.session.state, me.mapId, cell)) {
      const w = weaponById(this.mode.weaponId);
      const d = distanceFeet(me.pos, cell);
      const ok = w.kind === 'melee' ? d <= 5 : d <= 6 * (w.rangeIncrement ?? 0);
      this.preview.showHover(cell, ok);
      this.preview.clear();
      this.game.events.emit('hud-tooltip', [
        ok
          ? `Frapper dans le vide avec ${w.name} : 1 action, compte pour les attaques multiples, aucun jet`
          : `Case hors ${w.kind === 'melee' ? 'd’allonge' : 'de portée'}`,
      ]);
      return;
    }
    if (this.mode.kind === 'suddenCharge' && this.mode.shield) {
      const plan = this.session.planCombatMove(cell);
      const ok = plan?.strides.length === 1;
      this.preview.showHover(cell, ok);
      if (plan?.strides[0] && ok)
        this.preview.showPath(this.index, plan.strides[0], plan.costFeet, 1, cam.zoom);
      else this.preview.clear();
      this.game.events.emit('hud-tooltip', [
        'Avancée défensive',
        ok
          ? 'Lever le bouclier et marcher ici, sans frapper'
          : 'Trop loin : une seule action Marcher',
      ]);
      return;
    }
    if (this.mode.kind === 'climb') {
      const option = this.climbOptionAt(me, cell);
      this.preview.showHover(cell, !!option);
      this.preview.clear();
      const progress = option && me.climb && samePos(me.climb.to, option.to) ? me.climb : null;
      this.game.events.emit(
        'hud-tooltip',
        option
          ? [
              `Escalader ${CLIMB_LABELS[option.kind]} : Athlétisme DD ${option.dc}`,
              `${progress ? `${progress.progressFeet} ft gravis sur ` : ''}${option.neededFeet} ft à gravir : 5 ft par réussite (10 sur une critique) ; échec critique : chute`,
              'Pris au dépourvu pendant l’escalade ; une autre action la fait abandonner',
            ]
          : ['Escalader : cliquez sur une case en surbrillance'],
      );
      return;
    }
    if (this.mode.kind === 'seek') {
      this.preview.showHover(cell, true);
      this.preview.clear();
      this.game.events.emit('hud-tooltip', [
        'Chercher : Perception contre la Discrétion de ce qui se cache à 15 ft de cette case',
        'Réussite : une créature non détectée devient cachée, une cachée devient observée',
      ]);
      return;
    }
    if (this.mode.kind === 'sneak') {
      const path = this.session.planSneak(cell);
      this.preview.showHover(cell, !!path);
      if (path) this.preview.showPath(this.index, path, 0, 1, cam.zoom);
      else this.preview.clear();
      this.game.events.emit('hud-tooltip', [
        path
          ? 'Être furtif : Discrétion contre la Perception de chaque ennemi dont vous êtes caché'
          : 'Trop loin : moitié de votre Vitesse au plus',
        'Restez à l’abri ou dans l’ombre à l’arrivée, sinon vous serez vu.',
      ]);
      return;
    }
    if (this.mode.kind === 'step') {
      const ok = Math.max(Math.abs(cell.x - me.pos.x), Math.abs(cell.y - me.pos.y)) === 1;
      this.preview.showHover(cell, ok);
      this.preview.clear();
      this.game.events.emit('hud-tooltip', [
        ok ? 'Faire un pas (5 ft, sans réaction)' : 'Choisissez une case voisine',
      ]);
      return;
    }
    const plan = this.session.planCombatMove(cell);
    const hop = plan ? null : this.hopOver(me, cell);
    if (hop) {
      this.preview.showHover(cell, true);
      this.preview.showPath(
        this.index,
        [...(hop.path ?? [me.pos]), hop.to],
        hop.run,
        hop.actions,
        cam.zoom,
      );
      const there = vehicleAt(this.session.state, cell);
      this.game.events.emit('hud-tooltip', [
        `${hop.path ? 'Clic : courir jusqu’au bord et bondir' : 'Clic : bondir'} (${hop.actions} action${hop.actions > 1 ? 's' : ''}), sans jet`,
        ...(there?.leaving !== undefined
          ? [`${there.name} quitte bientôt la route : prévoyez le retour`]
          : []),
      ]);
      return;
    }
    if (!plan) {
      this.preview.showHover(cell, false);
      this.preview.showInaccessible(
        cell,
        cam.zoom,
        occupant(this.session.state, me.mapId, cell) ? 'Case occupée' : 'Hors de portée',
      );
      return;
    }
    const path = plan.strides.flatMap((s, i) => (i === 0 ? s : s.slice(1)));
    this.preview.showHover(cell, true);
    this.preview.showPath(this.index, path, plan.costFeet, plan.strides.length, cam.zoom);
    const left = (this.session.state.combat?.actionsLeft ?? 0) - plan.strides.length;
    const seen = left > 0 ? this.targetsFrom(me, cell) : [];
    this.fromHere.show(
      this.index,
      seen.map((x) => x.c.pos),
      FROM_HERE_COLOR,
      0.6,
    );
    const trapped = !flies(this.session.world, me)
      ? path.slice(1).find((p) => trapAt(this.session.state, me.mapId, p))
      : undefined;
    this.game.events.emit('hud-tooltip', [
      ...(trapped ? ['Attention : ce chemin passe sur un de vos pièges !'] : []),
      left <= 0
        ? 'Plus d’action une fois arrivé'
        : seen.length > 0
          ? `De là, à portée : ${seen
              .slice(0, 5)
              .map((x) => `${x.c.name} (${x.near ? 'au contact' : `${x.feet} ft`})`)
              .join(', ')}${seen.length > 5 ? `… et ${seen.length - 5} autres` : ''}`
          : 'De là, aucun ennemi visible à portée',
    ]);
  }

  /** Plus longue portée utile du personnage : armes (2 facteurs) et sorts offensifs disponibles. */
  private threatOf(me: Creature): { feet: number; melee: boolean } {
    const key = `${this.session.state.rev}|${me.id}`;
    if (this.threat?.key === key) return this.threat;
    const s = this.session.state;
    const world = this.session.world;
    let feet = 0;
    let melee = false;
    for (const a of attacksOf(world, me)) {
      const w = weaponById(a.weaponId);
      if (w.kind === 'melee') melee = true;
      else feet = Math.max(feet, 2 * (w.rangeIncrement ?? 0));
    }
    for (const id of templateOf(world, me).spellcasting ? knownSpells(world, me) : []) {
      const spell = spellById(id);
      if (spell.reaction || (!spell.attack && !spell.save && !spell.damage)) continue;
      if (!spellAvailability(world, me, id).source) continue;
      feet = Math.max(feet, spellRangeOf(s, me, spell));
    }
    this.threat = { key, feet, melee };
    return this.threat;
  }

  /** Ennemis visibles que ce personnage pourrait viser depuis cette case. */
  private targetsFrom(me: Creature, cell: Cell): { c: Creature; feet: number; near: boolean }[] {
    const s = this.session.state;
    const world = this.session.world;
    const there = { ...me, pos: { x: cell.x, y: cell.y, layer: cell.layer } };
    const t = this.threatOf(me);
    return s.creatures
      .filter((c) => c.side === 'enemy' && !c.dead && c.mapId === me.mapId && this.shownCreature(c))
      .map((c) => ({
        c,
        feet: distanceFeet(cell, c.pos),
        near: t.melee && inMeleeReach(world, there, c),
      }))
      .filter(
        (x) => x.near || (x.feet <= t.feet && coverBetween(s, world, there, x.c) !== 'blocked'),
      )
      .sort((a, b) => a.feet - b.feet);
  }

  /** 1re cible déjà choisie (Arc électrique) : elle reste marquée pendant qu'on cherche la 2e. */
  private markPicks(): void {
    const picks = 'picks' in this.mode ? (this.mode.picks ?? []) : [];
    const cells = picks.flatMap((id) => this.creature(id)?.pos ?? []);
    this.picked.show(this.index, cells, PICK_COLOR, 0.9);
    this.fromHere.clear();
  }

  /** Portée de l'action visée, dessinée au sol : première portée claire, au-delà (malus) en jaune. */
  private updateReach(me: Creature | undefined): void {
    const key =
      me && !this.busy && this.mode.kind !== 'auto'
        ? `${this.session.state.rev}|${me.id}|${JSON.stringify(this.mode)}`
        : '';
    if (key === this.reachKey) return;
    this.reachKey = key;
    this.reach.clear();
    this.reachFar.clear();
    this.game.events.emit('aim-vetoes', key && me ? this.vetoes(me) : null);
    const r = key && me ? this.aimRange(me) : null;
    this.drawDots(r && me ? this.vantage(me, r) : []);
    if (!r || !me) return;
    const s = this.session.state;
    const world = this.session.world;
    const eye = this.index.cellAtPos(r.from)?.z ?? 0;
    // Au contact, l'allonge suffit ; à distance, une case derrière un mur n'est pas à portée.
    const open = (c: Cell): boolean =>
      r.far <= 5 ||
      samePos(c, r.from) ||
      coverOnLine(s, world, this.index.def.id, r.from, eye, c, c.z, []) !== 'blocked';
    const near: Cell[] = [];
    const far: Cell[] = [];
    for (const c of this.index.def.cells) {
      if (!c.walkable) continue;
      const d = distanceFeet(r.from, c);
      if (d > r.far || !open(c)) continue;
      if (d <= r.near) near.push(c);
      else if (d <= r.far) far.push(c);
    }
    this.reach.show(this.index, near, REACH_COLOR, 0.3);
    this.reachFar.show(this.index, far, REACH_FAR_COLOR, 0.2);
  }

  /** Pourquoi l'action en cours ne peut pas viser chaque créature (absente : elle le peut). */
  private vetoes(me: Creature): Map<string, string> {
    const out = new Map<string, string>();
    for (const c of this.session.state.creatures) {
      if (c.dead || c.mapId !== me.mapId || (c.id === me.id && this.harmful())) continue;
      const why = this.vetoOf(me, c);
      if (why) out.set(c.id, why);
    }
    return out;
  }

  private vetoOf(me: Creature, c: Creature): string | null {
    const m = this.mode;
    const s = this.session.state;
    const world = this.session.world;
    const said = (ev: { possible: boolean; reason?: string | undefined }): string | null =>
      ev.possible ? null : (ev.reason ?? 'Cible impossible');
    switch (m.kind) {
      case 'spell': {
        const form = spellForm(spellById(m.spellId), m.actions);
        if (this.isAreaSpell(m) || form.targeting === 'summon') return null;
        const picks = m.picks.includes(c.id) ? m.picks : [...m.picks, c.id];
        const r = resolveSpell(
          s,
          world,
          me,
          m.spellId,
          m.actions,
          picks,
          undefined,
          true,
          m.rank,
          !!m.itemId,
        );
        return r.ok ? null : (r.reason ?? 'Cible impossible');
      }
      case 'strike':
        return said(evaluateStrike(s, world, me, c, m.weaponId, { thrown: !!m.thrown }));
      case 'ballista': {
        const b = this.creature(m.ballistaId);
        return b ? said(evaluateBallista(s, world, me, b, c)) : null;
      }
      case 'maneuver':
        return said(evaluateManeuver(s, world, me, m.maneuver, c));
      case 'feint':
        return said(evaluateFeint(s, world, me, c));
      case 'recall':
        return said(evaluateRecall(s, world, me, c));
      case 'huntPrey':
        return preyProblem(s, world, me, c) ?? null;
      case 'multishot':
        return this.shotsProblem(me, m, [...m.picks, c.id]);
      case 'sew':
        return m.picks.includes(c.id) ? null : sewProblem(s, world, me, c, m.picks);
      case 'demoralize':
        return distanceFeet(me.pos, c.pos) > 30 ? 'À plus de 30 ft' : null;
      default:
        return null;
    }
  }

  /** Assurance choisie : ce que donnera la manœuvre, sans dé. */
  private sureLines(me: Creature, dc: number): string[] {
    if (this.mode.kind !== 'maneuver' || !this.mode.assured) return [];
    const sure = assuredTotal(this.session.world, me);
    return sure === null
      ? []
      : [
          `Assurance : ${sure} contre DD ${dc}, ${DEGREE_LABELS[degreeOf(sure, dc, 10)].toLowerCase()}`,
        ];
  }

  /** Traverser, ou Repositionner une fois la cible choisie : les chances, et ce qui arrive. */
  private passageLines(me: Creature, mode: CombatMode, to: Pos | undefined): string[] {
    const s = this.session.state;
    const world = this.session.world;
    const pct = (x: number): string => `${Math.round(x * 100)} %`;
    this.preview.clear();
    if (mode.kind === 'tumble') {
      const o = to ? tumbleOptions(s, world, me).find((x) => samePos(x.to, to)) : undefined;
      const foe = o ? this.creature(o.targetId) : undefined;
      if (!o || !foe) return ['Traverser : une case en surbrillance, de l’autre côté d’un ennemi'];
      this.preview.showPath(this.index, o.path, 0, 1, this.cameras.main.zoom);
      const ch = tumbleCheck(s, world, me, foe);
      const mod = ch.parts.reduce((n, p) => n + p.value, 0);
      return [
        `Traverser ${foe.name} (${o.feet} ft)`,
        `Acrobaties ${mod >= 0 ? '+' : ''}${mod} contre DD ${ch.dc} · réussite ${pct(o.critOnly ? ch.crit : ch.success)}`,
        ...(o.critOnly ? ['Trop loin pour une simple réussite : il faut un critique'] : []),
        'Raté : vous vous arrêtez devant lui. Quitter sa portée provoque toujours.',
      ];
    }
    if (mode.kind !== 'maneuver' || !mode.grab) return [];
    const held = this.creature(mode.grab);
    if (!held) return [];
    const spot = to
      ? repositionCells(s, world, me, held).find((x) => samePos(x.to, to))
      : undefined;
    if (!spot) return [`Repositionner ${held.name} : choisissez la case où le mettre`];
    this.preview.showPath(this.index, spot.path, 0, 1, this.cameras.main.zoom);
    const ev = evaluateManeuver(s, world, me, 'reposition', held);
    return [
      `Mettre ${held.name} ici`,
      `Réussite ${pct(ev.success)} (critique ${pct(ev.crit)})${spot.far ? ' · à 10 ft : critique, sinon il s’arrête à 5 ft' : ''}`,
      ...this.sureLines(me, ev.dc),
    ];
  }

  private aimRange(me: Creature): { from: Pos; near: number; far: number } | null {
    const mode = this.mode;
    const s = this.session.state;
    const same = (from: Pos, near: number) => (near > 0 ? { from, near, far: near } : null);
    if (mode.kind === 'spell') {
      const spell = spellForm(spellById(mode.spellId), mode.actions);
      if (['cone', 'line', 'emanation'].includes(spell.targeting)) return null;
      if (mode.spellId === 'heal' && mode.actions === 3) return null;
      if (mode.spellId === 'heal' && mode.actions === 1) return same(me.pos, 5);
      return same(me.pos, spellRangeOf(s, me, spell) || (spell.touch ? 5 : 0));
    }
    if (mode.kind === 'strike' || mode.kind === 'multishot') {
      const w = weaponById(
        mode.kind === 'multishot' && mode.bolt && mode.picks.length === 1
          ? mode.bolt
          : mode.weaponId,
      );
      const hurl = mode.kind === 'strike' && !!mode.thrown;
      if (w.kind === 'melee' && !hurl) return same(me.pos, w.reach ?? 5);
      // Une dague part de l'ombre de Grisk quand elle est sortie.
      const reach = templateOf(this.session.world, me).abilities.thrownReach;
      const inc = hurl ? (reach ?? w.thrown ?? 10) : (w.rangeIncrement ?? 0);
      const shade = hurl && me.id === s.survival?.heroId ? shadeOf(s) : undefined;
      return inc > 0 ? { from: shade?.pos ?? me.pos, near: inc, far: Math.min(6, 3) * inc } : null;
    }
    if (mode.kind === 'shade') return same(me.pos, hasTrait(s, 'longue-nuit') ? 60 : SHADE_RANGE);
    if (mode.kind === 'sew') return same(me.pos, sewRange(s));
    if (mode.kind === 'demoralize' || mode.kind === 'item') return same(me.pos, 30);
    if (mode.kind === 'maneuver' || mode.kind === 'feint' || mode.kind === 'battleMedicine')
      return same(me.pos, 5);
    if (mode.kind === 'ballista') {
      const b = this.creature(mode.ballistaId);
      return b ? same(b.pos, BALLISTA_RANGE) : null;
    }
    return null;
  }

  /** Portée de déplacement du personnage actif (C6). */
  private updateRange(): void {
    const state = this.session.state;
    const me = this.activePartyMember();
    this.updateReach(me);
    const aimsArea = ['spell', 'breath', 'oil', 'flame', 'shell'].includes(this.mode.kind);
    if (!aimsArea) {
      const leapKey =
        me && !this.busy && this.picksCell()
          ? `${this.mode.kind}|${'how' in this.mode ? (this.mode.how ?? '') : ''}|${'grab' in this.mode ? (this.mode.grab ?? '') : ''}|${state.rev}|${me.id}`
          : 'none';
      if (leapKey !== this.areaKey) {
        this.areaKey = leapKey;
        if (me && leapKey !== 'none') {
          // Lot 8, étape 3 : cases atteignables en escaladant.
          const cells =
            this.mode.kind === 'climb'
              ? climbOptions(state, this.session.world, me)
                  .map((o) => this.index.cellAtPos(o.to))
                  .filter((c): c is Cell => !!c)
              : this.landings(me)
                  .map((p) => this.index.cellAtPos(p))
                  .filter((c): c is Cell => !!c);
          this.area.show(this.index, cells, LEAP_COLOR, 0.5);
        } else this.area.clear();
      }
    } else this.areaKey = 'spell';
    // Avant une poursuite : les cases où l'on peut se placer.
    if (state.road?.step === 'salvo' && !state.combat) {
      const at = this.busy || !state.selectedIds.length ? '' : `place|${state.rev}`;
      if (at === this.rangeKey) return;
      this.rangeKey = at;
      if (at) this.range.show(this.index, this.placeCells());
      else this.range.clear();
      return;
    }
    const key = me && !this.busy && this.mode.kind === 'auto' ? `${state.rev}|${me.id}` : '';
    if (key === this.rangeKey) return;
    this.rangeKey = key;
    if (!key || !me || !state.combat) {
      this.range.clear();
      return;
    }
    this.range.show(this.index, this.walkCells(me, state.combat.actionsLeft));
  }

  /** Le convoi, moins ce qui est déjà pris. */
  private placeCells(): { cell: Cell; strides: number }[] {
    const s = this.session.state;
    const end = lastSlotX(s);
    const taken = new Set(
      s.creatures.filter((c) => !c.dead && c.mapId === s.mapId).map((c) => `${c.pos.x},${c.pos.y}`),
    );
    const out: { cell: Cell; strides: number }[] = [];
    for (let y = 0; y < this.index.def.height; y++)
      for (let x = 0; x < end; x++) {
        if (!onConvoy({ x, y }) || taken.has(`${x},${y}`)) continue;
        const cell = this.index.cellsAt(x, y).find((c) => c.walkable);
        if (cell) out.push({ cell, strides: 1 });
      }
    return out;
  }

  /** Cases où ce personnage peut finir en `strides` actions Marcher au plus. */
  private walkCells(me: Creature, most: number): { cell: Cell; strides: number }[] {
    const state = this.session.state;
    const combat = state.combat;
    if (!combat) return [];
    const index = this.index;
    // Lot 8, étape 2 : seulement ce que le personnage sait être là.
    const blocked = (c: Cell): boolean => blocksMovementKnown(state, this.session.world, me, c);
    const occupied = (c: Cell): boolean => !!knownOccupant(state, this.session.world, me, c);
    const tree = shortestPathTree(index, me.pos, {
      fly: flies(this.session.world, me),
      anyTerrain: ignoresTerrain(state, me),
      isBlocked: blocked,
      startParity: combat.diagonalParity,
    });
    const cells: { cell: Cell; strides: number }[] = [];
    for (const cell of index.def.cells) {
      if (!cell.walkable || occupied(cell) || samePos(cell, me.pos)) continue;
      if (tree.costTo(cell) > me.speedFeet * most) continue;
      const path = tree.pathTo(cell);
      if (!path) continue;
      const pc = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
      const strides = splitStrides(
        pc,
        me.speedFeet,
        combat.diagonalParity,
        occupied,
        flies(this.session.world, me) || ignoresTerrain(state, me),
      );
      if (strides && strides.length <= most) cells.push({ cell, strides: strides.length });
    }
    return cells;
  }

  /**
   * Cases où marcher, avec les actions qui resteraient avant ce sort ou ce tir, pour découvrir un
   * ennemi qu'on ne peut pas viser d'ici.
   */
  private vantage(me: Creature, r: { near: number; far: number }): Cell[] {
    const m = this.mode;
    const s = this.session.state;
    const world = this.session.world;
    if ((m.kind !== 'spell' && m.kind !== 'strike') || r.far <= 5) return [];
    const spare = (s.combat?.actionsLeft ?? 0) - (m.kind === 'spell' ? m.actions : 1);
    if (spare < 1 || (m.kind === 'spell' && !this.harmful())) return [];
    const sees = (from: Cell, foe: Creature): boolean =>
      distanceFeet(from, foe.pos) <= r.far &&
      coverOnLine(
        s,
        world,
        this.index.def.id,
        from,
        from.z,
        foe.pos,
        this.index.cellAtPos(foe.pos)?.z ?? 0,
        [me.id, foe.id],
      ) !== 'blocked';
    const here = this.index.cellAtPos(me.pos);
    if (!here) return [];
    const lost = s.creatures.filter(
      (c) =>
        c.side === 'enemy' &&
        !c.dead &&
        c.hp > 0 &&
        !c.structure &&
        c.mapId === me.mapId &&
        this.shownCreature(c) &&
        !sees(here, c),
    );
    if (lost.length === 0) return [];
    return this.walkCells(me, spare)
      .map((x) => x.cell)
      .filter((cell) => lost.some((c) => sees(cell, c)));
  }

  /** Ennemi survolé mais hors de vue : les cases d'où il se découvre, en points dorés. */
  private showWay(me: Creature, target: Creature | undefined): void {
    const s = this.session.state;
    const world = this.session.world;
    const lost =
      !!this.road &&
      !!target &&
      target.side === 'enemy' &&
      this.threatOf(me).feet > 5 &&
      coverBetween(s, world, me, target) === 'blocked';
    const key = lost ? `${s.rev}|${me.id}|${target.id}` : '';
    if (key === this.wayKey) return;
    this.wayKey = key;
    if (!lost) {
      // Les points de la visée en cours reviennent d'eux-mêmes.
      this.reachKey = '-';
      return this.drawDots([]);
    }
    const spare = Math.min(1, (s.combat?.actionsLeft ?? 0) - 1);
    const far = this.threatOf(me).feet;
    this.drawDots(
      spare < 1
        ? []
        : this.walkCells(me, spare)
            .map((x) => x.cell)
            .filter(
              (c) =>
                distanceFeet(c, target.pos) <= far &&
                coverBetween(
                  s,
                  world,
                  { ...me, pos: { x: c.x, y: c.y, layer: c.layer } },
                  target,
                ) !== 'blocked',
            ),
    );
  }
  private wayKey = '';

  /** Un point doré au milieu de chaque case. */
  private drawDots(cells: readonly Cell[]): void {
    this.dots ??= this.add.graphics();
    this.dots.clear().setDepth(1_900_000);
    for (const c of cells) {
      const at = gridToScreen(c.x, c.y, c.z);
      this.dots.fillStyle(0x140d06, 0.75).fillCircle(at.x, at.y, 5.5);
      this.dots.fillStyle(0xffd95e, 1).fillCircle(at.x, at.y, 3.6);
    }
    this.dotted = cells.length > 0;
  }
  private dots: Phaser.GameObjects.Graphics | null = null;
  private dotted = false;

  // -------------------------------------------------------------------------
  // Transition (F10)

  private startTransition(): void {
    this.transitioning = true;
    this.pendingTransition = false;
    this.preview.showHover(undefined, true);
    this.preview.clear();
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.buildMap();
      this.centerOnSelection(false);
      cam.fadeIn(FADE_MS, 0, 0, 0);
      this.transitioning = false;
    });
    cam.fadeOut(FADE_MS, 0, 0, 0);
  }

  /** Tour d'un ennemi : l'IA décide une action à la fois, après un court délai. */
  private driveAi(): void {
    // En ligne, c'est le serveur qui joue les ennemis.
    if (!this.session.drivesAi) return;
    const state = this.session.state;
    const combat = state.combat;
    // Réaction en direct : la partie attend la réponse du joueur.
    if (!combat || combat.outcome || this.busy || this.aiScheduled || state.pendingReaction) return;
    if (isPaused()) return;
    const active = this.creature(combat.activeId);
    // Lot 7 : l'ordinateur mène aussi les gardes du fortin.
    if (!active || (active.side !== 'enemy' && !active.npcAlly)) return;
    // Rogue Riders : le pilote attend qu'on choisisse ce qu'il tente.
    if (awaitsOrder(state)) {
      const now = combat.round;
      if (this.orderSeen !== now) this.frameRoad(ORDERS_PX);
      this.orderSeen = now;
      return;
    }
    if (this.skipFrom) {
      // Tours passés : plusieurs actions par image, sans rien montrer.
      const start = performance.now();
      while (
        this.skipFrom &&
        this.othersPlay() &&
        !this.busy &&
        !this.session.state.pendingReaction &&
        performance.now() - start < SKIP_BUDGET_MS
      )
        this.playAi();
      return;
    }
    this.aiScheduled = true;
    const seen = this.shownCreature(active);
    this.time.delayedCall(seen ? AI_DELAY_MS : UNSEEN_DELAY_MS, () => {
      this.aiScheduled = false;
      const s = this.session.state;
      if (s.combat?.activeId !== active.id || !this.othersPlay()) return;
      if (this.busy || s.pendingReaction || isPaused()) return;
      this.playAi();
    });
  }

  /** Mort d'un héros ou d'un boss : la caméra y va, le temps ralentit, la bannière le dit. */
  private solemn(c: Creature, boss: boolean): void {
    const v = this.views.get(c.id);
    if (v) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
    this.game.events.emit(
      'banner',
      boss
        ? `Boss vaincu : ${c.name.split(',')[0]}`
        : this.session.state.road && c.companion
          ? `${c.name} est à terre`
          : c.npcAlly
            ? `Perdu : ${c.name}`
            : `${c.name} est tombé`,
    );
    sound.play(boss ? 'critique' : 'heros-tombe', { duck: !boss });
    this.cameras.main.shake(260, 0.006);
    this.setPace(SLOW);
    window.setTimeout(() => {
      if (this.pace === SLOW) this.setPace(1);
    }, SLOW_MS);
  }

  private setPace(pace: number): void {
    this.pace = pace;
    this.time.timeScale = pace;
    this.tweens.timeScale = pace;
    setFloatPace(pace);
  }

  /** Une action de la créature que l'ordinateur mène. */
  private playAi(): void {
    const s = this.session.state;
    const id = s.combat?.activeId;
    if (!id) return;
    const r = this.session.dispatch([planNextAction(s, this.session.world)]);
    // Une action refusée ne doit pas bloquer la partie : le combattant finit son tour.
    if (r.rejected.length > 0 && this.session.state.combat?.activeId === id)
      this.session.dispatch([{ type: 'endTurn', creatureId: id }]);
  }

  /** Vue en relief : les pions dessinés devant le héros actif ou la cible s'effacent à demi. */
  private veilFront(): void {
    const relief = mapViewMode() === 'relief';
    const seen = relief && this.session.state.combat ? this.focusIds() : [];
    const behind = seen.flatMap((id) => this.views.get(id) ?? []);
    for (const v of this.views.values())
      v.setVeiled(
        !seen.includes(v.id) &&
          behind.some((f) => {
            if (v.depth <= f.depth) return false;
            if (v.tallWork) return v.covers(f.feet.x, f.feet.y - 22);
            const dy = v.feet.y - f.feet.y;
            return dy > 0 && dy < 58 && Math.abs(v.feet.x - f.feet.x) < 24;
          }),
      );
  }

  /** Le héros dont c'est le tour, et la créature que la souris (ou un portrait) désigne. */
  private focusIds(): string[] {
    const me = this.activePartyMember();
    return [...(me ? [me.id] : []), ...(this.pointedId ? [this.pointedId] : [])];
  }
  private pointedId: string | null = null;

  /** Vitesse des tours des autres, et fin de « Passer » : on revoit tout, avec un résumé. */
  private updatePace(): void {
    const others = this.othersPlay();
    const from = this.skipFrom;
    if (from && !others && !this.busy) {
      this.skipFrom = null;
      this.syncAll(true);
      const text = summary(from, this.session.state);
      if (text) this.game.events.emit('toast', text, 'info');
    }
    const pace = others ? settings().speed : 1;
    if (pace === this.pace || this.pace === SLOW || this.finale) return;
    this.setPace(pace);
  }

  // -------------------------------------------------------------------------

  override update(_time: number, delta: number): void {
    if (!this.mapView) return;
    this.cameraCtl.update(delta, this.viewLimits());
    this.keepFraming();
    this.updatePace();
    if (this.tour && this.session.state.combat) this.endTour();

    let moving = false;
    for (const v of this.views.values()) {
      if (v.update(delta * this.pace)) moving = true;
      if (this.road) v.legible(this.cameras.main.zoom);
    }
    this.anyMoving = moving;
    // Entre deux animations seulement : les pions reprennent leur place exacte.
    if (!this.busy) this.changeView();
    if (!moving && this.waitingMove) {
      this.waitingMove = false;
      this.playNext();
    }

    // Silhouettes (F3) : un pion recouvert par un bloc dessiné après lui reste visible en contour.
    const works = [...this.views.values()].filter((v) => v.tallWork);
    for (const v of this.views.values()) {
      v.setOccluded(isOccluded(this.mapView, v.feet, v.depth, v.gridPos.x, v.gridPos.y, works));
    }
    this.halo.update(delta);
    this.road?.update(delta * this.pace, this.session.state);
    this.marks?.update(delta * this.pace);
    this.mapView?.breathe(delta);
    const step = this.session.state.road?.step;
    this.life?.update(delta, !!this.road && (step === 'chase' || step === 'offer'));
    if (this.road || this.marks) this.game.events.emit('eye', this.cameras.main);
    this.drawThreads();
    this.drawEmber(this.time.now);
    this.veilFront();
    this.applyFog();

    if (!moving && !this.playing && this.pendingTransition && !this.transitioning)
      this.startTransition();
    if (this.displayedMapId === this.session.state.mapId) {
      this.updateHover();
      this.updateRange();
      this.strikeOnArrival();
      this.driveAi();
    }
    this.lastUi = { bottom: this.hudBottom(), rects: this.hudRects() };
  }
}

type Pt = { x: number; y: number };

const roadOf = (s: GameState): NonNullable<GameState['road']> => {
  if (!s.road) throw new Error('Pas de route.');
  return s.road;
};

/** Vue demandée par les réglages. */
const wantedView = (): MapViewMode =>
  settings().tactical ? (settings().upper ? 'etage' : 'sol') : 'relief';

/** Ce qui a changé pour nous pendant les tours passés, en une phrase. */
function summary(before: GameState, now: GameState): string {
  const parts: string[] = [];
  for (const c of now.creatures) {
    if (c.side !== 'party') continue;
    const was = before.creatures.find((x) => x.id === c.id);
    if (!was) continue;
    const heart = c.id === now.survival?.heartId;
    if (c.dead && !was.dead) parts.push(c.structure ? `${c.name} : détruit` : `${c.name} est mort`);
    else if (c.hp < was.hp && (heart || isHero(c)))
      parts.push(`${c.name} −${was.hp - c.hp} PV (reste ${c.hp})`);
  }
  return parts.length > 0 ? `Pendant ce temps : ${parts.join(' · ')}.` : '';
}
