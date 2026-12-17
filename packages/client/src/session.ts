import type { GameEvent, GameState, Intent, Pos, World } from '@jeu-iso/shared';
import { applyIntent, planGroupMove } from '@jeu-iso/shared';

export type SessionListener = (state: GameState, events: GameEvent[]) => void;

/**
 * Détient l'état courant et le fait évoluer uniquement via applyIntent.
 * Au lot 3, cette classe enverra les intentions au serveur Colyseus au lieu de les appliquer.
 */
export class Session {
  readonly world: World;
  private current: GameState;
  private readonly listeners: SessionListener[] = [];

  constructor(world: World, initial: GameState) {
    this.world = world;
    this.current = initial;
  }

  get state(): GameState {
    return this.current;
  }

  subscribe(listener: SessionListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /** Applique des intentions dans l'ordre ; celles qui sont refusées sont ignorées. */
  dispatch(intents: readonly Intent[]): { events: GameEvent[]; rejected: string[] } {
    const events: GameEvent[] = [];
    const rejected: string[] = [];
    for (const intent of intents) {
      const result = applyIntent(this.current, intent, this.world);
      if (result.ok) {
        this.current = result.state;
        events.push(...result.events);
      } else {
        rejected.push(result.message);
        console.warn(`Intention refusée (${result.reason}) : ${result.message}`);
      }
    }
    if (events.length > 0) {
      for (const l of [...this.listeners]) l(this.current, events);
    }
    return { events, rejected };
  }

  select(characterIds: readonly string[]): void {
    this.dispatch([{ type: 'select', characterIds: [...characterIds] }]);
  }

  /** Déplace la sélection vers une case : renvoie false si le meneur ne peut pas l'atteindre. */
  moveSelection(target: Pos): boolean {
    const plan = planGroupMove(this.world, this.current, this.current.selectedIds, target);
    if (!plan) return false;
    this.dispatch(plan.intents);
    return true;
  }
}
