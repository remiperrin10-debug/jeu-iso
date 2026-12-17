import type { Cell, GameEvent, GameState, Intent, IntentResult, Pos, World } from '@jeu-iso/shared';
import {
  applyIntent,
  occupant,
  planGroupMove,
  shortestPathTree,
  splitStrides,
} from '@jeu-iso/shared';

export interface SessionMeta {
  /** L'état a été remplacé d'un bloc (rencontre recommencée) : tout l'affichage doit être reconstruit. */
  reset?: boolean;
}

export type SessionListener = (state: GameState, events: GameEvent[], meta: SessionMeta) => void;

export interface CombatMovePlan {
  strides: Pos[][];
  costFeet: number;
}

/**
 * Détient l'état courant et le fait évoluer uniquement via applyIntent.
 * Au lot 3, cette classe enverra les intentions au serveur Colyseus au lieu de les appliquer.
 * Elle garde aussi l'état d'avant le dernier combat, pour « Recommencer la rencontre ».
 */
export class Session {
  readonly world: World;
  private current: GameState;
  private beforeCombat: GameState | null = null;
  private readonly listeners: SessionListener[] = [];

  constructor(world: World, initial: GameState) {
    this.world = world;
    this.current = initial;
  }

  get state(): GameState {
    return this.current;
  }

  get canRestartEncounter(): boolean {
    return this.beforeCombat !== null;
  }

  subscribe(listener: SessionListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  private notify(events: GameEvent[], meta: SessionMeta = {}): void {
    for (const l of [...this.listeners]) l(this.current, events, meta);
  }

  /** Applique des intentions dans l'ordre ; celles qui sont refusées sont ignorées. */
  dispatch(intents: readonly Intent[]): { events: GameEvent[]; rejected: string[] } {
    const events: GameEvent[] = [];
    const rejected: string[] = [];
    for (const intent of intents) {
      const result: IntentResult = applyIntent(this.current, intent, this.world);
      if (result.ok) {
        this.current = result.state;
        events.push(...result.events);
      } else {
        rejected.push(result.message);
        console.warn(`Intention refusée (${result.reason}) : ${result.message}`);
        break;
      }
    }
    if (events.length > 0 || intents.length > 0) this.notify(events);
    return { events, rejected };
  }

  select(characterIds: readonly string[]): void {
    this.dispatch([{ type: 'select', characterIds: [...characterIds] }]);
  }

  /** Exploration : déplace la sélection ; false si le meneur ne peut pas atteindre la case. */
  moveSelection(target: Pos): boolean {
    const plan = planGroupMove(this.world, this.current, this.current.selectedIds, target);
    if (!plan) return false;
    this.dispatch(plan.intents);
    return true;
  }

  /** Lance le combat contre le groupe de cet ennemi, en gardant l'état d'avant pour pouvoir recommencer. */
  engage(targetId: string): string | null {
    const before = this.current;
    const r = this.dispatch([{ type: 'engage', targetId }]);
    if (r.rejected.length === 0) this.beforeCombat = before;
    return r.rejected[0] ?? null;
  }

  restartEncounter(): void {
    if (!this.beforeCombat) return;
    this.current = this.beforeCombat;
    this.notify([], { reset: true });
  }

  /** Combat : actions Marcher nécessaires pour que le combattant actif aille sur une case. */
  planCombatMove(target: Cell): CombatMovePlan | null {
    const s = this.current;
    const combat = s.combat;
    const me = combat ? s.creatures.find((c) => c.id === combat.activeId) : undefined;
    const index = me ? this.world.maps[me.mapId] : undefined;
    if (!combat || !me || !index) return null;
    if (occupant(s, me.mapId, target)) return null;
    const blocked = (c: Cell): boolean => {
      const o = occupant(s, me.mapId, c, me.id);
      return !!o && o.side !== me.side;
    };
    const tree = shortestPathTree(index, me.pos, {
      isBlocked: blocked,
      startParity: combat.diagonalParity,
    });
    const path = tree.pathTo(target);
    if (!path || path.length < 2) return null;
    const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
    const strides = splitStrides(
      cells,
      me.speedFeet,
      combat.diagonalParity,
      (c) => !!occupant(s, me.mapId, c, me.id),
    );
    if (!strides || strides.length > combat.actionsLeft) return null;
    return { strides, costFeet: tree.costTo(target) };
  }

  combatMove(target: Cell): string | null {
    const s = this.current;
    const plan = this.planCombatMove(target);
    if (!plan || !s.combat) return 'Case hors de portée ce tour-ci.';
    const id = s.combat.activeId;
    const r = this.dispatch(plan.strides.map((path) => ({ type: 'stride', creatureId: id, path })));
    return r.rejected[0] ?? null;
  }

  act(intent: Intent): string | null {
    return this.dispatch([intent]).rejected[0] ?? null;
  }
}
