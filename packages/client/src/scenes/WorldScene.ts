import Phaser from 'phaser';
import type { Cell, Creature, GameEvent, GameState, MapIndex } from '@jeu-iso/shared';
import {
  DEGREE_LABELS,
  canAct,
  degreeChances,
  distanceFeet,
  evaluateStrike,
  findPath,
  occupant,
  pickCell,
  planNextAction,
  samePos,
  shortestPathTree,
  splitStrides,
  templateOf,
  weaponById,
} from '@jeu-iso/shared';
import { FADE_MS, UI_BAR_HEIGHT } from '../config.ts';
import { CameraController } from '../input/cameraController.ts';
import { bindShortcuts } from '../input/shortcuts.ts';
import { CharacterView } from '../render/characterView.ts';
import { DebugOverlay } from '../render/debugOverlay.ts';
import { DEGREE_COLORS, floatText } from '../render/floatingText.ts';
import { MapView } from '../render/mapView.ts';
import { isOccluded } from '../render/occlusion.ts';
import { PathPreview } from '../render/pathPreview.ts';
import { RangeOverlay } from '../render/rangeOverlay.ts';
import type { Session, SessionMeta } from '../session.ts';

/** Mode de clic en combat, choisi depuis la barre d'actions. */
export type CombatMode =
  | { kind: 'auto' }
  | { kind: 'strike'; weaponId: string }
  | { kind: 'step' }
  | { kind: 'demoralize' }
  | { kind: 'huntPrey' };

/** Délai entre deux actions de l'IA, en millisecondes. */
const AI_DELAY_MS = 500;
/** Hauteur au-dessus des pieds où s'affichent les textes flottants. */
const FLOAT_Y = 64;

/**
 * Scène du monde : affiche la carte et les pions à partir du GameState, rejoue les événements
 * (déplacements, jets, dégâts) et transforme les clics en intentions envoyées à la session.
 */
export class WorldScene extends Phaser.Scene {
  private session!: Session;
  private mapView: MapView | undefined;
  private readonly views = new Map<string, CharacterView>();
  private preview!: PathPreview;
  private debug!: DebugOverlay;
  private cameraCtl!: CameraController;
  private range!: RangeOverlay;
  private anyMoving = false;
  private pendingTransition = false;
  private transitioning = false;
  private hoverKey = '';
  private rangeKey = '';
  private readonly queue: GameEvent[] = [];
  private playing = false;
  private waitingMove = false;
  private aiScheduled = false;
  private mode: CombatMode = { kind: 'auto' };
  private displayedMapId = '';

  constructor() {
    super('World');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    this.cameraCtl = new CameraController(this);
    this.preview = new PathPreview(this);
    this.debug = new DebugOverlay(this);
    this.range = new RangeOverlay(this);
    this.buildMap();
    this.centerOnSelection(false);

    bindShortcuts(this, {
      selectIndex: (i, add) => {
        if (!this.session.state.combat) this.selectIndex(i, add);
      },
      selectAll: () => {
        if (!this.session.state.combat) this.selectAll();
      },
      centerOnSelection: () => this.centerOnSelection(true),
      toggleGrid: () => this.debug.toggle(this.index),
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointerDown(p));

    const unsubscribe = this.session.subscribe((state, events, meta) =>
      this.onStateChange(state, events, meta),
    );
    const onMode = (mode: CombatMode): void => {
      this.mode = mode;
      this.hoverKey = '';
      this.rangeKey = '';
    };
    this.game.events.on('combat-mode', onMode);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      this.game.events.off('combat-mode', onMode);
    });
  }

  /** Change le mode de clic et prévient la barre d'actions. */
  private setMode(mode: CombatMode): void {
    this.mode = mode;
    this.hoverKey = '';
    this.rangeKey = '';
    this.game.events.emit('combat-mode-sync', mode);
  }

  private get index(): MapIndex {
    if (!this.mapView) throw new Error('Carte non affichée.');
    return this.mapView.index;
  }

  private get busy(): boolean {
    return this.playing || this.anyMoving || this.transitioning || this.pendingTransition;
  }

  private creature(id: string): Creature | undefined {
    return this.session.state.creatures.find((c) => c.id === id);
  }

  private labelOf(c: Creature): string {
    if (c.side === 'party') return c.name.charAt(0).toUpperCase();
    const n = c.name.match(/(\d+)$/)?.[1] ?? '';
    return `${c.name.charAt(0).toUpperCase()}${n}`;
  }

  /** (Re)construit l'affichage de la carte courante et place les pions sans animation. */
  private buildMap(): void {
    const state = this.session.state;
    const index = this.session.world.maps[state.mapId];
    if (!index) throw new Error(`Carte inconnue : ${state.mapId}`);
    this.mapView?.destroy();
    this.mapView = new MapView(this, index);
    this.displayedMapId = state.mapId;
    for (const v of this.views.values()) v.destroy();
    this.views.clear();
    for (const c of state.creatures) {
      if (c.mapId !== state.mapId || (c.dead && c.side === 'enemy')) continue;
      this.views.set(c.id, new CharacterView(this, c, index, this.labelOf(c)));
    }
    this.syncAll(true);
    this.debug.refresh(index);
    this.preview.showHover(undefined, true);
    this.preview.clear();
    this.range.clear();
    this.hoverKey = '';
    this.rangeKey = '';
    this.game.events.emit('map-displayed', index.def.id);
  }

  /** Aligne tous les pions sur l'état (PV, états, positions des pions immobiles, anneaux). */
  private syncAll(snap = false): void {
    const state = this.session.state;
    const combat = state.combat;
    for (const c of state.creatures) {
      const v = this.views.get(c.id);
      if (!v) continue;
      const t = this.session.world.templates[c.templateId];
      v.sync(c, t?.hpMax ?? 1, !!combat && combat.order.includes(c.id));
      if ((snap || !v.moving) && !samePos(v.gridPos, c.pos)) v.snapTo(c.pos, c.facing);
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

  // -------------------------------------------------------------------------
  // Lecture des événements

  private onStateChange(_state: GameState, events: GameEvent[], meta: SessionMeta): void {
    this.hoverKey = '';
    this.rangeKey = '';
    if (meta.reset) {
      this.queue.length = 0;
      this.playing = false;
      this.waitingMove = false;
      this.pendingTransition = false;
      this.setMode({ kind: 'auto' });
      this.buildMap();
      this.centerOnSelection(false);
      this.game.events.emit('combat-busy', false);
      return;
    }
    this.queue.push(...events);
    if (!this.playing) this.playNext();
  }

  private float(c: Creature | undefined, text: string, color: string, size = 15): void {
    const v = c ? this.views.get(c.id) : undefined;
    if (!v) return;
    floatText(this, v.feet.x, v.feet.y - FLOAT_Y, text, color, { size });
  }

  private playNext(): void {
    const e = this.queue.shift();
    if (!e) {
      this.playing = false;
      this.syncAll();
      this.game.events.emit('combat-busy', false);
      return;
    }
    this.playing = true;
    this.game.events.emit('combat-busy', true);
    const next = (ms: number): void => {
      if (ms <= 0) this.playNext();
      else this.time.delayedCall(ms, () => this.playNext());
    };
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
      case 'roll': {
        const c = this.creature(e.creatureId);
        const d = e.detail;
        if (d.label === 'Initiative') {
          this.float(c, `Initiative ${d.total}`, '#9fd8ff', 13);
          return next(90);
        }
        const sign = d.modifier >= 0 ? '+' : '−';
        this.float(
          c,
          `${d.natural} ${sign} ${Math.abs(d.modifier)} = ${d.total} · ${DEGREE_LABELS[d.degree]}`,
          DEGREE_COLORS[d.degree] ?? '#ffffff',
          13,
        );
        return next(550);
      }
      case 'damage': {
        const c = this.creature(e.creatureId);
        const v = c ? this.views.get(c.id) : undefined;
        if (c && v) v.sync(c, this.session.world.templates[c.templateId]?.hpMax ?? 1, true);
        this.float(
          c,
          `−${e.amount}${e.critical ? ' !' : ''}${e.blocked ? ` (bloqué ${e.blocked})` : ''}`,
          '#ff5a4f',
          e.critical ? 20 : 17,
        );
        return next(350);
      }
      case 'reaction':
        this.float(this.creature(e.creatureId), e.name, '#ffe066', 14);
        return next(600);
      case 'creatureDown': {
        this.syncAll();
        this.float(this.creature(e.creatureId), e.dead ? 'Mort' : 'Hors de combat', '#ff8a80', 14);
        return next(400);
      }
      case 'conditionChanged':
        this.syncAll();
        this.float(this.creature(e.creatureId), e.text, '#d7b6ff', 12);
        return next(300);
      case 'combatStarted':
        this.setMode({ kind: 'auto' });
        this.syncAll();
        this.game.events.emit('banner', 'Combat !');
        return next(900);
      case 'turnStarted': {
        this.syncAll();
        const v = this.views.get(e.creatureId);
        if (v) this.cameraCtl.centerOn(v.feet.x, v.feet.y - 20, true);
        this.setMode({ kind: 'auto' });
        return next(300);
      }
      case 'combatEnded':
        this.syncAll();
        this.game.events.emit('combat-ended', e.result);
        return next(700);
      case 'mapChanged':
        this.pendingTransition = true;
        return next(0);
      case 'selected':
        this.syncAll();
        return next(0);
    }
  }

  // -------------------------------------------------------------------------
  // Sélection (F6)

  private selectIndex(i: number, add: boolean): void {
    const party = this.session.state.creatures.filter((c) => c.side === 'party');
    const c = party[i];
    if (c) this.selectCharacter(c.id, add);
  }

  private selectCharacter(id: string, add: boolean): void {
    const current = this.session.state.selectedIds;
    if (!add) this.session.select([id]);
    else if (current.includes(id)) this.session.select(current.filter((s) => s !== id));
    else this.session.select([...current, id]);
  }

  private selectAll(): void {
    const { creatures, selectedIds } = this.session.state;
    const party = creatures.filter((c) => c.side === 'party' && !c.dead).map((c) => c.id);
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
    this.cameraCtl.centerOn(x, y - 20, animate);
  }

  // -------------------------------------------------------------------------
  // Souris

  private isOverUi(pointer: Phaser.Input.Pointer): boolean {
    return pointer.y > this.scale.height - UI_BAR_HEIGHT - (this.session.state.combat ? 64 : 0);
  }

  /** Créature sous le pointeur : pion touché, ou occupant de la case visée. */
  private creatureAt(wx: number, wy: number, cell: Cell | undefined): Creature | undefined {
    const hit = [...this.views.values()]
      .filter((v) => v.hitTest(wx, wy))
      .sort((a, b) => b.depth - a.depth)[0];
    if (hit) return this.creature(hit.id);
    if (!cell) return undefined;
    return occupant(this.session.state, this.session.state.mapId, cell);
  }

  private activePartyMember(): Creature | undefined {
    const combat = this.session.state.combat;
    if (!combat || combat.outcome) return undefined;
    const c = this.creature(combat.activeId);
    return c && c.side === 'party' && canAct(c) ? c : undefined;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0 || this.isOverUi(pointer) || !this.mapView) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const cell = pickCell(this.index, world.x, world.y);
    const target = this.creatureAt(world.x, world.y, cell);
    const shift = pointer.event instanceof MouseEvent && pointer.event.shiftKey;
    const state = this.session.state;

    if (!state.combat) {
      if (this.busy) return;
      if (target?.side === 'enemy') {
        const err = this.session.engage(target.id);
        if (err) this.game.events.emit('toast', err);
        return;
      }
      if (target?.side === 'party') {
        this.selectCharacter(target.id, shift);
        return;
      }
      if (state.selectedIds.length === 0 || !cell) return;
      if (!this.session.moveSelection(cell)) this.game.events.emit('toast', 'Case inaccessible');
      return;
    }

    const me = this.activePartyMember();
    if (!me || this.busy) return;
    let err: string | null = null;
    if (target && target.side === 'enemy' && !target.dead) {
      err = this.actOnEnemy(me, target);
    } else if (cell) {
      if (this.mode.kind === 'step')
        err = this.session.act({ type: 'step', creatureId: me.id, to: cell });
      else if (this.mode.kind === 'auto' || this.mode.kind === 'strike')
        err = this.session.combatMove(cell);
      else err = 'Choisissez un ennemi.';
    }
    if (err) this.game.events.emit('toast', err);
    else this.setMode({ kind: 'auto' });
  }

  /** Arme utilisée par un clic sur un ennemi : celle choisie, sinon la première possible (corps à corps d'abord). */
  private weaponFor(me: Creature, target: Creature): string | null {
    if (this.mode.kind === 'strike') return this.mode.weaponId;
    const attacks = templateOf(this.session.world, me).attacks;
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

  private actOnEnemy(me: Creature, target: Creature): string | null {
    if (this.mode.kind === 'demoralize')
      return this.session.act({ type: 'demoralize', creatureId: me.id, targetId: target.id });
    if (this.mode.kind === 'huntPrey')
      return this.session.act({ type: 'huntPrey', creatureId: me.id, targetId: target.id });
    const weaponId = this.weaponFor(me, target);
    if (!weaponId) return 'Aucune arme.';
    return this.session.act({ type: 'strike', creatureId: me.id, targetId: target.id, weaponId });
  }

  /** Texte d'infobulle d'une Frappe (C7). */
  private strikeTooltip(me: Creature, target: Creature, weaponId: string): string[] {
    const ev = evaluateStrike(this.session.state, this.session.world, me, target, weaponId);
    const pct = (x: number): string => `${Math.round(x * 100)} %`;
    const lines = [`Frapper ${target.name} — ${ev.weapon.name}`];
    if (!ev.possible) return [...lines, `Impossible : ${ev.reason ?? ''}`];
    lines.push(
      `Toucher ${pct(ev.chances.success + ev.chances.critSuccess)} · critique ${pct(ev.chances.critSuccess)}`,
    );
    lines.push(
      `Dégâts moyens : ${ev.averageHit.toFixed(1).replace('.', ',')} (${ev.expectedDamage.toFixed(1).replace('.', ',')} en tenant compte du toucher)`,
    );
    lines.push(
      `Jet : ${ev.modifierParts.map((p) => `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`).join(', ')}`,
    );
    lines.push(
      `Défense ${ev.dc} : ${ev.dcParts.map((p, i) => (i === 0 ? `${p.label} ${p.value}` : `${p.value >= 0 ? '+' : '−'}${Math.abs(p.value)} ${p.label}`)).join(', ')}`,
    );
    return lines;
  }

  /** Survol : exploration (F5, F7) ou combat (C6, C7). */
  private updateHover(): void {
    const pointer = this.input.activePointer;
    const cam = this.cameras.main;
    const state = this.session.state;
    let cell: Cell | undefined;
    let wx = 0;
    let wy = 0;
    if (!this.isOverUi(pointer) && !this.cameraCtl.isDragging) {
      const world = cam.getWorldPoint(pointer.x, pointer.y);
      wx = world.x;
      wy = world.y;
      cell = pickCell(this.index, wx, wy);
    }
    const target = cell || wx ? this.creatureAt(wx, wy, cell) : undefined;
    const key = `${cell ? this.index.keyOf(cell) : -1}|${target?.id ?? ''}|${state.rev}|${this.busy}|${this.mode.kind}|${cam.zoom.toFixed(3)}`;
    if (key === this.hoverKey) return;
    this.hoverKey = key;
    this.game.events.emit('hud-tooltip', null);

    if (state.combat) {
      this.updateCombatHover(cell, target);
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
    const result = findPath(this.index, leader.pos, cell, {
      isOccupied,
      isBlocked: (c) => living.some((ch) => ch.side === 'enemy' && samePos(ch.pos, c)),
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
    if (!me || this.busy) {
      this.preview.showHover(cell, true);
      this.preview.clear();
      return;
    }
    if (target && target.side === 'enemy' && !target.dead) {
      this.preview.clear();
      this.preview.showHover(cell, true);
      if (this.mode.kind === 'demoralize') {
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
        ]);
      } else if (this.mode.kind === 'huntPrey') {
        this.game.events.emit('hud-tooltip', [
          `Chasser une proie : ${target.name}`,
          'Ignore la pénalité du 2e facteur de portée, +1d8 au premier coup du round',
        ]);
      } else {
        const weaponId = this.weaponFor(me, target);
        if (weaponId)
          this.game.events.emit('hud-tooltip', this.strikeTooltip(me, target, weaponId));
      }
      return;
    }
    if (!cell) {
      this.preview.showHover(undefined, true);
      this.preview.clear();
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
  }

  /** Portée de déplacement du personnage actif (C6). */
  private updateRange(): void {
    const state = this.session.state;
    const me = this.activePartyMember();
    const key =
      me && !this.busy && (this.mode.kind === 'auto' || this.mode.kind === 'strike')
        ? `${state.rev}|${me.id}`
        : '';
    if (key === this.rangeKey) return;
    this.rangeKey = key;
    const combat = state.combat;
    if (!key || !me || !combat) {
      this.range.clear();
      return;
    }
    const index = this.index;
    const blocked = (c: Cell): boolean => {
      const o = occupant(state, me.mapId, c, me.id);
      return !!o && o.side !== me.side;
    };
    const occupied = (c: Cell): boolean => !!occupant(state, me.mapId, c, me.id);
    const tree = shortestPathTree(index, me.pos, {
      isBlocked: blocked,
      startParity: combat.diagonalParity,
    });
    const cells: { cell: Cell; strides: number }[] = [];
    for (const cell of index.def.cells) {
      if (!cell.walkable || occupied(cell) || samePos(cell, me.pos)) continue;
      if (tree.costTo(cell) > me.speedFeet * combat.actionsLeft) continue;
      const path = tree.pathTo(cell);
      if (!path) continue;
      const pc = path.map((p) => index.cellAtPos(p)).filter((c): c is Cell => !!c);
      const strides = splitStrides(pc, me.speedFeet, combat.diagonalParity, occupied);
      if (strides && strides.length <= combat.actionsLeft)
        cells.push({ cell, strides: strides.length });
    }
    this.range.show(index, cells);
  }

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
    const state = this.session.state;
    const combat = state.combat;
    if (!combat || combat.outcome || this.busy || this.aiScheduled) return;
    const active = this.creature(combat.activeId);
    if (!active || active.side !== 'enemy') return;
    this.aiScheduled = true;
    this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiScheduled = false;
      const s = this.session.state;
      if (!s.combat || s.combat.outcome || s.combat.activeId !== active.id || this.busy) return;
      this.session.dispatch([planNextAction(s, this.session.world)]);
    });
  }

  // -------------------------------------------------------------------------

  override update(_time: number, delta: number): void {
    if (!this.mapView) return;
    this.cameraCtl.update(delta);

    let moving = false;
    for (const v of this.views.values()) {
      if (v.update(delta)) moving = true;
    }
    this.anyMoving = moving;
    if (!moving && this.waitingMove) {
      this.waitingMove = false;
      this.playNext();
    }

    // Silhouettes (F3) : un pion recouvert par un bloc dessiné après lui reste visible en contour.
    for (const v of this.views.values()) {
      v.setOccluded(isOccluded(this.mapView, v.feet, v.depth, v.gridPos.x, v.gridPos.y));
    }

    if (!moving && !this.playing && this.pendingTransition && !this.transitioning)
      this.startTransition();
    if (this.displayedMapId === this.session.state.mapId) {
      this.updateHover();
      this.updateRange();
      this.driveAi();
    }
  }
}
