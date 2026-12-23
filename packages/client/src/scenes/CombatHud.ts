import {
  ballistaInReach,
  ballistaLoaded,
  cutBridgeProblem,
  ladderInReach,
  survivalMapOf,
} from '@jeu-iso/shared';
import Phaser from 'phaser';
import type { Creature, GameState, ManeuverKind, ReactionSettings } from '@jeu-iso/shared';
import { addPortrait, portraitOf } from '../render/art.ts';
import {
  SHIELDS,
  LORE_LABELS,
  canClimb,
  defenseLines,
  defensesKnown,
  loreSkillsOf,
  recallDc,
  climbOptions,
  detectionOf,
  WEAPONS,
  MANEUVER_LABELS,
  attackFor,
  attacksOf,
  canAct,
  castableRanks,
  itemById,
  knownSpells,
  preparableSpells,
  slotLayout,
  summonChoices,
  resistEnergyChoices,
  armorRunesLabel,
  armorRunesOf,
  wornOf,
  weaponRunesLabel,
  weaponRunesOf,
  energyWithArticle,
  TRADITION_LABELS,
  summonsOf,
  leapFeet,
  leapTargets,
  nextToCoverFeature,
  spellAvailability,
  spellById,
  strikeBlocker,
  templateOf,
  weaponById,
  wieldBlocker,
  handsUsed,
  hasFreeHand,
  maneuverWeapon,
  withinReach,
  usesHands,
  weaponTraitsText,
  WEAPON_GROUP_LABELS,
  HERO_POINTS_MAX,
  heroPointsEligible,
  heroPointsOf,
  maxHpOf,
  canOpenDoors,
  samePos,
} from '@jeu-iso/shared';
import { UI_BAR_HEIGHT, characterColor } from '../config.ts';
import { statusText } from '../render/characterView.ts';
import { FONT_TEXT, FONT_TITLE, SkinPanel, buttonBack, iconKey } from '../render/skin.ts';
import type { Session } from '../session.ts';
import type { GamePanels } from '../ui/gamePanels.ts';
import type { CombatMode } from './WorldScene.ts';

const FONT = { fontFamily: FONT_TEXT };
const ACTION_BAR_H = 56;
/** Barre d'actions façon BG3 : une rangée d'onglets, une rangée de tuiles (icône et nom), en pages. */
const TILE_W = 74;
/** Fiche : abscisse de la deuxième colonne. */
const SHEET_COL = 372;
const TILE_Y = 33;
const ICON = 42;
/** Titre de groupe entre les tuiles (« Rang 1 ●●○ »). */
const GROUP_W = 66;
const TABBED_BAR_H = TILE_Y + ICON + 32;
const LOG_W = 380;
const LOG_LINES = 22;
/** Barre d'initiative : sous l'aide (deux lignes) si elle est affichée, sinon tout en haut. */
const INITIATIVE_Y_HELP = 58;
const INITIATIVE_Y = 4;
const INITIATIVE_H = 84;
/** Début des boutons, après les losanges d'actions et le nom du personnage. */
const BUTTONS_X = 124;
/** Largeur du cadre de la partie en ligne (net/onlinePanel.ts), en haut à droite. */
const NET_PANEL_W = 230;

/** Onglets de la barre d'actions (refonte du HUD façon BG3). */
type Tab = 'actions' | 'move' | 'spells' | 'maneuvers' | 'items';

const TAB_LABELS: Readonly<Record<Tab, string>> = {
  actions: 'Actions',
  move: 'Déplacement',
  spells: 'Sorts',
  maneuvers: 'Manœuvres',
  items: 'Objets',
};
const TAB_ORDER: readonly Tab[] = ['actions', 'move', 'spells', 'maneuvers', 'items'];

interface ActionButton {
  label: string;
  enabled: boolean;
  why?: string;
  /** Description affichée au survol. */
  tip?: string;
  run: () => void;
  tab?: Tab;
  /** Icône du sort (sinon choisie d'après le libellé). */
  icon?: string;
  /** Titre de groupe (« Rang 1 ●●○ ») : affiché, ni numéroté ni cliquable. */
  header?: boolean;
}

/** Petit menu au-dessus d'un bouton : rang, nombre d'actions, créature, énergie (comme BG3). */
interface Popover {
  title: string;
  items: ActionButton[];
  /** Abscisse du bouton d'origine. */
  x: number;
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
  private logBg!: SkinPanel;
  private sheetBg!: SkinPanel;
  private logText!: Phaser.GameObjects.Text;
  private tooltip!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private endPanel!: Phaser.GameObjects.Container;
  private sheet!: Phaser.GameObjects.Container;
  private sheetText!: Phaser.GameObjects.Text;
  private sheetFace: Phaser.GameObjects.Image | null = null;
  private sheetRows: Phaser.GameObjects.Text[] = [];
  private sheetId: string | null = null;
  private busy = false;
  private logOpen = false;
  /** En exploration, le journal reste fermé tant qu'on ne l'ouvre pas avec J. */
  private logOpenExplore = false;
  /** Boutons numérotés de la page affichée (touches 1 à 9). */
  private buttons: ActionButton[] = [];
  /** Abscisse de chaque bouton numéroté (pour placer le petit menu au-dessus). */
  private buttonX: number[] = [];
  private mode: CombatMode = { kind: 'auto' };
  /** Onglet affiché, retenu par personnage (un lanceur de sorts revient sur ses sorts). */
  private tab: Tab = 'actions';
  private tabByCreature = new Map<string, Tab>();
  private page = 0;
  private pageCount = 1;
  private popover: Popover | null = null;
  /** Abscisse du dernier bouton pressé (ancre du petit menu). */
  private pressedX = BUTTONS_X;
  /** Lot 8 : créatures hors de vue (fournies par la scène du monde). */
  private hidden = new Set<string>();
  /** Portrait survolé dans la barre d'initiative : identifiant et texte. */
  private card: { id: string; text: string } | null = null;
  /** Hauteur courante de la barre d'actions (elle passe sur plusieurs lignes si besoin). */
  private barHeight = ACTION_BAR_H;
  private lastActiveId = '';

  constructor() {
    super('CombatHud');
  }

  create(): void {
    this.session = this.registry.get('session') as Session;
    this.initiative = this.add.container(0, 0);
    this.actionBar = this.add.container(0, 0);

    this.logPanel = this.add.container(0, 0);
    this.logBg = new SkinPanel(this, 'wood');
    this.logText = this.add.text(16, 14, '', {
      ...FONT,
      fontSize: '13px',
      color: '#ecdfc4',
      wordWrap: { width: LOG_W - 32 },
      lineSpacing: 3,
    });
    this.logPanel.add([...this.logBg.parts, this.logText]);

    this.tooltip = this.add
      .text(0, 0, '', {
        ...FONT,
        fontSize: '14px',
        color: '#ffffff',
        backgroundColor: 'rgba(24,17,11,0.95)',
        padding: { x: 10, y: 8 },
        lineSpacing: 4,
      })
      .setDepth(10)
      .setVisible(false);
    this.banner = this.add
      .text(0, 0, '', {
        fontFamily: FONT_TITLE,
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#f3d68c',
        stroke: '#000000',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(20);

    this.endPanel = this.add.container(0, 0).setVisible(false).setDepth(15);
    this.sheet = this.add.container(0, 0).setVisible(false).setDepth(12);
    this.sheetBg = new SkinPanel(this, 'paper').block();
    this.sheetText = this.add.text(18, 16, '', {
      ...FONT,
      fontSize: '14px',
      color: '#2b1d10',
      lineSpacing: 4,
      wordWrap: { width: 330 },
    });
    this.sheet.add([...this.sheetBg.parts, this.sheetText]);

    const kb = this.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      const digits = [K.ONE, K.TWO, K.THREE, K.FOUR, K.FIVE, K.SIX, K.SEVEN, K.EIGHT, K.NINE];
      digits.forEach((code, i) => kb.addKey(code).on('down', () => this.press(i)));
      // 0 : page suivante ; Tab : onglet suivant.
      kb.addKey(K.ZERO).on('down', () => this.nextPage());
      kb.addKey(K.TAB).on('down', () => this.nextTab());
      kb.addKey(K.ENTER).on('down', () => this.endTurn());
      kb.addKey(K.ESC).on('down', () => this.cancel());
      kb.addKey(K.J).on('down', () => {
        if (this.state.combat) this.logOpen = !this.logOpen;
        else this.logOpenExplore = !this.logOpenExplore;
        this.refresh();
      });
      kb.addKey(K.C).on('down', () => this.toggleSheet());
    }

    const unsubscribe = this.session.subscribe((_state, events, meta) => {
      // Un autre joueur a recommencé la rencontre ou relancé un combat : le panneau de fin disparaît.
      if (meta.reset || events.some((e) => e.type === 'combatStarted'))
        this.endPanel.setVisible(false);
      this.refresh();
    });
    const onBusy = (b: boolean): void => {
      this.busy = b;
      this.refresh();
    };
    const onTooltip = (lines: string[] | null): void => {
      const all = [...(this.card ? [this.card.text] : []), ...(lines ?? [])];
      this.tooltip.setVisible(all.length > 0).setText(all.join('\n'));
    };
    const onBanner = (text: string): void => this.showBanner(text);
    const onEnded = (result: 'victory' | 'defeat'): void => this.showEnd(result);
    const onSheet = (id: string): void => this.openSheet(id);
    // Lot 8 : créatures hors de vue de notre personnage (barre d'initiative anonymisée).
    const onFog = (hidden: Set<string>): void => {
      this.hidden = hidden;
      this.refresh();
    };
    this.game.events.on('fog-hidden', onFog);
    const onModeSync = (mode: CombatMode): void => {
      this.popover = null;
      this.mode = mode;
      this.refresh();
    };
    this.game.events.on('combat-mode-sync', onModeSync);
    const onHelp = (): void => this.refresh();
    this.game.events.on('help-toggled', onHelp);
    const onCancel = (): void => this.cancel();
    this.game.events.on('hud-cancel', onCancel);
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
      this.game.events.off('fog-hidden', onFog);
      this.game.events.off('combat-mode-sync', onModeSync);
      this.game.events.off('help-toggled', onHelp);
      this.game.events.off('hud-cancel', onCancel);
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

  /** Héros dont c'est le tour, s'il peut agir et si ce joueur le commande. */
  private activeMember(): Creature | undefined {
    const combat = this.state.combat;
    if (!combat || combat.outcome) return undefined;
    const c = this.creature(combat.activeId);
    return c && c.side === 'party' && canAct(c) && this.session.canControl(c.id) ? c : undefined;
  }

  /** « Tour de Kael… », avec le joueur qui le commande en partie en ligne. */
  private turnLabel(active: Creature | undefined): string {
    if (!active) return 'Tour de …';
    const owner = active.side === 'party' ? this.session.controllerOf(active.id) : null;
    if (owner && !owner.me) return `Tour de ${active.name} — joué par ${owner.pseudo}`;
    // Lot 8 : on ne nomme pas une créature que notre personnage ne voit pas.
    const who = this.hidden.has(active.id) ? 'quelque chose, hors de vue' : active.name;
    if (active.side === 'enemy' && this.session.online) return `Tour de ${who} (serveur)…`;
    return `Tour de ${who}…`;
  }

  private setMode(mode: CombatMode): void {
    this.mode = mode;
    this.popover = null;
    this.game.events.emit('combat-mode', mode);
    this.refresh();
  }

  /** Échap, clic droit, bouton « Annuler » : ferme le petit menu, puis annule la visée. */
  private cancel(): void {
    if (this.popover) {
      this.popover = null;
      this.refresh();
    } else if (this.mode.kind !== 'auto') this.setMode({ kind: 'auto' });
  }

  private setTab(tab: Tab): void {
    this.tab = tab;
    this.page = 0;
    const me = this.activeMember();
    if (me) this.tabByCreature.set(me.id, tab);
    this.setMode({ kind: 'auto' });
  }

  private nextTab(): void {
    const me = this.activeMember();
    if (!me || this.busy) return;
    const tabs = this.tabsOf(me);
    const i = tabs.indexOf(this.tab);
    const next = tabs[(i + 1) % tabs.length];
    if (next) this.setTab(next);
  }

  private nextPage(): void {
    if (this.pageCount <= 1 || this.popover) return;
    this.page = (this.page + 1) % this.pageCount;
    this.refresh();
  }

  /** Onglets non vides pour ce personnage. */
  private tabsOf(me: Creature): Tab[] {
    const all = this.allButtons(me);
    return TAB_ORDER.filter((t) => all.some((b) => b.tab === t));
  }

  private allButtons(me: Creature): ActionButton[] {
    return [
      ...this.buildButtons(me),
      ...this.spellsTab(me),
      ...this.maneuverButtons(me),
      ...this.scrollButtons(me),
    ];
  }

  private openPopover(title: string, items: ActionButton[]): void {
    this.popover = { title, items, x: this.pressedX };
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
    // Lot 7 : pour un sbire, « fin du tour » rend la main à son lanceur.
    if (me && !this.busy) this.act({ type: 'endTurn', creatureId: me.id });
  }

  private press(i: number): void {
    if (!this.state.combat || this.busy) return;
    // Petit menu ouvert : les touches choisissent dans le menu.
    const b = this.popover ? this.popover.items[i] : this.buttons[i];
    if (!this.popover) this.pressedX = this.buttonX[i] ?? BUTTONS_X;
    if (b?.enabled) b.run();
    else if (b?.why) this.toast(b.why);
  }

  /** Raison pour laquelle un sort ne peut pas être lancé maintenant, ou undefined. */
  private spellGate(me: Creature, spellId: string, actions: number): string | undefined {
    const world = this.session.world;
    const left = this.state.combat?.actionsLeft ?? 0;
    const av = spellAvailability(world, me, spellId);
    if (!av.source) return av.reason ?? 'Sort indisponible';
    if (left < actions) return `Il faut ${actions} action${actions > 1 ? 's' : ''}`;
    if (spellId === 'shield' && me.shieldSpellSpent)
      return 'Le Bouclier a déjà bloqué : plus de Bouclier pour cette rencontre';
    if (spellId === 'shield' && me.shieldSpell) return 'Le Bouclier est déjà actif';
    // Lot 11 : une composition par tour (barde).
    if (spellById(spellId).composition && me.compositionRound === this.state.combat?.round)
      return 'Une seule composition par tour';
    if (
      spellId === 'stabilize' &&
      !this.state.creatures.some((c) => c.side === me.side && c.dying > 0 && !c.dead)
    )
      return 'Aucun allié mourant';
    return undefined;
  }

  /** Ressource restante d'un sort, pour son bouton : « ×2 », « focalisation », « objet lié ». */
  private spellResource(me: Creature, spellId: string, rank?: number): string {
    const av = spellAvailability(this.session.world, me, spellId, rank);
    if (av.source === 'cantrip') return '';
    if (av.source === 'focus') return ' · focalisation';
    if (av.source === 'bond') return ' · objet lié';
    // Lot 11 : lanceur spontané : emplacements libres du rang (communs à tous ses sorts).
    const spontaneous = !!templateOf(this.session.world, me).spellcasting?.spontaneous;
    const n =
      me.spellcasting?.slots.filter(
        (x) =>
          (spontaneous ? x.kind === 'normal' : x.spellId === spellId) &&
          !x.used &&
          (rank === undefined || x.rank === rank),
      ).length ?? 0;
    return spontaneous ? ` · ${n} empl.` : ` · ×${n}`;
  }

  /** Détails d'un sort pour l'infobulle et le bandeau de visée : portée, zone, DD, attaque. */
  private spellDetails(me: Creature, spellId: string, rank?: number): string {
    const spell = spellById(spellId);
    const sc = templateOf(this.session.world, me).spellcasting;
    const parts: string[] = [];
    const area = spell.areaFeet ?? spell.range;
    switch (spell.targeting) {
      case 'cone':
        parts.push(`cône de ${area} ft`);
        break;
      case 'line':
        parts.push(`ligne de ${area} ft`);
        break;
      case 'burst':
        parts.push(`explosion de ${spell.areaFeet ?? 20} ft à ${spell.range} ft`);
        break;
      case 'burst2x2':
        parts.push(`zone de 10 ft à ${spell.range} ft`);
        break;
      case 'emanation':
        parts.push(`émanation de ${spell.range} ft`);
        break;
      case 'self':
        parts.push('sur soi');
        break;
      default:
        parts.push(spell.range > 0 ? `portée ${spell.range} ft` : 'contact');
    }
    if (spell.maxTargets && spell.maxTargets > 1) parts.push(`${spell.maxTargets} cibles`);
    const save = spell.save
      ? { fortitude: 'Vigueur', reflex: 'Réflexes', will: 'Volonté' }[spell.save]
      : null;
    if (save && sc) parts.push(`${save}${spell.basicSave ? ' basique' : ''} DD ${sc.dc}`);
    if (spell.attack && sc) parts.push(`attaque de sort +${sc.attack}`);
    if (rank !== undefined && spell.rank > 0 && rank > spell.rank)
      parts.push(`intensifié au rang ${rank}`);
    return parts.join(' · ');
  }

  private spellTip(me: Creature, spellId: string): string {
    const spell = spellById(spellId);
    const kind = spell.rank === 0 ? 'tour de magie' : `rang ${spell.rank}`;
    return `${spell.name} (${kind}) — ${this.spellDetails(me, spellId)}\n${spell.summary}`;
  }

  /** Précision d'un nombre d'actions (Guérison, Projectile magique). */
  private actionsHint(spellId: string, actions: number): string {
    if (spellId === 'heal' || spellId === 'harm')
      return [' · contact', ' · 30 ft', ' · émanation de 30 ft'][actions - 1] ?? '';
    if (spellId === 'forceBarrage') return ` · ${actions} projectile${actions > 1 ? 's' : ''}`;
    return '';
  }

  /** Lancer : un sort à zone ou à cible passe en visée ; les autres partent tout de suite. */
  private castOrAim(
    me: Creature,
    spellId: string,
    actions: number,
    extra: { rank?: number; itemId?: string },
  ): void {
    const spell = spellById(spellId);
    const rank = extra.rank ?? spell.rank;
    if (spell.summon || spell.energyChoice) {
      this.openPopover(
        spell.energyChoice
          ? `${spell.name} : quelle énergie ?`
          : `${spell.name} : quelle créature ?`,
        this.summonItems(me, { spellId, rank, ...(extra.itemId ? { itemId: extra.itemId } : {}) }),
      );
      return;
    }
    // Émanations (Bénédiction, Hymne de courage) et sorts sur soi : pas de cible à choisir.
    if (spell.targeting === 'self' || spell.targeting === 'emanation')
      this.act({ type: 'castSpell', creatureId: me.id, spellId, actions, ...extra });
    else this.setMode({ kind: 'spell', spellId, actions, picks: [], ...extra });
  }

  /** Les façons de lancer un sort connu : rang (intensifié) × nombre d'actions, persistante. */
  private spellVariants(me: Creature, id: string): ActionButton[] {
    const world = this.session.world;
    const spell = spellById(id);
    const ab = templateOf(world, me).abilities;
    const ranks = castableRanks(world, me, id);
    const slotSpell =
      spell.rank > 0 && !templateOf(world, me).spellcasting?.focus?.spells.includes(id);
    const rankList: (number | undefined)[] = slotSpell && ranks.length > 1 ? ranks : [ranks[0]];
    const out: ActionButton[] = [];
    for (const rank of rankList) {
      for (const actions of spell.actions) {
        const why = this.spellGate(me, id, actions);
        const rankText =
          rank !== undefined && (rank > spell.rank || rankList.length > 1) && spell.rank > 0
            ? ` · rang ${rank}`
            : '';
        out.push({
          label: `${'◆'.repeat(actions)}${this.actionsHint(id, actions)}${rankText}${this.spellResource(me, id, slotSpell ? rank : undefined)}`,
          enabled: !why,
          ...(why ? { why } : {}),
          tip: this.spellDetails(me, id, rank),
          run: () => this.castOrAim(me, id, actions, rank !== undefined ? { rank } : {}),
        });
        // Lot 11 : Composition persistante (action gratuite) avant l'Hymne de courage.
        if (spell.composition && spell.durationRounds === 1 && ab.lingeringComposition) {
          const focus = me.spellcasting?.focusPoints ?? 0;
          const whyL = why ?? (focus < 1 ? 'Plus de point de focalisation' : undefined);
          out.push({
            label: `${'◆'.repeat(actions)} · persistante (1 point de focalisation)`,
            enabled: !whyL,
            ...(whyL ? { why: whyL } : {}),
            tip: 'Composition persistante (action gratuite) : test de Représentation contre le DD standard du niveau de l’allié le plus haut. Réussite : 3 rounds (critique : 4) pour 1 point de focalisation ; échec : 1 round, le point est gardé.',
            run: () =>
              this.act({
                type: 'castSpell',
                creatureId: me.id,
                spellId: id,
                actions,
                lingering: true,
              }),
          });
        }
      }
    }
    return out;
  }

  /** Un bouton qui lance tout de suite, ou ouvre le petit menu quand il y a un choix. */
  private choiceButton(
    label: string,
    title: string,
    tip: string,
    variants: ActionButton[],
    tab: Tab,
    icon: string,
  ): ActionButton {
    const ok = variants.filter((v) => v.enabled);
    const why = ok.length === 0 ? variants[0]?.why : undefined;
    return {
      tab,
      label,
      icon,
      enabled: ok.length > 0,
      ...(why ? { why } : {}),
      tip,
      run: () => {
        if (ok.length === 1 && ok[0]) ok[0].run();
        else this.openPopover(title, variants);
      },
    };
  }

  /** Points libres et dépensés, en pastilles (●●○). */
  private pips(free: number, total: number): string {
    return `${'●'.repeat(free)}${'○'.repeat(Math.max(0, total - free))}`;
  }

  /** Onglet Sorts : métamagie, puis les sorts groupés par rang, emplacements en pastilles. */
  private spellsTab(me: Creature): ActionButton[] {
    const world = this.session.world;
    const t = templateOf(world, me);
    const sc = t.spellcasting;
    if (!sc) return [];
    const list: ActionButton[] = [];
    // Lot 7, étape 3 : métamagie (dons de magicien), puis le sort.
    const ab = t.abilities;
    const left = this.state.combat?.actionsLeft ?? 0;
    const shapes: { kind: 'reach' | 'widen'; has: boolean; label: string; tip: string }[] = [
      {
        kind: 'reach',
        has: !!ab.reachSpell,
        label: 'Allonge ◆',
        tip: 'Allonge de sort : le prochain sort a +30 ft de portée (un sort de contact : 30 ft). Perdu si l’action suivante n’est pas un sort.',
      },
      {
        kind: 'widen',
        has: !!ab.widenSpell,
        label: 'Élargissement ◆',
        tip: 'Élargissement de sort : explosion de 10 ft ou plus : +5 ft ; cône ou ligne de 15 ft ou moins : +5 ft, plus long : +10 ft. Sorts sans durée.',
      },
    ];
    if (shapes.some((x) => x.has))
      list.push({
        tab: 'spells',
        header: true,
        label: 'Métamagie',
        enabled: false,
        run: () => undefined,
      });
    for (const sh of shapes) {
      if (!sh.has) continue;
      const why = me.spellshape
        ? 'Une métamagie est déjà prête'
        : left < 2
          ? 'Il faut une action de plus pour le sort'
          : undefined;
      list.push({
        tab: 'spells',
        label: sh.label,
        enabled: !why,
        ...(why ? { why } : {}),
        tip: sh.tip,
        run: () => this.act({ type: 'spellshape', creatureId: me.id, kind: sh.kind }),
      });
    }
    const known = knownSpells(world, me);
    const focus = new Set(sc.focus?.spells ?? []);
    const slots = me.spellcasting?.slots ?? [];
    const groups: { label: string; ids: string[] }[] = [
      {
        label: 'Tours de magie',
        ids: known.filter((id) => spellById(id).rank === 0 && !focus.has(id)),
      },
      {
        label: `Focalisation ${this.pips(me.spellcasting?.focusPoints ?? 0, sc.focus?.points ?? 0)}`,
        ids: known.filter((id) => focus.has(id)),
      },
      ...[1, 2, 3].map((r) => {
        const normal = slots.filter((x) => x.kind === 'normal' && x.rank === r);
        return {
          label: `Rang ${r} ${this.pips(normal.filter((x) => !x.used).length, normal.length)}`,
          ids: known.filter((id) => spellById(id).rank === r && !focus.has(id)),
        };
      }),
    ];
    const spontaneous = !!sc.spontaneous;
    for (const g of groups) {
      if (g.ids.length === 0) continue;
      list.push({
        tab: 'spells',
        header: true,
        label: g.label,
        enabled: false,
        run: () => undefined,
      });
      for (const id of g.ids) {
        const spell = spellById(id);
        // Préparé : combien de fois encore (tous rangs confondus).
        const left = slots.filter((x) => x.spellId === id && !x.used).length;
        const count = spell.rank > 0 && !focus.has(id) && !spontaneous ? ` ×${left}` : '';
        const star = sc.spontaneous?.signature.includes(id) ? ' ★' : '';
        list.push(
          this.choiceButton(
            `${spell.name}${star} ${'◆'.repeat(spell.actions[0] ?? 2)}${count}`,
            spell.name,
            this.spellTip(me, id),
            this.spellVariants(me, id),
            'spells',
            id,
          ),
        );
      }
    }
    return list;
  }

  /** Parchemins et baguettes du sac (onglet Objets). */
  private scrollButtons(me: Creature): ActionButton[] {
    const left = this.state.combat?.actionsLeft ?? 0;
    const list: ActionButton[] = [];
    for (const stack of me.inventory) {
      const def = itemById(stack.itemId);
      const src = def.scroll ?? def.wand;
      if (!src) continue;
      const spell = spellById(src.spellId);
      const variants = spell.actions.map((actions): ActionButton => {
        const why =
          left < actions
            ? `Il faut ${actions} action${actions > 1 ? 's' : ''}`
            : def.wand && (me.wandsUsed ?? []).includes(def.id)
              ? 'Baguette déjà utilisée depuis la dernière vague'
              : undefined;
        return {
          label: `${'◆'.repeat(actions)}${this.actionsHint(spell.id, actions)} · rang ${src.rank}`,
          enabled: !why,
          ...(why ? { why } : {}),
          run: () => this.castOrAim(me, spell.id, actions, { rank: src.rank, itemId: def.id }),
        };
      });
      list.push(
        this.choiceButton(
          `${def.wand ? 'Baguette' : 'Parchemin'} : ${spell.name}${def.scroll && stack.qty > 1 ? ` ×${stack.qty}` : ''}`,
          `${def.name}`,
          `${def.name} — ${this.spellDetails(me, spell.id, src.rank)}\n${spell.summary}`,
          variants,
          'items',
          spell.id,
        ),
      );
    }
    return list;
  }

  /** Lot 7 : choix de la créature convoquée (2 ou 3 par sort et par rang, Monster Core). */
  private summonItems(
    me: Creature,
    m: { spellId: string; rank: number; itemId?: string },
  ): ActionButton[] {
    const spell = spellById(m.spellId);
    const list: ActionButton[] = [];
    // Lot 10 : Résistance aux énergies : choisir l'énergie avant la cible.
    if (spell.energyChoice) {
      for (const e of resistEnergyChoices())
        list.push({
          label: `Résister : ${e.name}`,
          enabled: true,
          tip: `${spell.name} : résistance 5 ${energyWithArticle(e.id)} pendant 10 minutes.`,
          run: () =>
            this.setMode({
              kind: 'spell',
              spellId: m.spellId,
              actions: spell.actions[0] ?? 2,
              picks: [],
              rank: m.rank,
              energy: e.id,
              ...(m.itemId ? { itemId: m.itemId } : {}),
            }),
        });
      return list;
    }
    for (const t of summonChoices(spell, m.rank)) {
      const attacks = t.attacks
        .map((a) => {
          const w = weaponById(a.weaponId);
          return `${w.name} +${a.bonus}${a.noDamage ? '' : ` (1d${w.die}${a.damageBonus ? (a.damageBonus > 0 ? `+${a.damageBonus}` : a.damageBonus) : ''})`}`;
        })
        .join(', ');
      const extra = [
        t.abilities.breath ? `${t.abilities.breath.name} (cône, 2 actions)` : '',
        t.abilities.permanentlySlowed ? 'lent : 1 action' : '',
        t.attacks.some((a) => a.effects?.includes('knockdown')) ? 'renversement' : '',
        t.attacks.some((a) => a.effects?.includes('grab')) ? 'empoignade' : '',
        t.attacks.some((a) => a.afflictionId) ? 'venin' : '',
        t.abilities.packAttackDie ? 'attaque en meute' : '',
      ]
        .filter(Boolean)
        .join(', ');
      list.push({
        label: `${t.name} (niv. ${t.level})`,
        enabled: true,
        tip: `${t.summary}\nPV ${t.hpMax} · CA ${t.ac} · ${t.speedFeet} ft\n${attacks}${extra ? `\n${extra}` : ''}\nSource : ${t.summon?.source ?? 'Monster Core'}`,
        run: () =>
          this.setMode({
            kind: 'spell',
            spellId: m.spellId,
            actions: spell.actions[0] ?? 3,
            picks: [],
            rank: m.rank,
            summonId: t.id,
            ...(m.itemId ? { itemId: m.itemId } : {}),
          }),
      });
    }
    return list;
  }

  /** Liste des actions du personnage actif, avec la raison quand une action est impossible. */
  private buildButtons(me: Creature): ActionButton[] {
    const combat = this.state.combat;
    const world = this.session.world;
    const t = templateOf(world, me);
    const left = combat?.actionsLeft ?? 0;
    const noAction = left < 1 ? 'Plus d’action ce tour-ci' : undefined;
    const prone = me.prone ? 'À terre : il faut d’abord Se relever' : undefined;
    const list: ActionButton[] = [];
    const add = (
      tab: Tab,
      label: string,
      why: string | undefined,
      run: () => void,
      tip?: string,
    ): void => {
      list.push({
        tab,
        label,
        enabled: !why,
        ...(why ? { why } : {}),
        ...(tip ? { tip } : {}),
        run,
      });
    };
    const summoned = !!me.summon;
    if (me.prone)
      add('actions', 'Se relever', noAction, () => this.act({ type: 'stand', creatureId: me.id }));
    // Lot 7 : empoigné ou pris dans une toile ; étape 3 : immobilisé par un sort.
    const held = (me.effects ?? []).find((e) => e.kind === 'immobilized');
    if (me.restraint || held)
      add(
        'actions',
        `S’échapper ◆ (DD ${me.restraint?.dc ?? held?.dc ?? 15})`,
        noAction,
        () => this.act({ type: 'escape', creatureId: me.id }),
        'Athlétisme ou Acrobaties contre le DD ; compte comme une attaque.',
      );
    // Lot 7, étape 3 : nauséeux : vomir pour s'en remettre.
    const sick = (me.effects ?? []).find((e) => e.kind === 'sickened');
    if (sick)
      add(
        'actions',
        `Vomir ◆ (DD ${sick.dc ?? 15})`,
        noAction,
        () => this.act({ type: 'retch', creatureId: me.id }),
        'Vigueur contre le DD : réussite, nauséeux −1 ; réussite critique, −2.',
      );
    // Lot 7 : renversement ou empoignade, juste après une Frappe réussie.
    const last = combat?.lastStrike;
    if (last && last.attackerId === me.id) {
      const target = this.creature(last.targetId);
      if (last.effects.includes('knockdown'))
        add(
          'actions',
          'Renversement ◆',
          noAction,
          () => this.act({ type: 'followUp', creatureId: me.id, kind: 'knockdown' }),
          `Croc-en-jambe contre ${target?.name ?? 'la cible'} (Athlétisme contre Réflexes), sans malus d’attaques multiples.`,
        );
      if (last.effects.includes('grab'))
        add(
          'actions',
          'Empoignade ◆',
          noAction,
          () => this.act({ type: 'followUp', creatureId: me.id, kind: 'grab' }),
          `Saisir ${target?.name ?? 'la cible'} (Athlétisme contre Vigueur) : immobilisé et pris au dépourvu.`,
        );
    }
    const breath = t.abilities.breath;
    if (breath) {
      const ready = me.breathReadyRound ?? 0;
      add(
        'actions',
        `${breath.name} ◆◆`,
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          (ready > (combat?.round ?? 0) ? `Pas avant le round ${ready}` : undefined),
        () => this.setMode({ kind: 'breath' }),
        `Cône de ${breath.range} ft : ${breath.damage.count}d${breath.damage.sides}, Réflexes basique DD ${breath.dc} ; recharge 1d4 rounds.`,
      );
    }
    const attacks = attacksOf(world, me);
    for (const a of attacks) {
      const w = weaponById(a.weaponId);
      // Lot 7 : la morsure d'un zombi ne vise qu'une créature qu'il empoigne.
      const grabbing = this.state.creatures.some((x) => x.restraint?.by === me.id);
      add(
        'actions',
        `Frapper : ${w.name}`,
        noAction ??
          (a.requiresGrabbed && !grabbing
            ? 'Seulement contre une créature qu’il empoigne'
            : undefined),
        () => this.setMode({ kind: 'strike', weaponId: a.weaponId }),
      );
      // Lot 9, étape 3 : lancer une arme tenue (dague, lance, gourdin).
      if (w.thrown && w.kind === 'melee' && usesHands(world, me) && me.held.includes(a.weaponId))
        add(
          'actions',
          `Lancer : ${w.name}`,
          noAction,
          () => this.setMode({ kind: 'strike', weaponId: a.weaponId, thrown: true }),
          `Frappe à distance (facteur de portée ${w.thrown} ft, Force aux dégâts). L’arme tombe près de la cible : il faudra la ramasser (ou attendre la fin du combat).`,
        );
    }
    // Lot 5 : prendre en main une autre arme du sac (Interagir, 1 action).
    for (const s of me.inventory) {
      const item = s.itemId;
      if (!WEAPONS[item] || attacks.some((a) => a.weaponId === item)) continue;
      const w = weaponById(item);
      const blocked = wieldBlocker(world, me, item);
      if (blocked) continue;
      const held = me.held.includes(item);
      if (held && !strikeBlocker(world, me, item)) continue;
      // Lot 9 : tenue d'une main : bouton « Reprendre à deux mains » ci-dessous.
      if ((me.oneHanded ?? []).includes(item)) continue;
      add(
        'items',
        `Prendre : ${w.name} ◆`,
        noAction,
        () => this.act({ type: 'wield', creatureId: me.id, itemId: item }),
        held
          ? `Libère l’autre main pour tirer (range ce qu’elle tient) — Interagir, 1 action.`
          : `Interagir, 1 action : prendre ${w.name} en main${w.hands === 2 || w.hands === '1+' ? ' (range ce qui gêne)' : ''}.`,
      );
    }
    // Lot 9 : reprendre à deux mains l'arme dont on a lâché une main (Interagir).
    for (const item of me.oneHanded ?? []) {
      const w = weaponById(item);
      add(
        'items',
        `Deux mains : ${w.name} ◆`,
        noAction ?? (handsUsed(world, me, item) > 0 ? 'Il faut l’autre main libre' : undefined),
        () => this.act({ type: 'grip', creatureId: me.id, itemId: item, hands: 2 }),
        `Interagir, 1 action : reprendre ${w.name} à deux mains pour frapper avec.`,
      );
    }
    if (!summoned)
      add(
        'items',
        'Sac (I) ▸',
        undefined,
        () => (this.registry.get('panels') as GamePanels | undefined)?.toggleInventory(me.id),
        'Potions (2 actions), donner un objet à un allié au contact (1 action), ranger une arme.',
      );
    add('move', 'Marcher', noAction ?? prone, () => this.setMode({ kind: 'auto' }));
    add('move', 'Faire un pas', noAction ?? prone, () => this.setMode({ kind: 'step' }));
    // Lot 8, étape 2 : discrétion.
    const foes = this.state.creatures.filter(
      (o) => o.side !== me.side && o.mapId === me.mapId && !o.dead && !o.structure,
    );
    const unseenBySome = foes.some((o) => {
      const a = detectionOf(this.state, world, o, me);
      return a !== 'observed' && a !== 'concealed';
    });
    add(
      'move',
      'Être furtif',
      noAction ??
        prone ??
        (unseenBySome ? undefined : 'Il faut d’abord être caché ou non détecté (Se cacher)'),
      () => this.setMode({ kind: 'sneak' }),
      'Marcher à la moitié de sa Vitesse ; Discrétion contre la Perception de chaque ennemi dont vous êtes caché : réussite, non détecté.',
    );
    add(
      'move',
      'Se cacher',
      noAction,
      () => this.act({ type: 'hide', creatureId: me.id }),
      'Avec un abri (mur, muret, créneau) ou dans l’ombre : Discrétion contre la Perception de chaque ennemi ; réussite, caché.',
    );
    add(
      'actions',
      'Chercher',
      noAction,
      () => this.setMode({ kind: 'seek' }),
      'Perception contre la Discrétion de ce qui se cache à 15 ft d’une case en vue.',
    );
    add(
      'actions',
      'Se souvenir',
      noAction ?? (me.raging ? 'Pas d’action de concentration pendant la rage' : undefined),
      () => this.setMode({ kind: 'recall' }),
      'Résistances, faiblesses et immunités d’une créature en vue : Religion pour un mort-vivant, Société pour un humanoïde, Nature pour un animal… Réussite : tout le groupe le sait, pour toute la partie.',
    );
    // Lot 8, étape 3 : Escalader (palissade, mur, fenêtre, rebord).
    const climbable = climbOptions(this.state, world, me);
    add(
      'move',
      me.climb ? `Escalader (${me.climb.progressFeet}/${me.climb.neededFeet} ft)` : 'Escalader',
      noAction ??
        prone ??
        (climbable.length === 0
          ? canClimb(world, me)
            ? 'Rien à escalader ici (palissade, mur ou fenêtre à côté)'
            : 'Il faut des mains (ou une Vitesse d’escalade)'
          : undefined),
      () => this.setMode({ kind: 'climb' }),
      'Athlétisme contre le DD de la paroi : 5 ft par réussite. Pris au dépourvu pendant l’escalade.',
    );
    add(
      'move',
      'Sauter',
      noAction ??
        prone ??
        (leapTargets(this.state, world, me).length === 0 ? 'Aucune case d’arrivée' : undefined),
      () => this.setMode({ kind: 'leap' }),
      `Bond : ${leapFeet(me)} ft en ligne droite ; on peut sauter plus bas (chute au-delà de 5 ft), pas plus haut.`,
    );
    const melee = attacks.find((a) => weaponById(a.weaponId).kind === 'melee');
    if (t.abilities.suddenCharge && melee) {
      add(
        'actions',
        'Charge soudaine ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          prone ??
          (combat?.flourishUsed ? 'Une seule action de déluge par tour' : undefined),
        () => this.setMode({ kind: 'suddenCharge', weaponId: melee.weaponId }),
        'Deux actions Marcher, puis une Frappe au corps à corps.',
      );
    }
    if (t.shieldId) {
      add(
        'actions',
        'Lever le bouclier',
        noAction ??
          (me.shieldBroken ? 'Bouclier brisé' : me.shieldRaised ? 'Bouclier déjà levé' : undefined),
        () => this.act({ type: 'raiseShield', creatureId: me.id }),
      );
    }
    add(
      'actions',
      'Se mettre à l’abri',
      noAction ??
        (me.cover === 'taken'
          ? 'Déjà à l’abri'
          : !nextToCoverFeature(world, me)
            ? 'Il faut toucher un mur, une haie, un meuble ou un relief'
            : undefined),
      () => this.act({ type: 'takeCover', creatureId: me.id }),
    );
    // Lot 12 : porte du donjon à côté : l'ouvrir ou la fermer (Interagir, 1 action).
    const door = this.state.creatures.find(
      (d) =>
        d.structure === 'door' &&
        !d.dead &&
        d.mapId === me.mapId &&
        Math.max(Math.abs(d.pos.x - me.pos.x), Math.abs(d.pos.y - me.pos.y)) === 1,
    );
    if (door) {
      const inDoorway =
        door.doorOpen &&
        this.state.creatures.some(
          (o) => !o.dead && o.id !== door.id && o.mapId === door.mapId && samePos(o.pos, door.pos),
        );
      add(
        'actions',
        door.doorOpen ? 'Fermer la porte' : 'Ouvrir la porte',
        noAction ??
          (!canOpenDoors(world, me)
            ? 'Il faut des mains'
            : inDoorway
              ? 'Quelqu’un se tient dans l’embrasure'
              : undefined),
        () => this.act({ type: 'door', creatureId: me.id, doorId: door.id }),
        'Interagir (1 action, manipulation : peut provoquer une Frappe réactive). Fermée, la porte arrête le passage, la vue et les tirs ; on ne peut pas la briser.',
      );
    }
    // Étape D : baliste voisine (tirer, recharger) et échelle à renverser.
    const ballista = summoned ? undefined : ballistaInReach(this.state, me);
    if (ballista) {
      const hands = canOpenDoors(world, me) ? undefined : 'Il faut des mains';
      if (ballistaLoaded(ballista))
        add(
          'actions',
          'Tirer à la baliste',
          noAction ??
            hands ??
            ((combat?.actionsLeft ?? 0) < 2 ? '2 actions nécessaires' : undefined),
          () => this.setMode({ kind: 'ballista', ballistaId: ballista.id }),
          '2 actions. Portée 120 ft, 3d8 + 4 perforants ; critique : double, et repoussé de 10 ft. À recharger ensuite.',
        );
      else
        add(
          'actions',
          'Recharger la baliste',
          noAction ?? hands,
          () => this.act({ type: 'reloadBallista', creatureId: me.id, ballistaId: ballista.id }),
          'Interagir (1 action, manipulation).',
        );
    }
    const ladder = summoned || me.side !== 'party' ? undefined : ladderInReach(this.state, me);
    if (ladder)
      add(
        'actions',
        'Renverser l’échelle',
        noAction ?? (canOpenDoors(world, me) ? undefined : 'Il faut des mains'),
        () => this.act({ type: 'dropLadder', creatureId: me.id, structureId: ladder.id }),
        'Interagir (1 action, manipulation). Qui grimpe à cette échelle tombe.',
      );
    // Carte des ponts : couper le pont dont on tient la tête.
    if (!summoned && this.state.survival)
      for (const b of survivalMapOf(this.state).bridges) {
        const near = b.cells.some(
          ([x, y]) => Math.max(Math.abs(me.pos.x - x), Math.abs(me.pos.y - y)) <= 2,
        );
        if (!near || !survivalMapOf(this.state).walls(me.pos)) continue;
        add(
          'actions',
          `Couper le ${b.name}`,
          noAction ??
            (!canOpenDoors(world, me)
              ? 'Il faut des mains'
              : ((combat?.actionsLeft ?? 0) < 2
                  ? '2 actions nécessaires'
                  : cutBridgeProblem({ s: this.state, world }, me, b.id)) || undefined),
          () => this.act({ type: 'cutBridge', creatureId: me.id, bridgeId: b.id }),
          'Interagir (2 actions). Le pont tombe jusqu’à la fin de la vague. Ceux qui sont dessus, alliés compris, font un jet de Réflexes DD 20 ou tombent de 60 ft (30 dégâts). On ne coupe pas le dernier pont.',
        );
      }
    if (!summoned)
      add(
        'actions',
        'Démoraliser',
        noAction ?? (me.raging ? 'Pas d’action de concentration en rage' : undefined),
        () => this.setMode({ kind: 'demoralize' }),
      );
    // Lot 9 : manœuvres d'Athlétisme (Player Core p. 234-236) et Feinter (p. 239).
    // Lot 9 : Retarder, au début du tour seulement (Player Core p. 416).
    if (!summoned && !combat?.minion)
      add(
        'actions',
        'Retarder',
        combat?.turnFresh === false ? 'Seulement au début du tour, avant toute action' : undefined,
        () => this.setMode({ kind: 'delay' }),
        'Quitter l’ordre d’initiative et jouer plus tard : cliquez ensuite la créature après laquelle agir (carte ou barre d’initiative). Plus de réaction d’ici là ; vos dégâts persistants ont lieu tout de suite.',
      );
    if (!summoned) {
      const drop = (me.dropped ?? []).find((d) => withinReach(me.pos, d.pos));
      if (drop)
        add('items', `Ramasser ${weaponById(drop.itemId).name}`, noAction, () =>
          this.act({ type: 'pickUp', creatureId: me.id, itemId: drop.itemId }),
        );
    }
    if (t.abilities.rage) {
      add('actions', 'Rage', noAction ?? (me.raging ? 'Déjà en rage' : undefined), () =>
        this.act({ type: 'rage', creatureId: me.id }),
      );
    }
    if (t.abilities.huntPrey) {
      add('actions', 'Chasser une proie', noAction, () => this.setMode({ kind: 'huntPrey' }));
    }
    const ranged = attacks.find((a) => weaponById(a.weaponId).kind === 'ranged');
    if (t.abilities.huntedShot && ranged) {
      const prey = me.preyId ? this.creature(me.preyId) : undefined;
      add(
        'actions',
        'Tir du chasseur',
        noAction ??
          (combat?.flourishUsed ? 'Une seule action de déluge par tour' : undefined) ??
          (!prey || prey.dead ? 'Il faut d’abord Chasser une proie' : undefined),
        () => this.act({ type: 'huntedShot', creatureId: me.id, weaponId: ranged.weaponId }),
        'Deux Frappes à distance contre la proie (attaques multiples normales).',
      );
    }
    // Lot 10, étape 4 : objets portés à activer (une fois par combat).
    for (const w of wornOf(me)) {
      if (!w.activation) continue;
      const cost = w.activation.actions;
      const why =
        (left < cost ? `Il faut ${cost} action${cost > 1 ? 's' : ''}` : undefined) ??
        ((me.itemUses ?? []).includes(w.id) ? 'Déjà utilisé pendant ce combat' : undefined);
      add(
        'items',
        `${w.activation.label} ${'◆'.repeat(cost)}`,
        why,
        () =>
          w.id === 'bracelet-vitesse'
            ? this.act({ type: 'activateItem', creatureId: me.id, itemId: w.id })
            : this.setMode({ kind: 'item', itemId: w.id }),
        `${w.name} — ${w.summary}`,
      );
    }
    if (t.abilities.battleMedicine) {
      add(
        'actions',
        'Médecine de guerre',
        noAction,
        () => this.setMode({ kind: 'battleMedicine' }),
        'Médecine contre DD 15 : 2d8 PV (4d8 sur un critique), une fois par jour et par blessé.',
      );
    }
    if (me.bless) {
      add(
        'actions',
        'Maintenir Bénédiction',
        noAction ??
          (me.bless.sustainedRound >= (combat?.round ?? 0)
            ? 'Déjà lancée ou maintenue ce round-ci'
            : undefined),
        () => this.act({ type: 'sustain', creatureId: me.id, spellId: 'bless' }),
        '+10 ft de rayon.',
      );
    }
    // Lot 7 : maintenir une convocation : la créature agit (2 actions).
    for (const m of summonsOf(this.state, me.id)) {
      const s = m.summon;
      if (!s) continue;
      add(
        'actions',
        `Maintenir : ${m.name} ◆`,
        noAction ??
          (s.sustainedRound >= (combat?.round ?? 0)
            ? 'Déjà lancée ou maintenue ce round-ci'
            : (combat?.round ?? 0) >= s.endsRound
              ? 'Durée maximale atteinte (1 minute)'
              : undefined),
        () => this.act({ type: 'sustain', creatureId: me.id, spellId: s.spellId, summonId: m.id }),
        `${m.name} agit aussitôt (2 actions). Sans Maintenir ce round-ci, elle disparaît à la fin du tour.`,
      );
    }
    return list;
  }

  /** Lot 9 : manœuvres d'Athlétisme (Player Core p. 234-236) et Feinter (p. 239). */
  private maneuverButtons(me: Creature): ActionButton[] {
    if (me.summon) return [];
    const left = this.state.combat?.actionsLeft ?? 0;
    const noAction = left < 1 ? 'Plus d’action ce tour-ci' : undefined;
    const world = this.session.world;
    const t = templateOf(world, me);
    const list: ActionButton[] = [];
    // Lot 9 : Lâcher une main (action libre) d'une arme à deux mains, pour en avoir une libre.
    for (const item of me.held) {
      if (!WEAPONS[item] || weaponById(item).hands !== 2) continue;
      if ((me.oneHanded ?? []).includes(item)) continue;
      list.push({
        tab: 'maneuvers',
        label: `Lâcher une main : ${weaponById(item).name}`,
        enabled: true,
        tip: `Action libre : vous gardez ${weaponById(item).name} d’une main et en libérez une pour les manœuvres. Pour frapper avec, il faudra la reprendre à deux mains (1 action).`,
        run: () => this.act({ type: 'grip', creatureId: me.id, itemId: item, hands: 1 }),
      });
    }
    const tips: Record<ManeuverKind, string> = {
      trip: 'Athlétisme contre le DD de Réflexes. Réussite : à terre ; critique : à terre et 1d6 contondants ; échec critique : vous tombez. Une main libre ou une arme « croc-en-jambe ».',
      grapple:
        'Athlétisme contre le DD de Vigueur. Réussite : empoigné ; critique : entravé ; jusqu’à la fin de votre prochain tour, tant que vous ne bougez pas. Une main libre.',
      shove:
        'Athlétisme contre le DD de Vigueur. Réussite : repoussé de 5 ft (critique : 10 ft), vous le suivez ; échec critique : vous tombez. Une main libre ou une arme « pousser ».',
      disarm:
        'Athlétisme contre le DD de Réflexes (entraîné seulement). Réussite : −2 avec son arme jusqu’au début de son tour ; critique : il la lâche à ses pieds.',
    };
    for (const kind of ['trip', 'grapple', 'shove', 'disarm'] as const) {
      const why =
        noAction ??
        (kind === 'disarm' && t.athletics === undefined
          ? 'Il faut être entraîné en Athlétisme'
          : undefined) ??
        (!hasFreeHand(world, me) && !maneuverWeapon(world, me, kind)
          ? 'Il faut une main libre (ou une arme dotée de ce trait)'
          : undefined);
      list.push({
        tab: 'maneuvers',
        label: MANEUVER_LABELS[kind],
        enabled: !why,
        ...(why ? { why } : {}),
        tip: tips[kind],
        run: () => this.setMode({ kind: 'maneuver', maneuver: kind }),
      });
    }
    const feintWhy =
      noAction ??
      (t.skills?.deception === undefined ? 'Il faut être entraîné en Duperie' : undefined);
    list.push({
      tab: 'maneuvers',
      label: 'Feinter',
      enabled: !feintWhy,
      ...(feintWhy ? { why: feintWhy } : {}),
      tip: 'Duperie contre le DD de Perception. Réussite : pris au dépourvu contre votre prochaine attaque au corps à corps ce tour-ci ; critique : contre toutes jusqu’à la fin de votre prochain tour.',
      run: () => this.setMode({ kind: 'feint' }),
    });
    return list;
  }

  private modeLabel(): string {
    switch (this.mode.kind) {
      case 'auto':
        return 'Clic sur une case : Marcher · clic sur un ennemi : Frapper';
      case 'breath':
        return 'Souffle : visez une direction (cône de 15 ft, alliés compris ; Échap pour annuler)';
      case 'strike':
        return this.mode.thrown
          ? `Lancer ${weaponById(this.mode.weaponId).name} : cliquez sur une créature (Échap pour annuler)`
          : `Frapper avec ${weaponById(this.mode.weaponId).name} : cliquez sur une créature (alliés compris) ou une case vide (Échap pour annuler)`;
      case 'step':
        return 'Faire un pas : cliquez sur une case voisine (Échap pour annuler)';
      case 'sneak':
        return 'Être furtif : cliquez sur une case à la moitié de votre Vitesse (Échap pour annuler)';
      case 'climb':
        return 'Escalader : cliquez sur une case en surbrillance (Échap pour annuler)';
      case 'seek':
        return 'Chercher : cliquez sur une case en vue (15 ft autour ; Échap pour annuler)';
      case 'ballista':
        return 'Baliste : cliquez sur un ennemi à 120 ft ou moins (Échap pour annuler)';
      case 'demoralize':
        return 'Démoraliser : cliquez sur un ennemi à 30 ft ou moins (Échap pour annuler)';
      case 'maneuver':
        return `${MANEUVER_LABELS[this.mode.maneuver]} : cliquez sur un ennemi au contact (Échap pour annuler)`;
      case 'feint':
        return 'Feinter : cliquez sur un ennemi au contact (Échap pour annuler)';
      case 'recall':
        return 'Se souvenir : cliquez sur un ennemi en vue, ou sur son portrait (Échap pour annuler)';
      case 'delay':
        return 'Retarder : cliquez la créature après laquelle jouer, sur la carte ou dans la barre d’initiative (Échap pour annuler)';
      case 'huntPrey':
        return 'Chasser une proie : cliquez sur une créature (Échap pour annuler)';
      case 'leap':
        return 'Sauter : cliquez sur une case en surbrillance (Échap pour annuler)';
      case 'suddenCharge':
        return 'Charge soudaine : cliquez sur un ennemi à deux actions Marcher ou moins (Échap pour annuler)';
      case 'battleMedicine':
        return 'Médecine de guerre : cliquez sur un allié au contact, ou sur vous (Échap pour annuler)';
      case 'item':
        return this.mode.itemId === 'gants-guerisseur'
          ? 'Toucher guérisseur : cliquez sur un allié au contact (Échap pour annuler)'
          : 'Masque de démon : cliquez sur une créature à 30 ft (Échap pour annuler)';
      case 'spell': {
        const spell = spellById(this.mode.spellId);
        if (spell.targeting === 'summon')
          return `${spell.name} : cliquez sur une case libre à 30 ft (Échap pour annuler)`;
        const what =
          spell.targeting === 'cone'
            ? 'visez une direction'
            : spell.targeting === 'point'
              ? 'cliquez sur une case (un allié qui s’y tient porte la lumière)'
              : spell.targeting === 'line'
                ? 'visez une direction (ligne)'
                : spell.targeting === 'burst'
                  ? `visez une case (explosion de ${spell.areaFeet ?? 20} ft autour de son coin)`
                  : spell.targeting === 'mySummon'
                    ? 'cliquez sur une de vos créatures convoquées'
                    : spell.targeting === 'burst2x2'
                      ? 'visez une case (la zone couvre 4 cases)'
                      : spell.targeting === 'emanation' ||
                          (spell.id === 'heal' && this.mode.actions === 3)
                        ? 'cliquez pour confirmer la zone'
                        : spell.targeting === 'ally' || spell.targeting === 'dying'
                          ? 'cliquez sur un allié'
                          : this.mode.picks.length > 0
                            ? 'cliquez une 2e cible, ou la même pour une seule'
                            : 'cliquez sur une créature (alliés compris)';
        return `${spell.name} : ${what} (Échap pour annuler)`;
      }
    }
  }

  private refresh(): void {
    const { width, height } = this.scale;
    const combat = this.state.combat;
    this.initiative.removeAll(true);
    this.actionBar.removeAll(true);
    this.buttons = [];
    this.buttonX = [];

    this.barHeight = 0;
    const hudRects: { x: number; y: number; w: number; h: number }[] = [];
    if (combat && combat.activeId !== this.lastActiveId) {
      this.lastActiveId = combat.activeId;
      this.popover = null;
      this.page = 0;
      this.tab = this.tabByCreature.get(combat.activeId) ?? 'actions';
    }
    // L'aide (deux lignes en haut à gauche) se masque en combat : l'initiative monte tout en haut.
    const helpShown = this.registry.get('helpVisible') === true;
    const initY = helpShown ? INITIATIVE_Y_HELP : INITIATIVE_Y;
    this.initiative.setPosition(0, initY);
    if (combat) {
      this.drawInitiative(combat, width);

      // Actions restantes (C4) et barre d'actions (C5) : onglets et une seule rangée de boutons.
      const me = this.activeMember();
      const active = this.creature(combat.activeId);
      const items: Phaser.GameObjects.GameObject[] = [];
      this.barHeight = ACTION_BAR_H;
      if (combat.outcome === 'defeat' || !me) {
        items.push(
          this.add.text(16, 18, combat.outcome === 'defeat' ? 'Défaite' : this.turnLabel(active), {
            ...FONT,
            fontSize: '17px',
            color: combat.outcome === 'defeat' ? '#ff8a80' : '#ffb3ab',
          }),
        );
      } else {
        const aiming = this.mode.kind !== 'auto';
        this.barHeight = aiming ? ACTION_BAR_H : TABBED_BAR_H;
        items.push(...this.drawSelf(me, combat));
        if (aiming) items.push(...this.drawAimBanner(me, width));
        else items.push(...this.drawTabsAndButtons(me, width));
        const end = this.textButton(
          width - 16,
          aiming ? 5 : 40,
          me.summon ? 'Rendre la main\n(Entrée)' : 'Fin du tour\n(Entrée)',
          'primary',
          () => this.endTurn(),
        );
        items.push(...end);
      }
      const barY = height - UI_BAR_HEIGHT - this.barHeight;
      const bg = new SkinPanel(this, 'wood', false).place(0, 0, width, this.barHeight);
      const edge = this.add.rectangle(0, 0, width, 2, 0xb98d45).setOrigin(0, 0);
      this.actionBar.setPosition(0, barY);
      this.actionBar.add([...bg.parts, edge, ...items]);
      // Petit menu au-dessus du bouton (rang, actions, créature).
      if (this.popover && me && this.mode.kind === 'auto') {
        const r = this.drawPopover(this.popover, barY, width);
        hudRects.push(r);
      }
    }
    this.registry.set('hudRects', hudRects);
    this.registry.set('hudBarHeight', this.barHeight);

    // Journal (C9, C15).
    const showLog = combat ? this.logOpen : this.logOpenExplore;
    this.logPanel.setVisible(showLog);
    if (showLog) {
      const panel = document.querySelector('.net-panel')?.getBoundingClientRect();
      const top = Math.max(
        combat ? initY + INITIATIVE_H + 10 : 52,
        panel ? Math.ceil(panel.bottom) + 8 : 0,
      );
      const bottom = height - UI_BAR_HEIGHT - this.barHeight - 8;
      const lines = this.state.log
        .slice(-LOG_LINES)
        .map((l) => this.maskHidden(l.kind === 'turn' ? `▸ ${l.text}` : l.text));
      this.logPanel.setPosition(width - LOG_W - 8, top);
      this.logBg.place(0, 0, LOG_W, Math.max(80, bottom - top));
      this.logText.setText([`Journal (J) — graine ${this.state.seed}`, ...lines].join('\n'));
      // On n'affiche que la fin si le texte déborde.
      while (this.logText.height > bottom - top - 28 && this.logText.text.includes('\n')) {
        const t = this.logText.text.split('\n');
        t.splice(1, 1);
        this.logText.setText(t.join('\n'));
      }
    }

    // Infobulle : en bas à droite, au-dessus des barres (le petit menu est à gauche).
    this.tooltip
      .setPosition(width - 12, height - UI_BAR_HEIGHT - this.barHeight - 12)
      .setOrigin(1, 1)
      .setWordWrapWidth(Math.min(460, width * 0.4));
    this.banner.setPosition(width / 2, height * 0.3);
    this.endPanel.setPosition(width / 2, height * 0.42);
    this.sheet.setPosition(12, combat ? initY + INITIATIVE_H + 10 : 70);
    if (this.sheet.visible && this.sheetId) this.fillSheet(this.sheetId);
  }

  /** Barre d'initiative (C3), compacte : nom, PV (ou état), barre de vie. */
  private drawInitiative(combat: NonNullable<GameState['combat']>, width: number): void {
    // Les ennemis morts en sortent ; les créatures convoquées suivent leur lanceur (lot 7).
    const ids = combat.order
      .filter((id) => !(this.creature(id)?.dead && this.creature(id)?.side === 'enemy'))
      .flatMap((id) => [id, ...summonsOf(this.state, id).map((c) => c.id)]);
    // En ligne, le cadre de la partie occupe le coin en haut à droite ; sinon, le nom de la carte.
    const reserved = this.session.online ? NET_PANEL_W : 210;
    const cardW = Math.max(
      44,
      Math.min(74, Math.floor((width - 160 - reserved) / Math.max(1, ids.length)) - 4),
    );
    const gap = 4;
    const h = INITIATIVE_H;
    const x0 = Math.round((width - reserved) / 2 - (ids.length * (cardW + gap)) / 2);
    this.initiative.add(
      this.add
        .text(x0 - 10, 14, `Round ${combat.round}`, {
          fontFamily: FONT_TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f3d68c',
        })
        .setOrigin(1, 0),
    );
    ids.forEach((id, i) => {
      const c = this.creature(id);
      if (!c) return;
      const active = id === combat.activeId;
      const x = x0 + i * (cardW + gap);
      if (this.hidden.has(id)) {
        // Lot 8 : hors de vue : on sait seulement que quelque chose joue à ce rang.
        const box = this.add
          .rectangle(x, 0, cardW, h, 0x2b241c, 0.95)
          .setOrigin(0, 0)
          .setStrokeStyle(active ? 3 : 1, active ? 0xffe9ae : 0x6b5330);
        const q = this.add
          .text(x + cardW / 2, 28, '?', { ...FONT, fontSize: '19px', color: '#8a929c' })
          .setOrigin(0.5, 0);
        box.setInteractive({ useHandCursor: this.mode.kind === 'delay' });
        box.on('pointerdown', () => this.delayAfter(id));
        box.on('pointerover', () =>
          this.tooltip
            .setVisible(true)
            .setText(
              this.mode.kind === 'delay'
                ? 'Jouer après cette créature, que vous ne voyez pas.'
                : 'Quelque chose que vous ne voyez pas joue à ce rang.',
            ),
        );
        box.on('pointerout', () => this.tooltip.setVisible(false));
        this.initiative.add([box, q]);
        return;
      }
      const color = c.side === 'enemy' ? 0x5a1f1c : 0x2b2018;
      const box = this.add
        .rectangle(x, 0, cardW, h, color, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(active ? 3 : 1, active ? 0xffe9ae : 0x6b5330);
      // Habillage : portrait peint, texte sur un bandeau sombre en bas de la carte.
      const art = portraitOf(this, c, this.state.survival?.hero?.ancestry);
      const face = art ? [addPortrait(this, art, x + 1, 1, cardW - 2, h - 36)] : [];
      if (c.dead) for (const f of face) f.setTint(0x555555);
      const strip = this.add
        .rectangle(x + 1, h - 37, cardW - 2, 36, 0x15100c, 0.72)
        .setOrigin(0, 0);
      // Initiale et numéro (« G1 » pour Gobelin 1, « O2 » pour Orque bagarreur 2…).
      const num = c.name.match(/(\d+)$/)?.[1] ?? '';
      const short =
        c.side === 'enemy' ? `${c.name.charAt(0)}${num}` : c.npcAlly ? `Ga${num}` : c.name;
      const name = this.add
        .text(x + cardW / 2, h - 35, cardW < 70 ? short : fitName(c.name, cardW), {
          ...FONT,
          fontSize: '12px',
          color: c.side === 'enemy' ? '#ffb3ab' : c.npcAlly ? '#b9c8dc' : nameColor(c.id),
        })
        .setOrigin(0.5, 0);
      const delayed = (combat.delayed ?? []).some((d) => d.id === id);
      const flag = delayed
        ? 'Retarde'
        : c.dying > 0
          ? `Mourant ${c.dying}`
          : c.asleep
            ? 'Endormi'
            : c.prone
              ? 'À terre'
              : '';
      const max = maxHpOf(this.session.world, c);
      const hp = this.add
        .text(
          x + cardW / 2,
          h - 21,
          c.dead ? 'Mort' : flag || `${c.hp}/${max}${cardW < 60 ? '' : ' PV'}`,
          { ...FONT, fontSize: '12px', color: flag ? '#ff8a80' : '#ffffff' },
        )
        .setOrigin(0.5, 0);
      const ratio = Math.max(0, c.hp / max);
      const bar = this.add
        .rectangle(
          x + 4,
          h - 6,
          (cardW - 8) * ratio,
          3,
          ratio > 0.5 ? 0x4fcf5a : ratio > 0.25 ? 0xe8c23a : 0xe0453a,
        )
        .setOrigin(0, 0);
      // Le portrait vaut la créature : survolé, elle clignote sur la carte ; cliqué, on la vise.
      box.setInteractive({ useHandCursor: true }).on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.rightButtonDown()) this.openSheet(c.id);
        else this.game.events.emit('card-click', c.id);
      });
      box.on('pointerover', () =>
        this.hoverCard({
          id: c.id,
          text: `${c.name} — initiative ${combat.initiative[id] ?? '?'}${flag ? ` · ${flag}` : ''}\nClic : viser, ou centrer la vue · Clic droit : fiche`,
        }),
      );
      box.on('pointerout', () => this.hoverCard(null));
      if (delayed) for (const o of [...face, name, hp, bar]) o.setAlpha(0.55);
      this.initiative.add([box, ...face, strip, name, hp, bar]);
    });
  }

  private hoverCard(card: { id: string; text: string } | null): void {
    this.card = card;
    this.tooltip.setVisible(!!card).setText(card?.text ?? '');
    this.game.events.emit('card-hover', card?.id ?? null);
  }

  /** Lot 9 : Retarder : la carte choisie est la créature après laquelle jouer. */
  private delayAfter(id: string): boolean {
    const me = this.activeMember();
    if (this.mode.kind !== 'delay' || !me) return false;
    this.act({ type: 'delay', creatureId: me.id, afterId: id });
    this.setMode({ kind: 'auto' });
    return true;
  }

  /** Losanges d'actions, réaction, nom et états du personnage actif. */
  private drawSelf(
    me: Creature,
    combat: NonNullable<GameState['combat']>,
  ): Phaser.GameObjects.GameObject[] {
    const pips = this.add.graphics();
    for (let i = 0; i < 3; i++) {
      const cx = 22 + i * 22;
      const cy = 18;
      pips.fillStyle(i < combat.actionsLeft ? 0xe2b857 : 0x6b5330, 1);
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
    // Lot 7 : un sbire n'a pas de réaction.
    if (!me.summon)
      pips
        .fillStyle(combat.reactionAvailable[me.id] ? 0x5fe3ff : 0x6b5330, 1)
        .fillCircle(94, 18, 7);
    const who = this.add.text(14, 31, me.name, {
      ...FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color: nameColor(me.id),
    });
    const status = this.add.text(14, 46, statusText(me), {
      ...FONT,
      fontSize: '11px',
      color: '#d9ccb0',
      wordWrap: { width: 104 },
      maxLines: 2,
    });
    return [pips, who, status];
  }

  /** Bandeau de visée (refonte A) : ce qu'on vise, la zone, le DD ; Annuler. */
  private drawAimBanner(me: Creature, width: number): Phaser.GameObjects.GameObject[] {
    let what = this.modeLabel()
      .replace(/\s*\(Échap pour annuler\)/, '')
      .replace(/ ; Échap pour annuler\)/, ')');
    if (this.mode.kind === 'spell') {
      const m = this.mode;
      const spell = spellById(m.spellId);
      const rank = m.rank !== undefined && spell.rank > 0 ? ` · rang ${m.rank}` : '';
      const head = `${spell.name} ${'◆'.repeat(m.actions)}${rank}`;
      what = `${head} — ${this.spellDetails(me, m.spellId, m.rank)} — ${what.replace(`${spell.name} : `, '')}`;
    }
    const cancel = this.textButton(width - 150, 5, 'Annuler\n(Échap · clic droit)', 'danger', () =>
      this.cancel(),
    );
    const cancelW = 130;
    const text = this.add.text(BUTTONS_X, 12, `◎ ${what}`, {
      ...FONT,
      fontSize: '15px',
      color: '#f3d68c',
      backgroundColor: 'rgba(0,0,0,0)',
      padding: { x: 10, y: 6 },
      wordWrap: { width: Math.max(200, width - BUTTONS_X - 180 - cancelW) },
      maxLines: 2,
    });
    return [text, ...cancel];
  }

  /** Onglets, puis une rangée de boutons (pages : touche 0 ou ◂ ▸). */
  private drawTabsAndButtons(me: Creature, width: number): Phaser.GameObjects.GameObject[] {
    const items: Phaser.GameObjects.GameObject[] = [];
    const all = this.allButtons(me);
    const tabs = TAB_ORDER.filter((t) => all.some((b) => b.tab === t));
    if (!tabs.includes(this.tab)) this.tab = tabs[0] ?? 'actions';
    let tx = BUTTONS_X;
    for (const tab of tabs) {
      const on = tab === this.tab;
      const label = this.add.text(tx + 11, 7, TAB_LABELS[tab], {
        ...FONT,
        fontSize: '13px',
        fontStyle: on ? 'bold' : 'normal',
        color: on ? '#1a1008' : '#d9ccb0',
      });
      const w = label.width + 22;
      const back = buttonBack(this, tx, 5, w, 22, on ? 'primary' : 'plain');
      const zone = this.add
        .zone(tx, 5, w, 22)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => this.setTab(tab));
      items.push(back, label, zone);
      tx += w + 4;
    }
    items.push(
      this.add.text(tx + 8, 9, 'Tab : onglet · 1–9 : action · survol : détails', {
        ...FONT,
        fontSize: '12px',
        color: '#94866b',
      }),
    );

    // Pages d'une rangée de tuiles, jusqu'à la place du bouton « Fin du tour ».
    const list = all.filter((b) => b.tab === this.tab);
    const right = width - 190;
    const pages: ActionButton[][] = [[]];
    let x = BUTTONS_X;
    let group: ActionButton | undefined;
    for (const b of list) {
      const w = b.header ? GROUP_W : TILE_W;
      if (b.header) group = b;
      // Un titre de groupe ne reste pas seul en fin de page ; il est rappelé sur la suivante.
      if (x + w + (b.header ? TILE_W : 0) > right && x > BUTTONS_X) {
        pages.push([]);
        x = BUTTONS_X;
        if (group && !b.header) {
          pages[pages.length - 1]?.push(group);
          x += GROUP_W;
        }
      }
      pages[pages.length - 1]?.push(b);
      x += w;
    }
    this.pageCount = pages.length;
    if (this.page >= pages.length) this.page = 0;
    x = BUTTONS_X;
    for (const b of pages[this.page] ?? []) {
      if (b.header) {
        const h = this.add
          .text(x + GROUP_W / 2 - 2, TILE_Y + ICON / 2, b.label.replace(/ ([●○]+)$/, '\n$1'), {
            ...FONT,
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#f3d68c',
            align: 'center',
            wordWrap: { width: GROUP_W - 6 },
          })
          .setOrigin(0.5);
        items.push(h);
        x += GROUP_W;
        continue;
      }
      items.push(...this.drawTile(b, x));
      x += TILE_W;
    }
    if (pages.length > 1)
      items.push(
        ...this.textButton(
          width - 16,
          5,
          `Page ${this.page + 1}/${pages.length} ▸ (0)`,
          'plain',
          () => this.nextPage(),
          22,
        ),
      );
    return items;
  }

  /** Tuile d'une action : icône, touche, coût en losanges, nombre restant, nom sur deux lignes. */
  private drawTile(b: ActionButton, x: number): Phaser.GameObjects.GameObject[] {
    const i = this.buttons.length;
    this.buttons.push(b);
    this.buttonX.push(x);
    const usable = b.enabled && !this.busy;
    const popped = this.popover !== null && Math.abs(this.popover.x - x) < 1;
    const cx = x + TILE_W / 2;
    const left = cx - ICON / 2;
    const cost = b.label.match(/◆+/)?.[0].length ?? 0;
    const count = b.label.match(/×(\d+)/)?.[1];
    const name = b.label
      .replace(/\s*◆+/g, '')
      .replace(/\s*×\d+/, '')
      .replace(/\s*(▸|\(I\))/g, '')
      .trim();
    const icon = this.add
      .image(cx, TILE_Y + ICON / 2, iconKey(this, b.label, b.icon))
      .setDisplaySize(ICON, ICON);
    if (!usable) icon.setTint(0x5a5550).setAlpha(0.75);
    const rim = this.add.graphics();
    const edge = (color: number, w: number): void => {
      rim.clear();
      rim.lineStyle(4, 0x0b0704, 1).strokeRect(left - 1, TILE_Y - 1, ICON + 2, ICON + 2);
      rim.lineStyle(w, color, 1).strokeRect(left - 1, TILE_Y - 1, ICON + 2, ICON + 2);
    };
    const calm = popped ? 0xffe9ae : usable ? 0xb98d45 : 0x4a3a24;
    edge(calm, popped ? 3 : 1.5);
    const out: Phaser.GameObjects.GameObject[] = [icon, rim];
    if (cost > 0) {
      const g = this.add.graphics();
      for (let k = 0; k < cost; k++) {
        const px = left + ICON - 6 - k * 9;
        const py = TILE_Y + 6;
        const diamond = (r: number): { x: number; y: number }[] => [
          { x: px, y: py - r },
          { x: px + r, y: py },
          { x: px, y: py + r },
          { x: px - r, y: py },
        ];
        g.fillStyle(0x0b0704, 1).fillPoints(diamond(6), true);
        g.fillStyle(usable ? 0xffd87a : 0x8a7a5a, 1).fillPoints(diamond(4), true);
      }
      out.push(g);
    }
    const small = { ...FONT, fontStyle: 'bold', stroke: '#0b0704', strokeThickness: 4 };
    if (i < 9)
      out.push(
        this.add.text(left + 1, TILE_Y - 3, `${i + 1}`, {
          ...small,
          fontSize: '13px',
          color: '#f3e6c8',
        }),
      );
    if (count)
      out.push(
        this.add
          .text(left + ICON - 1, TILE_Y + ICON + 1, `×${count}`, {
            ...small,
            fontSize: '13px',
            color: '#f3d68c',
          })
          .setOrigin(1, 1),
      );
    out.push(
      this.add
        .text(cx, TILE_Y + ICON + 3, name, {
          ...FONT,
          fontSize: '12px',
          color: usable ? '#ecdfc4' : '#94866b',
          align: 'center',
          lineSpacing: -4,
          wordWrap: { width: TILE_W - 2 },
          maxLines: 2,
        })
        .setOrigin(0.5, 0),
    );
    const zone = this.add
      .zone(x, TILE_Y - 2, TILE_W, ICON + 32)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: b.enabled });
    zone.on('pointerdown', () => this.press(i));
    zone.on('pointerover', () => {
      if (usable) edge(0xffe9ae, 2.5);
      const head = b.tip?.startsWith(name) ? undefined : b.label;
      const lines = [head, b.tip, b.why ? `Impossible : ${b.why}` : undefined].filter(Boolean);
      this.tooltip.setVisible(true).setText(lines.join('\n'));
    });
    zone.on('pointerout', () => {
      edge(calm, popped ? 3 : 1.5);
      this.tooltip.setVisible(false);
    });
    out.push(zone);
    return out;
  }

  /** Bouton à texte calé à droite sur `x`. */
  private textButton(
    x: number,
    y: number,
    label: string,
    kind: 'plain' | 'primary' | 'danger',
    run: () => void,
    height = 0,
  ): Phaser.GameObjects.GameObject[] {
    const t = this.add
      .text(0, 0, label, {
        ...FONT,
        fontSize: height ? '13px' : '15px',
        fontStyle: 'bold',
        align: 'center',
        color: kind === 'primary' ? '#1a1008' : '#f3e6c8',
      })
      .setOrigin(0.5);
    const w = t.width + 24;
    const h = height || t.height + 10;
    t.setPosition(x - w / 2, y + h / 2);
    const back = buttonBack(this, x - w, y, w, h, kind);
    const zone = this.add
      .zone(x - w, y, w, h)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    zone.on('pointerdown', run);
    return [back, t, zone];
  }

  /** Petit menu au-dessus d'un bouton (BG3) ; renvoie sa zone (les clics n'y vont pas au monde). */
  private drawPopover(
    pop: Popover,
    barY: number,
    width: number,
  ): { x: number; y: number; w: number; h: number } {
    const rowH = 28;
    const texts = pop.items.map((b, i) =>
      this.add
        .text(0, 0, `${i < 9 ? `${i + 1} · ` : ''}${b.label}`, {
          ...FONT,
          fontSize: '14px',
          color: b.enabled && !this.busy ? '#ffffff' : '#94866b',
          padding: { x: 10, y: 6 },
        })
        .setInteractive({ useHandCursor: b.enabled }),
    );
    const title = this.add.text(0, 0, pop.title, {
      ...FONT,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#f3d68c',
      padding: { x: 10, y: 6 },
    });
    const w = Math.max(title.width, ...texts.map((t) => t.width)) + 4;
    const h = 26 + texts.length * rowH + 6;
    const x = Math.max(8, Math.min(pop.x, width - w - 8));
    const y = barY - h - 4;
    const bg = this.add
      .rectangle(x, y, w, h, 0x1c140e, 0.98)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0xb98d45);
    title.setPosition(x, y);
    const objs: Phaser.GameObjects.GameObject[] = [bg, title];
    texts.forEach((t, i) => {
      const b = pop.items[i];
      t.setPosition(x + 2, y + 26 + i * rowH);
      t.on('pointerdown', () => this.press(i));
      t.on('pointerover', () => {
        t.setBackgroundColor('#5a4426');
        const lines = [b?.tip, b?.why ? `Impossible : ${b.why}` : undefined].filter(Boolean);
        this.tooltip.setVisible(lines.length > 0).setText(lines.join('\n'));
      });
      t.on('pointerout', () => {
        t.setBackgroundColor('rgba(0,0,0,0)');
        this.tooltip.setVisible(false);
      });
      objs.push(t);
    });
    // Le petit menu appartient à la barre d'actions : il disparaît avec elle.
    for (const o of objs) {
      const go = o as Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject;
      go.y -= barY;
    }
    this.actionBar.add(objs);
    return { x, y, w, h };
  }

  /** Lot 8 : dans le journal, une créature hors de vue n'est pas nommée (on l'entend seulement). */
  private maskHidden(text: string): string {
    if (this.hidden.size === 0) return text;
    const names = [...this.hidden]
      .map((id) => this.creature(id)?.name)
      .filter((n): n is string => !!n)
      .sort((a, b) => b.length - a.length);
    for (const n of names) {
      const re = new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d)`, 'g');
      text = text.replace(re, 'Quelqu’un');
    }
    return text;
  }

  private showBanner(text: string): void {
    this.tweens.killTweensOf(this.banner);
    this.banner.setText(text).setAlpha(1).setScale(0.8);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: 1100, duration: 500 });
  }

  /** Fin de combat (C12). */
  private showEnd(result: 'victory' | 'defeat'): void {
    // Lot 7 : en survie, pas de « Recommencer la rencontre » (pas de retour en arrière) : le
    // panneau de la run (ui/survivalPanel.ts) prend le relais.
    const run = this.state.survival;
    if (run) {
      this.showBanner(
        run.phase === 'won'
          ? survivalMapOf(this.state).held
          : result === 'victory'
            ? `Vague ${run.wave} repoussée !`
            : `${survivalMapOf(this.state).fallen}…`,
      );
      this.endPanel.setVisible(false);
      this.refresh();
      return;
    }
    this.showBanner(result === 'victory' ? 'Victoire !' : 'Défaite…');
    this.endPanel.removeAll(true);
    const bg = this.add
      .rectangle(0, 0, 380, 130, 0x1c140e, 0.95)
      .setStrokeStyle(2, result === 'victory' ? 0x4fcf5a : 0xe0453a);
    const title = this.add
      .text(
        0,
        -40,
        result === 'victory'
          ? 'Victoire : le groupe reprend son souffle.'
          : 'Défaite : tout le groupe est hors de combat.',
        { ...FONT, fontSize: '15px', color: '#ffffff' },
      )
      .setOrigin(0.5);
    const restart = this.add
      .text(result === 'victory' ? -85 : 0, 20, 'Recommencer la rencontre', {
        ...FONT,
        fontSize: '15px',
        color: '#111111',
        backgroundColor: '#e2b857',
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
          fontSize: '15px',
          color: '#ffffff',
          backgroundColor: '#5a4426',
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
      this.registry.set('sheetRect', null);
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

  /** Résistances, faiblesses et immunités : ce que le groupe en sait (Se souvenir). */
  private defenseText(c: Creature): string[] {
    const lines = defenseLines(templateOf(this.session.world, c));
    if (c.side === 'party') return lines;
    if (defensesKnown(this.state, c))
      return lines.length > 0 ? lines : ['Aucune résistance, faiblesse ni immunité.'];
    const skills = loreSkillsOf(templateOf(this.session.world, c)).map((k) => LORE_LABELS[k]);
    return [
      `Résistances, faiblesses, immunités : inconnues. Action Se souvenir (${skills.join(' ou ')}, DD ${recallDc(this.session.world, c)}).`,
    ];
  }

  private fillSheet(id: string): void {
    const c = this.creature(id);
    if (!c) return;
    const world = this.session.world;
    const t = templateOf(world, c);
    const a = t.attributes;
    const sign = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
    const lines = [
      `${c.name} — ${t.summary}`,
      `PV ${c.hp}/${maxHpOf(world, c)}${c.tempHp ? ` (+${c.tempHp} temporaires)` : ''} · CA ${t.ac + Math.max(0, armorRunesOf(c).potency - (t.acItemBonus ?? 0))} · Vitesse ${c.speedFeet} ft${heroPointsEligible(c) ? ` · Héroïsme ${'★'.repeat(heroPointsOf(c))}${'☆'.repeat(HERO_POINTS_MAX - heroPointsOf(c))}` : ''}`,
      `For ${sign(a.str)}  Dex ${sign(a.dex)}  Con ${sign(a.con)}  Int ${sign(a.int)}  Sag ${sign(a.wis)}  Cha ${sign(a.cha)}`,
      `Perception ${sign(t.perception)} · Vig ${sign(t.fortitude)} · Réf ${sign(t.reflex)} · Vol ${sign(t.will)}`,
      ...this.defenseText(c),
      [
        `Intimidation ${sign(t.intimidation)}`,
        t.athletics !== undefined ? `Athlétisme ${sign(t.athletics)}` : '',
        t.skills?.deception !== undefined ? `Duperie ${sign(t.skills.deception)}` : '',
        t.skills?.acrobatics !== undefined ? `Acrobaties ${sign(t.skills.acrobatics)}` : '',
        t.skills?.stealth !== undefined ? `Discrétion ${sign(t.skills.stealth)}` : '',
        t.skills?.medicine !== undefined ? `Médecine ${sign(t.skills.medicine)}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      '',
      'Attaques (◆ en main) :',
      ...[
        ...new Set([
          ...c.inventory.map((i) => i.itemId).filter((id) => !!WEAPONS[id]),
          ...attacksOf(world, c).map((a) => a.weaponId),
        ]),
      ].flatMap((id) => {
        const x = attackFor(world, c, id);
        if (!x) return [];
        const w = weaponById(x.weaponId);
        const ready = attacksOf(world, c).some((a) => a.weaponId === id);
        // Lot 9, étape 3 : tous les traits de l'arme, et son groupe.
        const traits = [
          ...weaponTraitsText(w),
          w.rangeIncrement ? `portée ${w.rangeIncrement} ft` : '',
          w.group ? `groupe ${WEAPON_GROUP_LABELS[w.group]}` : '',
        ]
          .filter(Boolean)
          .join(', ');
        // Lot 10, étape 3 : runes gravées sur l'arme.
        const runes = weaponRunesLabel(weaponRunesOf(c, id));
        return [
          `  ${ready ? '◆' : '◇'} ${w.name}${runes ? ` ${runes}` : ''} ${sign(x.bonus + Math.max(0, weaponRunesOf(c, id).potency - (x.potency ?? 0)))}, ${1 + Math.max(x.striking ?? 0, weaponRunesOf(c, id).striking)}d${w.die}${x.damageBonus ? sign(x.damageBonus) : ''}${traits ? ` (${traits})` : ''}`,
        ];
      }),
    ];
    // Lot 9, étape 3 : accès aux effets critiques spécialisés (niveau 5).
    const cs = t.abilities.critSpec;
    if (cs)
      lines.push(
        `Effets critiques : ${[
          cs.groups?.length
            ? `groupe ${cs.groups.map((g) => WEAPON_GROUP_LABELS[g]).join(', ')}`
            : '',
          cs.raging ? 'en rage, au corps à corps' : '',
          cs.prey ? 'contre sa proie' : '',
          cs.offGuardAgile ? 'cible au dépourvu, arme agile ou de finesse' : '',
        ]
          .filter(Boolean)
          .join(' ; ')}`,
      );
    if (t.shieldId)
      lines.push(
        `  Bouclier : ${c.shieldHp}/${SHIELDS[t.shieldId]?.hp ?? 0} PV${c.shieldBroken ? ', brisé' : ''}`,
      );
    // Lot 10, étape 3 : runes de l'armure.
    const armorRunes = armorRunesLabel(armorRunesOf(c));
    if (armorRunes) lines.push(`  Armure ${armorRunes}`);
    // Lot 10, étape 4 : objets portés.
    const worn = wornOf(c);
    if (worn.length > 0) lines.push(`Objets portés : ${worn.map((w) => w.name).join(', ')}`);
    if (t.feats && t.feats.length > 0) {
      lines.push('', 'Dons et capacités :');
      for (const f of t.feats)
        lines.push(`  ${f.coded ? '•' : '○'} ${f.name}${f.note ? ` (${f.note})` : ''}`);
    } else if (t.abilities.goblinScuttle) {
      lines.push('', 'Capacités : Pas de côté gobelin');
    }
    const sc = t.spellcasting;
    if (sc && c.spellcasting) {
      lines.push(
        '',
        `Sorts (${TRADITION_LABELS[sc.tradition]}) : attaque ${sign(sc.attack)}, DD ${sc.dc}`,
        `  Tours de magie : ${sc.cantrips.map((x) => spellById(x).name).join(', ')}`,
      );
      if (sc.focus) {
        // Lot 11 : le barde dépense aussi ses points en Contre-représentation et en Composition
        // persistante.
        const uses = [
          ...sc.focus.spells.map((x) => spellById(x).name),
          ...(t.abilities.counterPerformance ? ['Contre-représentation (réaction)'] : []),
          ...(t.abilities.lingeringComposition ? ['Composition persistante'] : []),
        ];
        lines.push(
          `  Focalisation (${c.spellcasting.focusPoints}/${sc.focus.points}) : ${uses.join(', ')}`,
        );
      }
      const font = c.spellcasting.slots.filter((x) => x.kind === 'font');
      if (font.length > 0)
        lines.push(
          `  Source divine : Guérison ${font.filter((x) => !x.used).length}/${font.length}`,
        );
      if (sc.bondedItem)
        lines.push(
          `  Objet lié : ${c.spellcasting.bondUsed ? 'déjà drainé aujourd’hui' : 'disponible'}`,
        );
    }
    lines.push('', `États : ${statusText(c) || 'aucun'}`);
    // Habillage : portrait à droite de la fiche.
    this.sheetFace?.destroy();
    this.sheetFace = null;
    const art = portraitOf(this, c, this.state.survival?.hero?.ancestry);
    if (art) {
      this.sheetFace = addPortrait(this, art, SHEET_COL, 16, 150, 150);
      this.sheet.add(this.sheetFace);
    }
    this.sheetText.setText(lines.join('\n'));

    // Lignes cliquables : emplacements à préparer, activité d'exploration, réactions.
    for (const r of this.sheetRows) r.destroy();
    this.sheetRows = [];
    // Deuxième colonne, sous le portrait : préparation des sorts, réactions.
    let y = art ? 176 : 16;
    const row = (text: string, onClick?: () => void, color = '#7a2f12'): void => {
      const txt = this.add.text(SHEET_COL, y, text, {
        ...FONT,
        fontSize: '14px',
        color: onClick ? color : '#4a3826',
        wordWrap: { width: 330 },
      });
      if (onClick) txt.setInteractive({ useHandCursor: true }).on('pointerdown', onClick);
      this.sheet.add(txt);
      this.sheetRows.push(txt);
      y += txt.height + 4;
    };
    const party = c.side === 'party';
    const exploring = !this.state.combat;
    if (sc?.spontaneous && c.spellcasting) {
      // Lot 11 : lanceur spontané : emplacements libres par rang et répertoire.
      row('Lancement spontané (rien à préparer) :', undefined);
      const slots = c.spellcasting.slots;
      sc.slotsByRank.forEach((_, i) => {
        const rank = i + 1;
        const all = slots.filter((x) => x.kind === 'normal' && x.rank === rank);
        const known = sc.repertoire.filter((id) => spellById(id).rank === rank);
        row(
          `  Rang ${rank} · ${all.filter((x) => !x.used).length}/${all.length} libres : ${known
            .map(
              (id) => `${spellById(id).name}${sc.spontaneous?.signature.includes(id) ? ' ★' : ''}`,
            )
            .join(', ')}`,
          undefined,
        );
      });
      if (sc.spontaneous.signature.length > 0)
        row('  ★ emblématique : se lance aussi dans un emplacement de rang supérieur', undefined);
    } else if (sc && c.spellcasting) {
      row(
        exploring && party ? 'Sorts préparés (cliquer pour changer) :' : 'Sorts préparés :',
        undefined,
      );
      const prepared = c.spellcasting.slots.filter((x) => x.kind !== 'font');
      const layout = slotLayout(sc);
      prepared.forEach((slot, i) => {
        // Lot 7 : sorts de rang ≤ à l'emplacement (intensifiés s'ils sont plus bas).
        const spec = layout[i] ?? {
          rank: slot.rank,
          kind: slot.kind === 'curriculum' ? 'curriculum' : 'normal',
        };
        const options = preparableSpells(sc, spec as Parameters<typeof preparableSpells>[1]);
        const sp = spellById(slot.spellId);
        const label = `  Rang ${slot.rank} · ${slot.kind === 'curriculum' ? 'programme' : 'emplacement'} : ${sp.name}${sp.rank < slot.rank ? ' (intensifié)' : ''}${slot.used ? ' (dépensé)' : ''}`;
        const canChange = exploring && party && options.length > 1;
        row(
          label,
          canChange
            ? () => {
                const next =
                  options[(options.indexOf(slot.spellId) + 1) % options.length] ?? slot.spellId;
                const list = prepared.map((x, j) => (j === i ? next : x.spellId));
                this.toast(
                  this.session.act({ type: 'setPrepared', creatureId: c.id, prepared: list }),
                );
                this.fillSheet(c.id);
              }
            : undefined,
        );
      });
      // Lot 8 : Lumière se lance aussi en exploration ; ici, l'orbe suit le personnage.
      if (exploring && party && sc.cantrips.includes('light') && this.session.canControl(c.id))
        row('  ✦ Lancer Lumière sur soi (l’orbe vous suit)', () => {
          this.toast(
            this.session.act({
              type: 'castSpell',
              creatureId: c.id,
              spellId: 'light',
              actions: 2,
              point: { ...c.pos },
            }),
          );
          this.fillSheet(c.id);
        });
    }
    if (party && t.skills?.stealth !== undefined) {
      const avoid = c.exploration === 'avoidNotice';
      row(
        `Activité d’exploration : ${avoid ? 'Éviter d’être remarqué (initiative en Discrétion)' : 'Chercher (initiative en Perception)'}`,
        exploring
          ? () => {
              this.toast(
                this.session.act({
                  type: 'setExploration',
                  creatureId: c.id,
                  activity: avoid ? 'search' : 'avoidNotice',
                }),
              );
              this.fillSheet(c.id);
            }
          : undefined,
      );
    }
    if (party) {
      const box = (on: boolean): string => (on ? '☑' : '☐');
      const toggles: { key: keyof ReactionSettings; label: string; has: boolean }[] = [
        {
          key: 'reactiveStrike',
          label: 'Frappe réactive automatique',
          has: !!t.abilities.reactiveStrike,
        },
        {
          key: 'shieldBlock',
          label: 'Blocage automatique (bouclier ou sort Bouclier)',
          has: !!t.abilities.shieldBlock || !!sc?.cantrips.includes('shield'),
        },
        {
          key: 'reactiveShield',
          label: 'Bouclier réactif automatique',
          has: !!t.abilities.reactiveShield,
        },
        { key: 'nimbleDodge', label: 'Esquive agile automatique', has: !!t.abilities.nimbleDodge },
        {
          key: 'heroPoint',
          label: 'Proposer un point d’héroïsme après un jet raté',
          has: heroPointsEligible(c),
        },
        // Lot 10, étape 2 : Contresort (absent vaut « oui »).
        { key: 'counterspell', label: 'Contresort automatique', has: !!t.abilities.counterspell },
        {
          key: 'counterPerformance',
          label: 'Contre-représentation automatique',
          has: !!t.abilities.counterPerformance,
        },
        // Lot 10, étape 4 : bracelets de déviation des projectiles (absent vaut « oui »).
        {
          key: 'missileDeflection',
          label: 'Bracelets de déviation automatiques',
          has: wornOf(c).some((w) => w.reaction === 'missileDeflection'),
        },
      ];
      for (const tg of toggles.filter((x) => x.has)) {
        // Lot 9 : « heroPoint » absent vaut « oui ».
        const on = c.reactions[tg.key] ?? true;
        row(`${box(on)} ${tg.label}`, () => {
          this.toast(
            this.session.act({
              type: 'setReactions',
              creatureId: c.id,
              reactions: { [tg.key]: !on },
            }),
          );
          this.fillSheet(c.id);
        });
      }
    }
    row('C : fermer la fiche', undefined);
    const h = Math.max(y, this.sheetText.y + this.sheetText.height) + 14;
    this.sheetBg.place(0, 0, SHEET_COL + 348, h);
    // Écran bas : la fiche se réduit au lieu de déborder.
    const room = this.scale.height - UI_BAR_HEIGHT - this.sheet.y - 6;
    const k = Math.max(0.6, Math.min(1, room / h));
    this.sheet.setScale(k);
    this.registry.set('sheetRect', {
      x: this.sheet.x,
      y: this.sheet.y,
      w: (SHEET_COL + 348) * k,
      h: h * k,
    });
  }
}

/** Couleur d'un personnage éclaircie, pour rester lisible sur le bois sombre. */
function nameColor(id: string): string {
  const c = Phaser.Display.Color.IntegerToColor(characterColor(id));
  const up = (v: number): number => Math.round(v + (255 - v) * 0.45);
  return Phaser.Display.Color.RGBToString(up(c.red), up(c.green), up(c.blue));
}

/** Lot 12 : nom tronqué pour tenir dans une carte d'initiative (« Chauve-souris gé… 1 »). */
function fitName(name: string, width: number): string {
  const max = Math.max(4, Math.floor((width - 6) / 6.2));
  if (name.length <= max) return name;
  const num = name.match(/ (\d+)$/)?.[1];
  const tail = num ? ` ${num}` : '';
  return `${name.slice(0, max - tail.length - 1).trimEnd()}…${tail}`;
}
