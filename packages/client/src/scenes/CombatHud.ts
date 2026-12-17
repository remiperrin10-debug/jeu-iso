import Phaser from 'phaser';
import type { Creature, GameState } from '@jeu-iso/shared';
import { SHIELDS, canAct, nextToCoverFeature, templateOf, weaponById } from '@jeu-iso/shared';
import { UI_BAR_HEIGHT, characterColor, cssColor } from '../config.ts';
import { statusText } from '../render/characterView.ts';
import type { Session } from '../session.ts';
import type { CombatMode } from './WorldScene.ts';

const FONT = { fontFamily: 'Arial, sans-serif' };
const ACTION_BAR_H = 56;
const LOG_W = 380;
const LOG_LINES = 22;
const INITIATIVE_Y = 58;

interface ActionButton {
  label: string;
  enabled: boolean;
  why?: string;
  run: () => void;
}

/**
 * Interface de combat (C2 à C15) : barre d'initiative, actions restantes, barre d'actions,
 * journal, infobulles, bannières, fin de combat et fiche du personnage.
 */
export class CombatHud extends Phaser.Scene {
  private session!: Session;
  private initiative!: Phaser.GameObjects.Container;
  private actionBar!: Phaser.GameObjects.Container;
  private logPanel!: Phaser.GameObjects.Container;
  private logText!: Phaser.GameObjects.Text;
  private tooltip!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private endPanel!: Phaser.GameObjects.Container;
  private sheet!: Phaser.GameObjects.Container;
  private sheetText!: Phaser.GameObjects.Text;
  private sheetToggles!: Phaser.GameObjects.Text;
  private sheetId: string | null = null;
  private busy = false;
  private logOpen = true;
  /** En exploration, le journal reste fermé tant qu'on ne l'ouvre pas avec J. */
  private logOpenExplore = false;
  private buttons: ActionButton[] = [];
  private mode: CombatMode = { kind: 'auto' };

  constructor() {
    super('CombatHud');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    this.initiative = this.add.container(0, 0);
    this.actionBar = this.add.container(0, 0);

    this.logPanel = this.add.container(0, 0);
    const logBg = this.add.rectangle(0, 0, LOG_W, 10, 0x0d1014, 0.85).setOrigin(0, 0).setName('bg');
    this.logText = this.add.text(10, 8, '', {
      ...FONT,
      fontSize: '12px',
      color: '#e8e8e8',
      wordWrap: { width: LOG_W - 20 },
      lineSpacing: 3,
    });
    this.logPanel.add([logBg, this.logText]);

    this.tooltip = this.add
      .text(0, 0, '', {
        ...FONT,
        fontSize: '13px',
        color: '#ffffff',
        backgroundColor: 'rgba(10,12,16,0.92)',
        padding: { x: 10, y: 8 },
        lineSpacing: 4,
      })
      .setDepth(10)
      .setVisible(false);
    this.banner = this.add
      .text(0, 0, '', {
        ...FONT,
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#ffe9a8',
        stroke: '#000000',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(20);

    this.endPanel = this.add.container(0, 0).setVisible(false).setDepth(15);
    this.sheet = this.add.container(0, 0).setVisible(false).setDepth(12);
    const sheetBg = this.add
      .rectangle(0, 0, 360, 420, 0x11161c, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x3a424d);
    this.sheetText = this.add.text(14, 12, '', {
      ...FONT,
      fontSize: '13px',
      color: '#e8e8e8',
      lineSpacing: 4,
      wordWrap: { width: 330 },
    });
    this.sheetToggles = this.add
      .text(14, 380, '', { ...FONT, fontSize: '13px', color: '#9fd8ff' })
      .setInteractive({ useHandCursor: true });
    this.sheetToggles.on('pointerdown', (p: Phaser.Input.Pointer) => this.toggleReaction(p));
    this.sheet.add([sheetBg, this.sheetText, this.sheetToggles]);

    const kb = this.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      const digits = [K.ONE, K.TWO, K.THREE, K.FOUR, K.FIVE, K.SIX, K.SEVEN, K.EIGHT, K.NINE];
      digits.forEach((code, i) => kb.addKey(code).on('down', () => this.press(i)));
      kb.addKey(K.ENTER).on('down', () => this.endTurn());
      kb.addKey(K.ESC).on('down', () => this.setMode({ kind: 'auto' }));
      kb.addKey(K.J).on('down', () => {
        if (this.state.combat) this.logOpen = !this.logOpen;
        else this.logOpenExplore = !this.logOpenExplore;
        this.refresh();
      });
      kb.addKey(K.C).on('down', () => this.toggleSheet());
    }

    const unsubscribe = this.session.subscribe(() => this.refresh());
    const onBusy = (b: boolean): void => {
      this.busy = b;
      this.refresh();
    };
    const onTooltip = (lines: string[] | null): void => {
      this.tooltip.setVisible(!!lines && lines.length > 0).setText(lines ? lines.join('\n') : '');
    };
    const onBanner = (text: string): void => this.showBanner(text);
    const onEnded = (result: 'victory' | 'defeat'): void => this.showEnd(result);
    const onSheet = (id: string): void => this.openSheet(id);
    const onModeSync = (mode: CombatMode): void => {
      this.mode = mode;
      this.refresh();
    };
    this.game.events.on('combat-mode-sync', onModeSync);
    this.game.events.on('combat-busy', onBusy);
    this.game.events.on('hud-tooltip', onTooltip);
    this.game.events.on('banner', onBanner);
    this.game.events.on('combat-ended', onEnded);
    this.game.events.on('open-sheet', onSheet);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      this.game.events.off('combat-busy', onBusy);
      this.game.events.off('hud-tooltip', onTooltip);
      this.game.events.off('banner', onBanner);
      this.game.events.off('combat-ended', onEnded);
      this.game.events.off('open-sheet', onSheet);
      this.game.events.off('combat-mode-sync', onModeSync);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.refresh, this);
    });
    this.refresh();
  }

  private get state(): GameState {
    return this.session.state;
  }

  private creature(id: string): Creature | undefined {
    return this.state.creatures.find((c) => c.id === id);
  }

  private activeMember(): Creature | undefined {
    const combat = this.state.combat;
    if (!combat || combat.outcome) return undefined;
    const c = this.creature(combat.activeId);
    return c && c.side === 'party' && canAct(c) ? c : undefined;
  }

  private setMode(mode: CombatMode): void {
    this.mode = mode;
    this.game.events.emit('combat-mode', mode);
    this.refresh();
  }

  private toast(msg: string | null): void {
    if (msg) this.game.events.emit('toast', msg);
  }

  private act(intent: Parameters<Session['act']>[0]): void {
    this.toast(this.session.act(intent));
    this.setMode({ kind: 'auto' });
  }

  private endTurn(): void {
    const me = this.activeMember();
    if (me && !this.busy) this.act({ type: 'endTurn', creatureId: me.id });
  }

  private press(i: number): void {
    if (!this.state.combat || this.busy) return;
    const b = this.buttons[i];
    if (b?.enabled) b.run();
    else if (b?.why) this.toast(b.why);
  }

  /** Liste des actions du personnage actif, avec la raison quand une action est impossible. */
  private buildButtons(me: Creature): ActionButton[] {
    const combat = this.state.combat;
    const world = this.session.world;
    const t = templateOf(world, me);
    const left = combat?.actionsLeft ?? 0;
    const noAction = left < 1 ? 'Plus d’action ce tour-ci' : undefined;
    const list: ActionButton[] = [];
    for (const a of t.attacks) {
      const w = weaponById(a.weaponId);
      list.push({
        label: `Frapper : ${w.name}`,
        enabled: !noAction,
        ...(noAction ? { why: noAction } : {}),
        run: () => this.setMode({ kind: 'strike', weaponId: a.weaponId }),
      });
    }
    list.push({
      label: 'Marcher',
      enabled: !noAction,
      ...(noAction ? { why: noAction } : {}),
      run: () => this.setMode({ kind: 'auto' }),
    });
    list.push({
      label: 'Faire un pas',
      enabled: !noAction,
      ...(noAction ? { why: noAction } : {}),
      run: () => this.setMode({ kind: 'step' }),
    });
    if (t.shieldId) {
      const why =
        noAction ??
        (me.shieldBroken ? 'Bouclier brisé' : me.shieldRaised ? 'Bouclier déjà levé' : undefined);
      list.push({
        label: 'Lever le bouclier',
        enabled: !why,
        ...(why ? { why } : {}),
        run: () => this.act({ type: 'raiseShield', creatureId: me.id }),
      });
    }
    {
      const why =
        noAction ??
        (me.cover === 'taken'
          ? 'Déjà à l’abri'
          : !nextToCoverFeature(world, me)
            ? 'Il faut toucher un mur, une haie, un meuble ou un relief'
            : undefined);
      list.push({
        label: 'Se mettre à l’abri',
        enabled: !why,
        ...(why ? { why } : {}),
        run: () => this.act({ type: 'takeCover', creatureId: me.id }),
      });
    }
    {
      const why = noAction ?? (me.raging ? 'Pas d’action de concentration en rage' : undefined);
      list.push({
        label: 'Démoraliser',
        enabled: !why,
        ...(why ? { why } : {}),
        run: () => this.setMode({ kind: 'demoralize' }),
      });
    }
    if (t.abilities.rage) {
      const why = noAction ?? (me.raging ? 'Déjà en rage' : undefined);
      list.push({
        label: 'Rage',
        enabled: !why,
        ...(why ? { why } : {}),
        run: () => this.act({ type: 'rage', creatureId: me.id }),
      });
    }
    if (t.abilities.huntPrey) {
      list.push({
        label: 'Chasser une proie',
        enabled: !noAction,
        ...(noAction ? { why: noAction } : {}),
        run: () => this.setMode({ kind: 'huntPrey' }),
      });
    }
    return list;
  }

  private modeLabel(): string {
    switch (this.mode.kind) {
      case 'auto':
        return 'Clic sur une case : Marcher · clic sur un ennemi : Frapper';
      case 'strike':
        return `Frapper avec ${weaponById(this.mode.weaponId).name} : cliquez sur un ennemi (Échap pour annuler)`;
      case 'step':
        return 'Faire un pas : cliquez sur une case voisine (Échap pour annuler)';
      case 'demoralize':
        return 'Démoraliser : cliquez sur un ennemi à 30 ft ou moins (Échap pour annuler)';
      case 'huntPrey':
        return 'Chasser une proie : cliquez sur un ennemi (Échap pour annuler)';
    }
  }

  private refresh(): void {
    const { width, height } = this.scale;
    const combat = this.state.combat;
    this.initiative.removeAll(true);
    // Sous le texte d'aide (deux lignes en haut à gauche).
    this.initiative.setPosition(0, INITIATIVE_Y);
    this.actionBar.removeAll(true);
    this.buttons = [];

    if (combat) {
      // Barre d'initiative (C3).
      const ids = combat.order.filter(
        (id) => !(this.creature(id)?.dead && this.creature(id)?.side === 'enemy'),
      );
      const cardW = 74;
      const x0 = Math.round(width / 2 - (ids.length * (cardW + 6)) / 2);
      const round = this.add
        .text(x0 - 12, 18, `Round ${combat.round}`, {
          ...FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffe9a8',
        })
        .setOrigin(1, 0);
      this.initiative.add(round);
      ids.forEach((id, i) => {
        const c = this.creature(id);
        if (!c) return;
        const t = templateOf(this.session.world, c);
        const active = id === combat.activeId;
        const x = x0 + i * (cardW + 6);
        const color = c.side === 'enemy' ? 0x5a1f1c : 0x1f252d;
        const box = this.add
          .rectangle(x, 8, cardW, 50, color, 0.95)
          .setOrigin(0, 0)
          .setStrokeStyle(active ? 3 : 1, active ? 0x5fe3ff : 0x3a424d);
        const name = this.add
          .text(x + cardW / 2, 12, c.name, {
            ...FONT,
            fontSize: '11px',
            color: c.side === 'enemy' ? '#ffb3ab' : cssColor(characterColor(c.id)),
          })
          .setOrigin(0.5, 0);
        const hp = this.add
          .text(x + cardW / 2, 27, c.dead ? 'Mort' : `${c.hp}/${t.hpMax} PV`, {
            ...FONT,
            fontSize: '11px',
            color: '#ffffff',
          })
          .setOrigin(0.5, 0);
        const st = this.add
          .text(
            x + cardW / 2,
            41,
            c.dying > 0 ? `Mourant ${c.dying}` : (combat.initiative[id] ?? '').toString(),
            { ...FONT, fontSize: '10px', color: c.dying > 0 ? '#ff8a80' : '#9aa3ad' },
          )
          .setOrigin(0.5, 0);
        const ratio = Math.max(0, c.hp / Math.max(1, t.hpMax));
        const bar = this.add
          .rectangle(
            x + 4,
            52,
            (cardW - 8) * ratio,
            3,
            ratio > 0.5 ? 0x4fcf5a : ratio > 0.25 ? 0xe8c23a : 0xe0453a,
          )
          .setOrigin(0, 0);
        box.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openSheet(c.id));
        this.initiative.add([box, name, hp, st, bar]);
      });

      // Actions restantes (C4) et barre d'actions (C5).
      const barY = height - UI_BAR_HEIGHT - ACTION_BAR_H;
      const bg = this.add.rectangle(0, barY, width, ACTION_BAR_H, 0x0a0d11, 0.85).setOrigin(0, 0);
      this.actionBar.add(bg);
      const me = this.activeMember();
      const active = this.creature(combat.activeId);
      if (combat.outcome === 'defeat') {
        this.actionBar.add(
          this.add.text(16, barY + 18, 'Défaite', { ...FONT, fontSize: '16px', color: '#ff8a80' }),
        );
      } else if (!me) {
        this.actionBar.add(
          this.add.text(16, barY + 18, `Tour de ${active?.name ?? '…'}…`, {
            ...FONT,
            fontSize: '16px',
            color: '#ffb3ab',
          }),
        );
      } else {
        const pips = this.add.graphics();
        for (let i = 0; i < 3; i++) {
          const cx = 22 + i * 22;
          const cy = barY + 20;
          pips.fillStyle(i < combat.actionsLeft ? 0xffd23f : 0x3a424d, 1);
          pips.fillPoints(
            [
              { x: cx, y: cy - 8 },
              { x: cx + 8, y: cy },
              { x: cx, y: cy + 8 },
              { x: cx - 8, y: cy },
            ],
            true,
          );
        }
        pips
          .fillStyle(combat.reactionAvailable[me.id] ? 0x5fe3ff : 0x3a424d, 1)
          .fillCircle(94, barY + 20, 7);
        const who = this.add.text(14, barY + 34, `${me.name} — ${statusText(me) || 'prêt'}`, {
          ...FONT,
          fontSize: '11px',
          color: '#c9d1d9',
        });
        this.actionBar.add([pips, who]);

        this.buttons = this.buildButtons(me);
        let x = 120;
        this.buttons.forEach((b, i) => {
          const selected =
            (this.mode.kind === 'strike' &&
              b.label.startsWith('Frapper') &&
              b.label.endsWith(weaponById(this.mode.weaponId).name)) ||
            (this.mode.kind === 'step' && b.label === 'Faire un pas') ||
            (this.mode.kind === 'demoralize' && b.label === 'Démoraliser') ||
            (this.mode.kind === 'huntPrey' && b.label === 'Chasser une proie');
          const txt = this.add
            .text(x, barY + 8, `${i + 1} · ${b.label}`, {
              ...FONT,
              fontSize: '13px',
              color: b.enabled && !this.busy ? '#ffffff' : '#6b7480',
              backgroundColor: selected ? '#2f5d7a' : '#1f252d',
              padding: { x: 8, y: 6 },
            })
            .setInteractive({ useHandCursor: b.enabled });
          txt.on('pointerdown', () => this.press(i));
          txt.on('pointerover', () => this.tooltip.setVisible(!!b.why).setText(b.why ?? ''));
          txt.on('pointerout', () => this.tooltip.setVisible(false));
          this.actionBar.add(txt);
          x += txt.width + 6;
        });
        const end = this.add
          .text(width - 16, barY + 8, 'Fin du tour (Entrée)', {
            ...FONT,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#111111',
            backgroundColor: '#ffd23f',
            padding: { x: 10, y: 6 },
          })
          .setOrigin(1, 0)
          .setInteractive({ useHandCursor: true });
        end.on('pointerdown', () => this.endTurn());
        const hint = this.add.text(120, barY + 38, this.modeLabel(), {
          ...FONT,
          fontSize: '11px',
          color: '#9aa3ad',
        });
        this.actionBar.add([end, hint]);
      }
    }

    // Journal (C9, C15).
    const showLog = combat ? this.logOpen : this.logOpenExplore;
    this.logPanel.setVisible(showLog);
    if (showLog) {
      const top = combat ? INITIATIVE_Y + 66 : 52;
      const bottom = height - UI_BAR_HEIGHT - (combat ? ACTION_BAR_H : 0) - 8;
      const lines = this.state.log
        .slice(-LOG_LINES)
        .map((l) => (l.kind === 'turn' ? `▸ ${l.text}` : l.text));
      this.logPanel.setPosition(width - LOG_W - 8, top);
      (this.logPanel.getByName('bg') as Phaser.GameObjects.Rectangle).setSize(
        LOG_W,
        Math.max(80, bottom - top),
      );
      this.logText.setText([`Journal (J) — graine ${this.state.seed}`, ...lines].join('\n'));
      // On n'affiche que la fin si le texte déborde.
      while (this.logText.height > bottom - top - 16 && this.logText.text.includes('\n')) {
        const t = this.logText.text.split('\n');
        t.splice(1, 1);
        this.logText.setText(t.join('\n'));
      }
    }

    // Infobulle : en bas à gauche, au-dessus des barres.
    this.tooltip
      .setPosition(12, height - UI_BAR_HEIGHT - (combat ? ACTION_BAR_H : 0) - 12)
      .setOrigin(0, 1);
    this.banner.setPosition(width / 2, height * 0.3);
    this.endPanel.setPosition(width / 2, height * 0.42);
    this.sheet.setPosition(12, combat ? INITIATIVE_Y + 66 : 70);
    if (this.sheet.visible && this.sheetId) this.fillSheet(this.sheetId);
  }

  private showBanner(text: string): void {
    this.tweens.killTweensOf(this.banner);
    this.banner.setText(text).setAlpha(1).setScale(0.8);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1100, duration: 500 });
  }

  /** Fin de combat (C12). */
  private showEnd(result: 'victory' | 'defeat'): void {
    this.showBanner(result === 'victory' ? 'Victoire !' : 'Défaite…');
    this.endPanel.removeAll(true);
    const bg = this.add
      .rectangle(0, 0, 380, 130, 0x11161c, 0.95)
      .setStrokeStyle(2, result === 'victory' ? 0x4fcf5a : 0xe0453a);
    const title = this.add
      .text(
        0,
        -40,
        result === 'victory'
          ? 'Victoire : le groupe reprend son souffle.'
          : 'Défaite : tout le groupe est hors de combat.',
        { ...FONT, fontSize: '14px', color: '#ffffff' },
      )
      .setOrigin(0.5);
    const restart = this.add
      .text(result === 'victory' ? -85 : 0, 20, 'Recommencer la rencontre', {
        ...FONT,
        fontSize: '14px',
        color: '#111111',
        backgroundColor: '#ffd23f',
        padding: { x: 10, y: 7 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    restart.on('pointerdown', () => {
      this.endPanel.setVisible(false);
      this.session.restartEncounter();
    });
    this.endPanel.add([bg, title, restart]);
    if (result === 'victory') {
      const cont = this.add
        .text(105, 20, 'Continuer', {
          ...FONT,
          fontSize: '14px',
          color: '#ffffff',
          backgroundColor: '#2f5d7a',
          padding: { x: 10, y: 7 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      cont.on('pointerdown', () => this.endPanel.setVisible(false));
      this.endPanel.add(cont);
    }
    this.endPanel.setVisible(true);
    this.refresh();
  }

  // -------------------------------------------------------------------------
  // Fiche du personnage (C13, C14)

  private toggleSheet(): void {
    if (this.sheet.visible) {
      this.sheet.setVisible(false);
      return;
    }
    const combat = this.state.combat;
    const id = combat
      ? combat.activeId
      : (this.state.selectedIds[0] ?? this.state.creatures[0]?.id);
    if (id) this.openSheet(id);
  }

  private openSheet(id: string): void {
    this.sheetId = id;
    this.sheet.setVisible(true);
    this.fillSheet(id);
  }

  private fillSheet(id: string): void {
    const c = this.creature(id);
    if (!c) return;
    const t = templateOf(this.session.world, c);
    const a = t.attributes;
    const sign = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
    const lines = [
      `${c.name} — ${t.summary}`,
      `PV ${c.hp}/${t.hpMax}${c.tempHp ? ` (+${c.tempHp} temporaires)` : ''} · CA ${t.ac} · Vitesse ${t.speedFeet} ft`,
      `For ${sign(a.str)}  Dex ${sign(a.dex)}  Con ${sign(a.con)}  Int ${sign(a.int)}  Sag ${sign(a.wis)}  Cha ${sign(a.cha)}`,
      `Perception ${sign(t.perception)} · Vig ${sign(t.fortitude)} · Réf ${sign(t.reflex)} · Vol ${sign(t.will)}`,
      `Intimidation ${sign(t.intimidation)}`,
      '',
      'Attaques :',
      ...t.attacks.map((x) => {
        const w = weaponById(x.weaponId);
        const traits = [
          w.agile && 'agile',
          w.finesse && 'finesse',
          w.deadly && `mortel d${w.deadly}`,
          w.sweep && 'balayage',
          w.rangeIncrement && `portée ${w.rangeIncrement} ft`,
        ]
          .filter(Boolean)
          .join(', ');
        return `  ${w.name} ${sign(x.bonus)}, 1d${w.die}${x.damageBonus ? sign(x.damageBonus) : ''}${traits ? ` (${traits})` : ''}`;
      }),
    ];
    const abilities: string[] = [];
    if (t.abilities.reactiveStrike) abilities.push('Frappe réactive');
    if (t.abilities.shieldBlock)
      abilities.push(
        `Blocage au bouclier (bouclier ${c.shieldHp}/${SHIELDS[t.shieldId ?? '']?.hp ?? 0} PV${c.shieldBroken ? ', brisé' : ''})`,
      );
    if (t.abilities.rage) abilities.push('Rage, Quick-Tempered');
    if (t.abilities.huntPrey) abilities.push('Chasser une proie, Précision');
    if (t.abilities.sneakAttackDice)
      abilities.push(`Attaque sournoise ${t.abilities.sneakAttackDice}d6`);
    if (t.abilities.goblinScuttle) abilities.push('Pas de côté gobelin');
    if (abilities.length) lines.push('', `Capacités : ${abilities.join(', ')}`);
    lines.push('', `États : ${statusText(c) || 'aucun'}`, '', 'C : fermer la fiche');
    this.sheetText.setText(lines.join('\n'));
    const bg = this.sheet.list[0] as Phaser.GameObjects.Rectangle;
    const reactive = t.abilities.reactiveStrike || t.abilities.shieldBlock;
    this.sheetToggles.setVisible(c.side === 'party' && !!reactive);
    if (reactive) {
      const box = (on: boolean): string => (on ? '☑' : '☐');
      const parts: string[] = [];
      if (t.abilities.reactiveStrike)
        parts.push(`${box(c.reactions.reactiveStrike)} Frappe réactive auto`);
      if (t.abilities.shieldBlock) parts.push(`${box(c.reactions.shieldBlock)} Blocage auto`);
      this.sheetToggles.setText(parts.join('    '));
    }
    // Le cadre suit la hauteur du texte (et des cases à cocher éventuelles).
    const textBottom = this.sheetText.y + this.sheetText.height + 10;
    this.sheetToggles.setY(textBottom);
    bg.setSize(360, textBottom + (this.sheetToggles.visible ? 30 : 0));
  }

  private toggleReaction(p: Phaser.Input.Pointer): void {
    const c = this.sheetId ? this.creature(this.sheetId) : undefined;
    if (!c) return;
    const t = templateOf(this.session.world, c);
    const leftHalf = p.x - this.sheet.x - this.sheetToggles.x < this.sheetToggles.width / 2;
    const toggleStrike = t.abilities.reactiveStrike && (leftHalf || !t.abilities.shieldBlock);
    this.toast(
      this.session.act({
        type: 'setReactions',
        creatureId: c.id,
        reactiveStrike: toggleStrike ? !c.reactions.reactiveStrike : c.reactions.reactiveStrike,
        shieldBlock: toggleStrike ? c.reactions.shieldBlock : !c.reactions.shieldBlock,
      }),
    );
  }
}
