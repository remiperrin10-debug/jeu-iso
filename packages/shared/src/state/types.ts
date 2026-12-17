import type { CreatureTemplate, Side } from '../data/templates.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Facing, Pos } from '../grid/types.ts';
import type { Degree } from '../rules/checks.ts';

/**
 * Créature présente dans la partie : personnage du groupe ou ennemi.
 * Seules les valeurs qui changent sont ici ; le profil fixe est dans World.templates.
 */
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
  dying: number;
  wounded: number;
  frightened: number;
  unconscious: boolean;
  dead: boolean;
  shieldRaised: boolean;
  /** PV du bouclier (0 si la créature n'en a pas). */
  shieldHp: number;
  shieldBroken: boolean;
  /** « taken » après l'action Se mettre à l'abri, jusqu'au prochain déplacement ou attaque. */
  cover: 'none' | 'taken';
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
  persistent: { amount: number; type: string }[];
  halflingLuckUsed: boolean;
  /** Activité d'exploration : Chercher (initiative en Perception) ou Éviter d'être remarqué (Discrétion). */
  exploration: 'search' | 'avoidNotice';
}

export interface ReactionSettings {
  reactiveStrike: boolean;
  shieldBlock: boolean;
  reactiveShield: boolean;
  nimbleDodge: boolean;
}

export interface SpellSlot {
  spellId: string;
  kind: 'normal' | 'curriculum' | 'font';
  used: boolean;
}

export interface SpellcastingState {
  slots: SpellSlot[];
  focusPoints: number;
  /** Drainer l'objet lié déjà utilisé aujourd'hui. */
  bondUsed: boolean;
}

/** Zone persistante posée par un sort (Graisse). */
export interface Zone {
  id: string;
  kind: 'grease';
  mapId: string;
  cells: Pos[];
  dc: number;
  casterId: string;
  endsRound: number;
}

export interface CombatState {
  group: string;
  round: number;
  /** Ordre d'initiative courant (ids). */
  order: string[];
  initiative: Record<string, number>;
  activeId: string;
  actionsLeft: number;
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
  /** Créatures qui ont déjà commencé un tour (Attaque surprise du round 1). */
  acted: string[];
  /** Compétence utilisée pour l'initiative de chacun. */
  initiativeSkill: Record<string, 'perception' | 'stealth'>;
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
  | { type: 'strike'; creatureId: string; targetId: string; weaponId: string }
  | { type: 'strikeCell'; creatureId: string; weaponId: string; cell: Pos }
  | { type: 'raiseShield'; creatureId: string }
  | { type: 'takeCover'; creatureId: string }
  | { type: 'demoralize'; creatureId: string; targetId: string }
  | { type: 'rage'; creatureId: string }
  | { type: 'huntPrey'; creatureId: string; targetId: string }
  // Lot 2b
  | {
      type: 'castSpell';
      creatureId: string;
      spellId: string;
      actions: number;
      /** Cibles (sorts à cible), dans l'ordre choisi. */
      targetIds?: string[];
      /** Case visée : coin nord de l'explosion, case de direction du cône. */
      point?: Pos;
    }
  | { type: 'sustain'; creatureId: string; spellId: string }
  | { type: 'stand'; creatureId: string }
  | { type: 'leap'; creatureId: string; to: Pos }
  | { type: 'suddenCharge'; creatureId: string; path: Pos[]; targetId: string; weaponId: string }
  | { type: 'huntedShot'; creatureId: string; weaponId: string }
  | { type: 'battleMedicine'; creatureId: string; targetId: string }
  | { type: 'wake'; creatureId: string; targetId: string }
  | { type: 'endTurn'; creatureId: string };

/**
 * Données statiques nécessaires pour valider une intention : cartes indexées et profils.
 * Construites une fois au chargement ; elles ne font pas partie du GameState.
 */
export interface World {
  maps: Readonly<Record<string, MapIndex>>;
  templates: Readonly<Record<string, CreatureTemplate>>;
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
  | { type: 'roll'; creatureId: string; targetId?: string; detail: RollDetail }
  | { type: 'damage'; creatureId: string; amount: number; critical: boolean; blocked: number }
  | { type: 'healed'; creatureId: string; amount: number }
  | { type: 'strikeMissed'; creatureId: string; cell: Pos }
  | { type: 'spellCast'; creatureId: string; spellId: string; cells: Pos[] }
  | { type: 'conditionChanged'; creatureId: string; text: string }
  | { type: 'reaction'; creatureId: string; name: string }
  | { type: 'creatureDown'; creatureId: string; dead: boolean }
  | { type: 'combatEnded'; result: 'victory' | 'defeat' };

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
