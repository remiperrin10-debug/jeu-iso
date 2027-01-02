import type {
  Cell,
  EtatMessage,
  GameEvent,
  GameState,
  Intent,
  IntentResult,
  Pos,
  World,
} from '@jeu-iso/shared';
import {
  blocksMovementKnown,
  knownOccupant,
  DIRECTIONS,
  applyIntent,
  inMeleeReach,
  intentActor,
  planGroupMove,
  samePos,
  shortestPathTree,
  trapAt,
  splitStrides,
  flies,
  ignoresTerrain,
  worldFor,
} from '@jeu-iso/shared';

export interface SessionMeta {
  /** L'état a été remplacé d'un bloc (rencontre recommencée) : tout l'affichage doit être reconstruit. */
  reset?: boolean;
  /** Pseudo du joueur qui a agi (partie en ligne), null pour le serveur (ennemis). */
  by?: string | null;
}

export type NoticeKind = 'error' | 'info';

export type SessionListener = (state: GameState, events: GameEvent[], meta: SessionMeta) => void;

export interface CombatMovePlan {
  strides: Pos[][];
  costFeet: number;
}

/** Liaison avec le serveur pour une partie en ligne (voir net/online.ts). */
export interface RemoteLink {
  /** Id du compte de ce joueur. */
  readonly me: number;
  send(type: 'intents' | 'prendre' | 'rendre' | 'recommencer', payload?: unknown): void;
}

/** Ce que le serveur envoie à chaque changement (message « etat »). */
export type RemoteUpdate = EtatMessage;

/**
 * Détient l'état courant et le fait évoluer uniquement via applyIntent.
 * - Hors ligne : les intentions sont appliquées ici, l'IA ennemie est jouée par WorldScene.
 * - En ligne : les intentions sont vérifiées ici (message immédiat si elles sont refusées),
 *   puis envoyées au serveur, qui renvoie le nouvel état à tous les joueurs. La sélection
 *   reste propre à chaque joueur.
 */
export class Session {
  /** Monde commun ; `world` y ajoute les profils propres à la partie (magicien du mode survie). */
  private readonly baseWorld: World;
  private current: GameState;
  private beforeCombat: GameState | null = null;
  private readonly listeners: SessionListener[] = [];
  private readonly noticeListeners: ((message: string, kind: NoticeKind) => void)[] = [];
  /** Actions acceptées, avant même que leurs effets s'affichent (bruits de l'interface). */
  onAct: ((intent: Intent) => void) | null = null;
  private readonly link: RemoteLink | null;
  private controllers: Record<string, number> = {};
  private names: Record<string, string> = {};
  private remoteCanRestart = false;
  private members: { userId: number; pseudo: string }[] = [];
  /** Lot 5 : joueur qui mène la conversation en cours (en ligne). */
  private talker: number | null = null;
  private readonly memberListeners: (() => void)[] = [];

  constructor(world: World, initial: GameState, link: RemoteLink | null = null) {
    this.baseWorld = world;
    this.current = initial;
    this.link = link;
  }

  /** Session d'une partie en ligne, à partir du premier message du serveur. */
  static online(world: World, first: RemoteUpdate, link: RemoteLink): Session {
    const s = new Session(world, first.state, link);
    s.controllers = first.controllers;
    s.names = first.names;
    s.remoteCanRestart = first.canRestart;
    s.talker = first.talker ?? null;
    s.current = { ...first.state, selectedIds: s.controllable(first.state.selectedIds) };
    return s;
  }

  get state(): GameState {
    return this.current;
  }

  /** Lot 7, étape 3 : monde de la partie (profils propres compris). */
  get world(): World {
    return worldFor(this.baseWorld, this.current);
  }

  get online(): boolean {
    return this.link !== null;
  }

  /** Hors ligne, c'est le navigateur qui joue les ennemis ; en ligne, le serveur. */
  get drivesAi(): boolean {
    return this.link === null;
  }

  get me(): number | null {
    return this.link?.me ?? null;
  }

  /** Lot 6 : état d'avant le combat (hors ligne), gardé dans les sauvegardes solo. */
  get beforeCombatState(): GameState | null {
    return this.beforeCombat;
  }

  /** Lot 6 : partie solo reprise ou point rechargé : tout l'état est remplacé. */
  loadSaved(state: GameState, beforeCombat: GameState | null): void {
    this.current = state;
    this.beforeCombat = beforeCombat;
    this.notify([], { reset: true });
  }

  /** Réaction en direct : ce joueur répond-il pour ce héros ? */
  answersReaction(): boolean {
    const p = this.current.pendingReaction;
    return !!p && this.canControl(p.question.creatureId);
  }

  get canRestartEncounter(): boolean {
    return this.link ? this.remoteCanRestart : this.beforeCombat !== null;
  }

  /** Personnage du groupe que ce joueur peut faire agir (libre, ou pris par lui). */
  canControl(id: string): boolean {
    const c = this.current.creatures.find((x) => x.id === id);
    if (!c || c.side !== 'party') return false;
    // Lot 7 : les gardes et les ouvrages du fortin ne se contrôlent pas.
    if (c.npcAlly || c.structure) return false;
    // Lot 7 : une créature convoquée obéit au joueur de son lanceur.
    if (c.summon) return this.canControl(c.summon.casterId);
    if (!this.link) return true;
    const owner = this.controllers[id];
    return owner === undefined || owner === this.link.me;
  }

  /** Joueur qui a pris ce personnage : null s'il est libre (ou hors ligne). */
  controllerOf(id: string): { userId: number; pseudo: string; me: boolean } | null {
    const summon = this.current.creatures.find((x) => x.id === id)?.summon;
    if (summon) return this.controllerOf(summon.casterId);
    const owner = this.link ? this.controllers[id] : undefined;
    if (owner === undefined) return null;
    return { userId: owner, pseudo: this.names[String(owner)] ?? '?', me: owner === this.link?.me };
  }

  /** Raison pour laquelle ce joueur ne peut pas faire agir ce personnage. */
  refusal(id: string): string {
    const c = this.current.creatures.find((x) => x.id === id);
    const owner = this.controllerOf(id);
    if (!c) return 'Personnage inconnu.';
    if (c.side !== 'party') return 'Les ennemis sont joués par le serveur.';
    if (c.npcAlly) return `${c.name} est mené par l’ordinateur.`;
    if (c.structure) return `${c.name} est un ouvrage de défense.`;
    return owner ? `${c.name} est joué par ${owner.pseudo}.` : '';
  }

  /**
   * Lot 5 : ce joueur choisit-il les répliques ? Il faut commander le héros qui parle et, en
   * ligne, avoir lancé la conversation (ou que celui qui l'a lancée soit parti).
   */
  canChooseDialogue(): boolean {
    const d = this.current.dialogue;
    if (!d || !this.canControl(d.speakerId)) return false;
    if (!this.link) return true;
    return this.talker === null || this.talker === this.link.me || !this.isOnline(this.talker);
  }

  /** Pseudo du joueur qui mène la conversation (en ligne). */
  talkerName(): string | null {
    return this.talker === null ? null : (this.names[String(this.talker)] ?? null);
  }

  private controllable(ids: readonly string[]): string[] {
    return ids.filter((id) => this.canControl(id));
  }

  subscribe(listener: SessionListener): () => void {
    this.listeners.push(listener);
    return () => {
      const i = this.listeners.indexOf(listener);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  /** Messages à afficher : refus du serveur (erreur), ce que font les autres joueurs (info). */
  onNotice(listener: (message: string, kind: NoticeKind) => void): () => void {
    this.noticeListeners.push(listener);
    return () => {
      const i = this.noticeListeners.indexOf(listener);
      if (i >= 0) this.noticeListeners.splice(i, 1);
    };
  }

  notice(message: string, kind: NoticeKind = 'error'): void {
    for (const l of [...this.noticeListeners]) l(message, kind);
  }

  /** Joueurs connectés en ce moment (partie en ligne). */
  get onlineMembers(): readonly { userId: number; pseudo: string }[] {
    return this.members;
  }

  isOnline(userId: number): boolean {
    return this.members.some((m) => m.userId === userId);
  }

  setMembers(list: { userId: number; pseudo: string }[]): void {
    const before = new Set(this.members.map((m) => m.userId));
    const now = new Set(list.map((m) => m.userId));
    const me = this.link?.me;
    if (before.size > 0) {
      for (const m of list)
        if (!before.has(m.userId) && m.userId !== me)
          this.notice(`${m.pseudo} a rejoint la partie.`, 'info');
      for (const m of this.members)
        if (!now.has(m.userId) && m.userId !== me)
          this.notice(`${m.pseudo} a quitté la partie.`, 'info');
    }
    this.members = list;
    for (const l of [...this.memberListeners]) l();
  }

  onMembers(listener: () => void): () => void {
    this.memberListeners.push(listener);
    return () => {
      const i = this.memberListeners.indexOf(listener);
      if (i >= 0) this.memberListeners.splice(i, 1);
    };
  }

  private notify(events: GameEvent[], meta: SessionMeta = {}): void {
    for (const l of [...this.listeners]) l(this.current, events, meta);
  }

  /** Applique des intentions dans l'ordre ; celles qui sont refusées sont ignorées. */
  dispatch(intents: readonly Intent[]): { events: GameEvent[]; rejected: string[] } {
    if (this.link) return this.dispatchOnline(intents, this.link);
    const events: GameEvent[] = [];
    const rejected: string[] = [];
    for (const intent of intents) {
      const result: IntentResult = applyIntent(this.current, intent, this.baseWorld);
      if (result.ok) {
        this.onAct?.(intent);
        this.current = result.state;
        events.push(...result.events);
        // Réaction en direct : la suite attend la réponse du joueur.
        if (result.state.pendingReaction) break;
      } else {
        rejected.push(result.message);
        console.warn(`Intention refusée (${result.reason}) : ${result.message}`);
        break;
      }
    }
    if (events.length > 0 || intents.length > 0) this.notify(events);
    return { events, rejected };
  }

  /**
   * En ligne : la sélection change tout de suite (elle n'est qu'à ce joueur) ; le reste est
   * vérifié avec les mêmes règles que le serveur puis envoyé. Le nouvel état arrive par receive().
   */
  private dispatchOnline(
    intents: readonly Intent[],
    link: RemoteLink,
  ): { events: GameEvent[]; rejected: string[] } {
    const events: GameEvent[] = [];
    const rejected: string[] = [];
    const toSend: Intent[] = [];
    let scratch = this.current;
    for (const intent of intents) {
      if (intent.type === 'select') {
        const ids = this.controllable(intent.characterIds);
        this.current = { ...this.current, selectedIds: ids };
        scratch = { ...scratch, selectedIds: ids };
        events.push({ type: 'selected', characterIds: ids });
        continue;
      }
      const actor = intentActor(intent);
      if (actor !== null && !this.canControl(actor)) {
        rejected.push(this.refusal(actor));
        break;
      }
      const r = applyIntent(scratch, intent, this.baseWorld);
      if (!r.ok) {
        rejected.push(r.message);
        break;
      }
      scratch = r.state;
      this.onAct?.(intent);
      toSend.push(intent);
      // Réaction en direct : on envoie ce qui précède ; la suite attendra la réponse.
      if (scratch.pendingReaction) break;
    }
    if (rejected.length === 0 && toSend.length > 0) link.send('intents', { intents: toSend });
    if (events.length > 0) this.notify(events);
    return { events, rejected };
  }

  /** Nouvel état reçu du serveur. */
  receive(u: RemoteUpdate): void {
    this.announce(u);
    this.controllers = u.controllers;
    this.names = u.names;
    this.remoteCanRestart = u.canRestart;
    this.talker = u.talker ?? null;
    const alive = new Set(
      u.state.creatures.filter((c) => c.side === 'party' && !c.dead).map((c) => c.id),
    );
    const keep = this.controllable(this.current.selectedIds).filter((id) => alive.has(id));
    this.current = { ...u.state, selectedIds: keep };
    this.notify(u.events, { reset: u.reset, by: u.by });
  }

  /** Ce que viennent de faire les autres joueurs, en une ligne. */
  private announce(u: RemoteUpdate): void {
    const me = this.link?.me;
    const nameOf = (id: string): string => u.state.creatures.find((c) => c.id === id)?.name ?? id;
    const ids = new Set([...Object.keys(this.controllers), ...Object.keys(u.controllers)]);
    for (const id of ids) {
      const was = this.controllers[id];
      const now = u.controllers[id];
      if (was === now) continue;
      if (now !== undefined && now !== me)
        this.notice(`${u.names[String(now)] ?? '?'} prend ${nameOf(id)}.`, 'info');
      else if (now === undefined && was !== me)
        this.notice(`${nameOf(id)} est de nouveau libre.`, 'info');
      else if (now === me && was !== undefined)
        this.notice(`Tu joues maintenant ${nameOf(id)}.`, 'info');
    }
    const myPseudo = me === undefined ? null : u.names[String(me)];
    if (u.by && u.by !== myPseudo) {
      // Point rechargé : le serveur l'annonce à tous (message « info »).
      if (u.reset && u.loaded) return;
      if (u.reset) this.notice(`${u.by} recommence la rencontre.`, 'info');
      else if (u.events.some((e) => e.type === 'combatStarted'))
        this.notice(`${u.by} déclenche le combat !`, 'info');
    }
  }

  /** Prendre un personnage (en ligne). */
  claim(id: string): void {
    this.link?.send('prendre', { id });
  }

  /** Rendre un personnage : il redevient libre. */
  release(id: string): void {
    this.link?.send('rendre', { id });
  }

  select(characterIds: readonly string[]): void {
    this.dispatch([{ type: 'select', characterIds: [...characterIds] }]);
  }

  /** Exploration : déplace la sélection ; false si le meneur ne peut pas atteindre la case. */
  moveSelection(target: Pos): boolean {
    const ids = this.controllable(this.current.selectedIds);
    // Avant l'abordage : le choisi prend la place, même si un ouvrage barre le chemin.
    if (this.current.road?.step === 'salvo') {
      const c = this.current.creatures.find((x) => x.id === ids[0]);
      if (!c) return false;
      return (
        this.dispatch([
          {
            type: 'move',
            characterId: c.id,
            path: [
              { x: c.pos.x, y: c.pos.y, layer: c.pos.layer },
              { x: target.x, y: target.y, layer: target.layer },
            ],
          },
        ]).rejected.length === 0
      );
    }
    const plan = planGroupMove(this.world, this.current, ids, target);
    if (!plan) return false;
    this.dispatch(plan.intents);
    return true;
  }

  /** Lance le combat contre le groupe de cet ennemi, en gardant l'état d'avant pour pouvoir recommencer. */
  engage(targetId: string): string | null {
    const before = this.current;
    const r = this.dispatch([{ type: 'engage', targetId }]);
    if (r.rejected.length === 0 && !this.link) this.beforeCombat = before;
    return r.rejected[0] ?? null;
  }

  restartEncounter(): void {
    if (this.link) {
      this.link.send('recommencer');
      return;
    }
    if (!this.beforeCombat) return;
    // Numéro de version toujours croissant : la sauvegarde solo garde la plus récente.
    this.current = { ...this.beforeCombat, rev: this.current.rev + 1 };
    this.notify([], { reset: true });
  }

  /** Combat : actions Marcher nécessaires pour que le combattant actif aille sur une case. */
  planCombatMove(target: Cell): CombatMovePlan | null {
    const s = this.current;
    const combat = s.combat;
    const me = combat ? s.creatures.find((c) => c.id === combat.activeId) : undefined;
    const index = me ? this.world.maps[me.mapId] : undefined;
    if (!combat || !me || !index || me.prone) return null;
    if (knownOccupant(s, this.world, me, target)) return null;
    const fly = flies(this.world, me);
    const treeWith = (avoid: boolean) =>
      shortestPathTree(index, me.pos, {
        fly,
        anyTerrain: ignoresTerrain(s, me),
        isBlocked: (c: Cell) =>
          blocksMovementKnown(s, this.world, me, c) ||
          (avoid && !samePos(c, target) && !!trapAt(s, me.mapId, c)),
        startParity: combat.diagonalParity,
      });
    // On contourne nos propres pièges, sauf si la case visée en porte un ou s'il n'y a pas d'autre
    // passage.
    const wary = !fly && !!s.traps?.length;
    let tree = treeWith(wary);
    let path = tree.pathTo(target);
    if (wary && (!path || path.length < 2)) {
      tree = treeWith(false);
      path = tree.pathTo(target);
    }
    if (!path || path.length < 2) return null;
    const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
    const strides = splitStrides(
      cells,
      me.speedFeet,
      combat.diagonalParity,
      (c) => !!knownOccupant(s, this.world, me, c),
      flies(this.world, me) || ignoresTerrain(s, me),
    );
    if (!strides || strides.length > combat.actionsLeft) return null;
    return { strides, costFeet: tree.costTo(target) };
  }

  /**
   * Charge soudaine : chemin (deux actions Marcher au plus) vers la case voisine de la cible
   * la moins coûteuse, d'où la cible est à l'allonge ; null si aucune.
   */
  planCharge(
    targetId: string,
    maxStrides = 2,
  ): { path: Pos[]; strides: Pos[][]; costFeet: number } | null {
    const s = this.current;
    const combat = s.combat;
    const me = combat ? s.creatures.find((c) => c.id === combat.activeId) : undefined;
    const target = s.creatures.find((c) => c.id === targetId);
    const index = me ? this.world.maps[me.mapId] : undefined;
    if (!combat || !me || !target || !index || me.prone) return null;
    // Ni la course ni la case d'arrivée ne passent par un de nos pièges.
    const wary = !flies(this.world, me);
    const blocked = (c: Cell): boolean =>
      blocksMovementKnown(s, this.world, me, c) || (wary && !!trapAt(s, me.mapId, c));
    const tree = shortestPathTree(index, me.pos, {
      fly: flies(this.world, me),
      anyTerrain: ignoresTerrain(s, me),
      isBlocked: blocked,
      startParity: combat.diagonalParity,
    });
    let best: { path: Pos[]; strides: Pos[][]; costFeet: number } | null = null;
    for (const d of DIRECTIONS) {
      for (const cell of index.cellsAt(target.pos.x + d.dx, target.pos.y + d.dy)) {
        if (!cell.walkable || knownOccupant(s, this.world, me, cell)) continue;
        if (!inMeleeReach(this.world, { ...me, pos: cell }, target)) continue;
        const path = tree.pathTo(cell);
        if (!path || path.length < 2) continue;
        const cells = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
        const strides = splitStrides(
          cells,
          me.speedFeet,
          combat.diagonalParity,
          (c) => !!knownOccupant(s, this.world, me, c),
          flies(this.world, me) || ignoresTerrain(s, me),
        );
        if (!strides || strides.length > maxStrides) continue;
        const costFeet = tree.costTo(cell);
        if (!best || costFeet < best.costFeet) best = { path, strides, costFeet };
      }
    }
    return best;
  }

  /** Lot 8, étape 2 : Être furtif : un chemin d'au plus la moitié de la Vitesse. */
  planSneak(target: Cell): Pos[] | null {
    const s = this.current;
    const combat = s.combat;
    const me = combat ? s.creatures.find((c) => c.id === combat.activeId) : undefined;
    const index = me ? this.world.maps[me.mapId] : undefined;
    if (!combat || !me || !index || me.prone) return null;
    if (knownOccupant(s, this.world, me, target)) return null;
    const tree = shortestPathTree(index, me.pos, {
      fly: flies(this.world, me),
      anyTerrain: ignoresTerrain(s, me),
      isBlocked: (c) => blocksMovementKnown(s, this.world, me, c),
      startParity: combat.diagonalParity,
    });
    const half = Math.floor(me.speedFeet / 2 / 5) * 5;
    const path = tree.pathTo(target);
    if (!path || path.length < 2 || tree.costTo(target) > half) return null;
    return path;
  }

  combatMove(target: Cell): string | null {
    const s = this.current;
    const plan = this.planCombatMove(target);
    if (!plan || !s.combat) return 'Case hors de portée ce tour-ci.';
    const id = s.combat.activeId;
    const r = this.dispatch(plan.strides.map((path) => ({ type: 'stride', creatureId: id, path })));
    // Lot 8, étape 2 : heurté à une créature non détectée : la suite du trajet tombe, sans erreur.
    const err = r.rejected[0] ?? null;
    return err && err.startsWith('Le chemin ne part pas') ? null : err;
  }

  act(intent: Intent): string | null {
    return this.dispatch([intent]).rejected[0] ?? null;
  }
}
