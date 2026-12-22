/**
 * Une partie, sans réseau : l'état (GameState), les personnages pris par chaque joueur et
 * l'état d'avant le combat (« Recommencer la rencontre »). Toute règle passe par applyIntent ;
 * cette classe ajoute seulement qui a le droit d'agir. Testée sans Colyseus.
 */
import type { GameEvent, GameState, Intent, World } from '@jeu-iso/shared';
import {
  applyIntent,
  createInitialState,
  createSurvivalState,
  intentActor,
  planNextAction,
  upgradeState,
  worldFor,
} from '@jeu-iso/shared';

export const START_MAP = 'exterieur';
export const START_SPAWN = 'depart';
/** Intentions acceptées par message (un déplacement de groupe en envoie une par personnage). */
export const MAX_INTENTS = 12;
/** Réactions en direct : temps laissé au joueur pour répondre. */
export const REACTION_MS = 10_000;

export interface PartieData {
  version: 1;
  state: GameState;
  beforeCombat: GameState | null;
  /** Personnages pris : id du personnage → id du compte. Un personnage absent est libre. */
  controllers: Record<string, number>;
  /** Pseudo de chaque joueur de la partie (clé : id du compte), pour l'affichage hors ligne. */
  names: Record<string, string>;
  /** Lot 5 : joueur qui mène la conversation en cours (seul à choisir les répliques). */
  talker?: number | null;
}

/** Intentions réservées au joueur qui a lancé la conversation. */
const TALKER_ONLY = new Set<Intent['type']>(['dialogueChoose', 'dialogueEnd', 'buy', 'sell']);

export interface Outcome {
  ok: boolean;
  error?: string;
  events: GameEvent[];
  /** L'état a changé (à diffuser et à sauvegarder). */
  changed: boolean;
  /** L'état a été remplacé d'un bloc (rencontre recommencée, point rechargé). */
  reset?: boolean;
  /** Lot 6 : nom du point de sauvegarde rechargé. */
  loaded?: string;
}

/** Lot 7 : nouvelle run du mode survie (le magicien niveau 3 dans son fortin). */
export function newSurvivalData(world: World, seed: number, daily?: string): PartieData {
  return {
    version: 1,
    state: createSurvivalState(world, {
      seed,
      askReactions: true,
      setup: true,
      ...(daily ? { daily } : {}),
    }),
    beforeCombat: null,
    controllers: {},
    names: {},
  };
}

export function newPartieData(world: World, seed: number): PartieData {
  return {
    version: 1,
    state: createInitialState(world, START_MAP, START_SPAWN, { seed, askReactions: true }),
    beforeCombat: null,
    controllers: {},
    names: {},
  };
}

function isIntent(x: unknown): x is Intent {
  return typeof x === 'object' && x !== null && typeof (x as { type?: unknown }).type === 'string';
}

export class PartieGame {
  readonly world: World;
  data: PartieData;

  constructor(world: World, data: PartieData) {
    this.world = world;
    // Parties sauvegardées avant le lot 5 : sacs, personnages non joueurs, quêtes…
    data.state = upgradeState(data.state, world);
    if (data.beforeCombat) data.beforeCombat = upgradeState(data.beforeCombat, world);
    // Réactions en direct : toujours demandées dans les vraies parties.
    data.state = { ...data.state, askReactions: true };
    if (data.beforeCombat) data.beforeCombat = { ...data.beforeCombat, askReactions: true };
    this.data = data;
  }

  /** Réaction en attente (question posée au joueur d'un héros), ou null. */
  get pendingReaction(): GameState['pendingReaction'] {
    return this.state.pendingReaction;
  }

  /** Personne n'a répondu à temps : la case de la fiche décide (le serveur répond). */
  answerReactionDefault(): Outcome {
    const p = this.state.pendingReaction;
    if (!p) return { ok: false, events: [], changed: false };
    const r = applyIntent(
      this.state,
      { type: 'react', creatureId: p.question.creatureId, use: p.question.defaultYes },
      this.world,
    );
    if (!r.ok) return { ok: false, error: r.message, events: [], changed: false };
    this.data.state = r.state;
    return { ok: true, events: r.events, changed: true };
  }

  /**
   * Lot 6 : revenir à un point de sauvegarde. Les héros pris et les noms restent ceux d'aujourd'hui ;
   * la conversation en cours, s'il y en avait une, est oubliée avec le reste.
   */
  loadPoint(saved: { state: GameState; beforeCombat: GameState | null }): Outcome {
    const state = { ...upgradeState(saved.state, this.world), askReactions: true };
    this.data.state = { ...state, rev: this.state.rev + 1 };
    this.data.beforeCombat = saved.beforeCombat
      ? { ...upgradeState(saved.beforeCombat, this.world), askReactions: true }
      : null;
    this.data.talker = null;
    return { ok: true, events: [], changed: true, reset: true };
  }

  /** Ce qu'enregistre un point de sauvegarde. */
  snapshot(): { state: GameState; beforeCombat: GameState | null } {
    return JSON.parse(
      JSON.stringify({ state: this.data.state, beforeCombat: this.data.beforeCombat }),
    ) as { state: GameState; beforeCombat: GameState | null };
  }

  get talker(): number | null {
    return this.state.dialogue ? (this.data.talker ?? null) : null;
  }

  get state(): GameState {
    return this.data.state;
  }

  controllerOf(characterId: string): number | null {
    return this.data.controllers[characterId] ?? null;
  }

  /** Un joueur commande un personnage du groupe libre ou pris par lui ; jamais un ennemi. */
  canControl(userId: number, creatureId: string): boolean {
    const c = this.state.creatures.find((x) => x.id === creatureId);
    if (!c || c.side !== 'party') return false;
    // Lot 7 : une créature convoquée obéit au joueur de son lanceur.
    if (c.summon) return this.canControl(userId, c.summon.casterId);
    const owner = this.controllerOf(creatureId);
    return owner === null || owner === userId;
  }

  private refusal(userId: number, creatureId: string): string {
    const c = this.state.creatures.find((x) => x.id === creatureId);
    if (!c) return 'Personnage inconnu.';
    if (c.side !== 'party') return 'Les ennemis sont joués par le serveur.';
    if (c.summon) return this.refusal(userId, c.summon.casterId);
    const owner = this.controllerOf(creatureId);
    const who = owner === null ? '' : (this.data.names[String(owner)] ?? 'un autre joueur');
    return owner === userId ? '' : `${c.name} est joué par ${who}.`;
  }

  /**
   * Applique des intentions dans l'ordre ; s'arrête à la première refusée. Les répliques et le
   * commerce sont réservés au joueur qui a lancé la conversation (sauf s'il est parti).
   */
  apply(userId: number, raw: unknown, online: ReadonlySet<number> = new Set([userId])): Outcome {
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_INTENTS || !raw.every(isIntent))
      return { ok: false, error: 'Intentions invalides.', events: [], changed: false };
    const before = this.state;
    const events: GameEvent[] = [];
    let changed = false;
    for (const intent of raw) {
      // La sélection est propre à chaque joueur : elle reste dans son navigateur.
      if (intent.type === 'select') continue;
      // Deux joueurs ont répondu à la même réaction : la seconde réponse est simplement ignorée.
      if (intent.type === 'react' && !this.state.pendingReaction) continue;
      const actor = intentActor(intent);
      if (actor !== null && !this.canControl(userId, actor))
        return { ok: false, error: this.refusal(userId, actor), events, changed };
      const talker = this.talker;
      if (
        TALKER_ONLY.has(intent.type) &&
        talker !== null &&
        talker !== userId &&
        online.has(talker)
      )
        return {
          ok: false,
          error: `C’est ${this.data.names[String(talker)] ?? 'un autre joueur'} qui mène la conversation.`,
          events,
          changed,
        };
      let r;
      try {
        r = applyIntent(this.data.state, intent, this.world);
      } catch (e) {
        console.error('[partie] intention en erreur', intent.type, e);
        return { ok: false, error: 'Intention invalide.', events, changed };
      }
      if (!r.ok) return { ok: false, error: r.message, events, changed };
      this.data.state = r.state;
      events.push(...r.events);
      changed = true;
      if (intent.type === 'talk') this.data.talker = userId;
      if (!this.state.dialogue) this.data.talker = null;
    }
    if (!before.combat && this.state.combat) this.data.beforeCombat = before;
    return { ok: true, events, changed };
  }

  /** Recommencer la rencontre : retour à l'état d'avant le dernier combat. */
  restart(): Outcome {
    const snap = this.data.beforeCombat;
    if (!snap)
      return { ok: false, error: 'Aucune rencontre à recommencer.', events: [], changed: false };
    this.data.state = { ...JSON.parse(JSON.stringify(snap)), rev: this.state.rev + 1 } as GameState;
    return { ok: true, events: [], changed: true, reset: true };
  }

  /** Prendre un personnage libre, ou celui d'un joueur absent. */
  claim(userId: number, characterId: string, online: ReadonlySet<number>): Outcome {
    const c = this.state.creatures.find(
      (x) => x.id === characterId && x.side === 'party' && !x.summon,
    );
    if (!c) return { ok: false, error: 'Personnage inconnu.', events: [], changed: false };
    const owner = this.controllerOf(characterId);
    if (owner === userId) return { ok: true, events: [], changed: false };
    if (owner !== null && online.has(owner))
      return {
        ok: false,
        error: `${c.name} est déjà pris par ${this.data.names[String(owner)] ?? 'un autre joueur'}.`,
        events: [],
        changed: false,
      };
    this.data.controllers[characterId] = userId;
    return { ok: true, events: [], changed: true };
  }

  /** Rendre un personnage : il redevient libre. */
  release(userId: number, characterId: string): Outcome {
    if (this.controllerOf(characterId) !== userId)
      return {
        ok: false,
        error: 'Ce personnage ne vous appartient pas.',
        events: [],
        changed: false,
      };
    delete this.data.controllers[characterId];
    return { ok: true, events: [], changed: true };
  }

  /** Un ennemi doit-il jouer ? */
  aiPending(): boolean {
    const combat = this.state.combat;
    if (!combat || combat.outcome || this.state.pendingReaction) return false;
    const active = this.state.creatures.find((c) => c.id === combat.activeId);
    return !!active && (active.side === 'enemy' || !!active.npcAlly);
  }

  /** Une action de l'IA ennemie. */
  aiStep(): Outcome {
    if (!this.aiPending()) return { ok: false, events: [], changed: false };
    // Lot 7, étape 3 : profils propres à la partie (magicien du mode survie).
    const intent = planNextAction(this.state, worldFor(this.world, this.state));
    const r = applyIntent(this.state, intent, this.world);
    if (!r.ok) {
      // Ne devrait pas arriver : on finit le tour pour ne jamais bloquer la partie.
      console.error('[partie] IA refusée :', r.message);
      const combat = this.state.combat;
      const end = applyIntent(
        this.state,
        { type: 'endTurn', creatureId: combat?.activeId ?? '' },
        this.world,
      );
      if (!end.ok) return { ok: false, events: [], changed: false };
      this.data.state = end.state;
      return { ok: true, events: end.events, changed: true };
    }
    this.data.state = r.state;
    return { ok: true, events: r.events, changed: true };
  }
}

/** Durée d'animation à laisser aux navigateurs avant l'action suivante de l'IA (ms). */
export function animationDelay(events: readonly GameEvent[]): number {
  let ms = 450;
  for (const e of events) {
    if (e.type === 'moved') ms += Math.max(0, e.path.length - 1) * 160;
    else if (e.type === 'roll') ms += 380;
    else if (e.type === 'damage' || e.type === 'reaction' || e.type === 'healed') ms += 250;
    else if (e.type === 'spellCast') ms += 1300;
    else if (e.type === 'turnStarted') ms += 250;
  }
  return Math.min(ms, 6000);
}
