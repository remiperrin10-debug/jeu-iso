import {
  SHIFTING_FORMS,
  SPELLSHAPES,
  ballistaInReach,
  ballistaLoaded,
  engineLoaded,
  engineProblem,
  CATAPULT_FAR,
  CATAPULT_NEAR,
  catapultInReach,
  catapultProblem,
  shellDc,
  shellDice,
  shellRadius,
  shellsLeft,
  reloadLeft,
  engineSpent,
  flamerInReach,
  flamerDc,
  flamerDice,
  FLAMER_FEET,
  cauldronFull,
  cauldronInReach,
  leverCells,
  asHeld,
  bombText,
  FINISHER_NAMES,
  finisherBlocked,
  finisherWeapon,
  finishersOf,
  hasPanache,
  parryBlocked,
  dosesLeft,
  flurryBlocked,
  slashBlocked,
  leverHits,
  leverInReach,
  leverOf,
  leverReady,
  knowsWhere,
  OIL_DC,
  OIL_DICE,
  OIL_RANGE,
  REPAIR_COST,
  elide,
  BANDOLIER,
  comesBack,
  inStance,
  multishotProblem,
  needsReload,
  stanceProblem,
  isChallenger,
  REPAIR_HP,
  repairProblem,
  repairsInReach,
  CHASM_FEET,
  GRAB_EDGE_DC,
  cutBridgeProblem,
  ORDERS,
  RIG_WORKS,
  degreeChances,
  driveProblem,
  hookInReach,
  onBench,
  isRiding,
  orderCost,
  isBound,
  wordCost,
  wordsLeft,
  blazeCost,
  blazeDc,
  blazeDice,
  blazeRange,
  blazeTargets,
  litProblem,
  onBridge,
  ladderInReach,
  survivalMapOf,
  curesOf,
  cureById,
  cureHp,
  atSpeed,
} from '@jeu-iso/shared';
import Phaser from 'phaser';
import type {
  Creature,
  GameState,
  ManeuverKind,
  RoadOrder,
  SiteAct,
  RoadSide,
  SpellshapeKind,
} from '@jeu-iso/shared';
import { ZONE_NAMES, castCost, spellForm } from '@jeu-iso/shared';
import { addPortrait, heroLook, portraitOf } from '../render/art.ts';
import {
  isHero,
  canClimb,
  climbOptions,
  detectionOf,
  WEAPONS,
  MANEUVER_LABELS,
  attacksOf,
  canAct,
  castableRanks,
  itemById,
  knownSpells,
  summonChoices,
  resistEnergyChoices,
  wornOf,
  energyWithArticle,
  summonsOf,
  hasKit,
  SOUL_IDS,
  beatCost,
  beatDice,
  beatProblem,
  beatRange,
  beatTargets,
  soulName,
  soulOf,
  maxThreads,
  sewCost,
  sewRange,
  threadEnds,
  threadLength,
  hasTrait,
  hasVariant,
  shadeIsFree,
  shadeOf,
  leapFeet,
  assuredTotal,
  cadenceProblem,
  clearProblem,
  tumbleOptions,
  leapTargets,
  BEASTS,
  LINE_DC,
  RAMP_FEET,
  beastChars,
  beastFoes,
  GALLOP,
  hasSteed,
  hornBonus,
  hornCost,
  hornProblem,
  hornRange,
  hornRounds,
  hornTargets,
  GALLOP_FEET,
  STEED_SPEED,
  saddleGround,
  saddleProblem,
  steedOf,
  twinArms,
  twinProblem,
  callProblem,
  freedBeasts,
  gearHere,
  launchTargets,
  lineBonus,
  lineTargets,
  rampSkill,
  ridersOf,
  steerChoices,
  steerProblem,
  FORGE_HP,
  HOSE_FEET,
  RIG_DC,
  couplingInReach,
  cutLoss,
  litInReach,
  vehicleAt,
  wagonActCost,
  wagonActProblem,
  wagonsOf,
  SITE_COST,
  WORK_DC,
  eventBonus,
  orderQuality,
  GRADES,
  sceneOf,
  siteProblem,
  orderForecast,
  nextToCoverFeature,
  spellAvailability,
  spellDamageText,
  spellDc,
  spellRangeOf,
  spellSummaryAt,
  castRank,
  spontaneousRankAllowed,
  spellById,
  strikeBlocker,
  templateOf,
  weaponById,
  wieldBlocker,
  handsUsed,
  inMeleeReach,
  hasFreeHand,
  maneuverWeapon,
  withinReach,
  usesHands,
  maxHpOf,
  BAR_COST,
  canOpenDoors,
  samePos,
} from '@jeu-iso/shared';
import { UI_BAR_HEIGHT, characterColor } from '../config.ts';
import { statusText } from '../render/states.ts';
import { FONT_TEXT, FONT_TITLE, SkinPanel, buttonBack, iconKey } from '../render/skin.ts';
import { labelAmong } from '../render/labels.ts';
import { SOUL_ICONS } from '../ui/campIcons.ts';
import { diceHeld } from '../ui/diceGate.ts';
import { ESCAPE, onEscape } from '../ui/escape.ts';
import { SummonPicker } from '../ui/summonPicker.ts';
import { ROAD_LETTERS, letterOf } from '../ui/letters.ts';
import { readingPanel } from '../ui/pause.ts';
import { HudTip } from '../ui/hudTip.ts';
import { JournalPanel } from '../ui/journalPanel.ts';
import { SheetPanel } from '../ui/sheetPanel.ts';
import { sound } from '../audio/engine.ts';
import type { Session } from '../session.ts';
import type { GamePanels } from '../ui/gamePanels.ts';
import type { CombatMode } from './WorldScene.ts';

const FONT = { fontFamily: FONT_TEXT };
const ACTION_BAR_H = 56;
/** Barre d'actions façon BG3 : une rangée d'onglets, une rangée de tuiles (icône et nom), en pages. */
const TILE_W = 74;
const TILE_Y = 33;
const ICON = 42;
/** Titre de groupe entre les tuiles (« Rang 1 ●●○ »). */
const GROUP_W = 66;
/** Les tuiles se serrent jusque-là pour tenir sur une page. */
const MIN_SQUEEZE = 0.8;
const TABBED_BAR_H = TILE_Y + ICON + 32;
/** Barre d'initiative : sous l'aide (deux lignes) si elle est affichée, sinon tout en haut. */
const INITIATIVE_Y_HELP = 58;
const INITIATIVE_Y = 4;
const INITIATIVE_H = 84;
/** Début des boutons, après les losanges d'actions et le nom du personnage. */
const BUTTONS_X = 124;
/** Largeur du cadre de la partie en ligne (net/onlinePanel.ts), en haut à droite. */
const NET_PANEL_W = 230;

/** Onglets de la barre d'actions (refonte du HUD façon BG3). */
/**
 * Place fixe des actions, la même pour tous les héros : 1 Frapper, 2 et 3 les actions de la classe
 * (vides s'il n'y en a pas), puis les actions communes. Ce qui dépend du moment (Vomir, se relever,
 * porte, baliste, pont…) vient après, sous son propre titre.
 */
const COMMON: readonly RegExp[] = [
  /^Démoraliser/,
  /^Se souvenir/,
  /^Chercher/,
  /^Se mettre à l’abri/,
  /^Retarder/,
];
const CLASS_ACTIONS =
  /^(Souffle|Charge soudaine|Lever le bouclier|Rage|Chasser une proie|Tir du chasseur|Posture|Déluge de coups|Entaille du tigre|Avancée défensive|Botte|Parade extravagante|Feinter|Double tir|Triple tir|Médecine de guerre|Ombre|Échanger|Coudre|Battement|Passer la main)/;
const FIRST_COMMON = 3;
/** Ordre fixe de ce qui dépend du moment. */
const MOMENT: readonly RegExp[] = [
  /^Se relever/,
  /^Le moulinet/,
  /^(Les rênes|Parler à Grand-Mère)/,
  /^Trancher les grappins/,
  /^S’élancer du tremplin/,
  /^(Tirer le harpon|Glisser le long)/,
  /^Tirer à la baliste/,
  /^Recharger la baliste/,
  /^Lance-flammes/,
  /^Recharger le lance-flammes/,
  /^Catapulte/,
];
/** Frappes spéciales : le nom écrit dans le bandeau de visée. */
const ART_NAMES = {
  flurry: 'Déluge de coups',
  slash: 'Entaille du tigre',
  brutal: 'Coup brutal',
  ...FINISHER_NAMES,
} as const;
/** Temps pour confirmer une fin de tour avec des actions en réserve. */
const END_ASK_MS = 4000;
/** Pas de fin de tour dans la demi-seconde qui suit le début du tour. */
const END_GUARD_MS = 500;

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
  /** Page du grimoire (onglet Sorts) : tours, focalisation, un rang, métamagie. */
  page?: string;
  /** Titre de groupe (« Rang 1 ●●○ ») : affiché, ni numéroté ni cliquable. */
  header?: boolean;
  /** Place laissée vide, pour que les suivantes gardent leur numéro. */
  blank?: boolean;
  /** Survol dans un petit menu : montrer de quoi il s'agit sur la carte. */
  hover?: (over: boolean) => void;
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
  private journal!: JournalPanel;
  private journalDirty = true;
  private tooltip!: HudTip;
  private banner!: Phaser.GameObjects.Text;
  private endPanel!: Phaser.GameObjects.Container;
  private sheet!: SheetPanel;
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
  /** Place des portraits dessinés : un survol ne survit pas à la carte qui disparaît. */
  private tileW = TILE_W;
  private cardRects = new Map<string, { x: number; w: number }>();
  /** En visée : pourquoi chaque créature ne peut pas être visée. */
  private vetoes = new Map<string, string>();
  /** Un bouton ou une carte « ? » montre son infobulle. */
  private tipHeld = false;
  /** Barre d'initiative figée pendant notre tour : rien ne glisse sous la souris. */
  private strip: { key: string; ids: string[]; cardW: number; x0: number } | null = null;
  /** « Fin du tour » demandée avec des actions en réserve : l'instant du premier appui. */
  private endAsked = { id: '', at: -Infinity };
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

    this.journal = new JournalPanel(this.session);
    this.tooltip = new HudTip();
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
    this.sheet = new SheetPanel(this.session, this.game);

    const kb = this.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      const digits = [K.ONE, K.TWO, K.THREE, K.FOUR, K.FIVE, K.SIX, K.SEVEN, K.EIGHT, K.NINE];
      // Fiche ou sac ouverts : ces touches ne jouent pas derrière.
      const on = (code: number, run: () => void): void =>
        void kb.addKey(code).on('down', () => {
          if (!readingPanel()) run();
        });
      digits.forEach((code, i) => on(code, () => this.press(i)));
      // 0 : page suivante ; Tab : onglet suivant.
      on(K.ZERO, () => this.nextPage());
      on(K.TAB, () => this.nextTab());
      on(K.ENTER, () => this.enter());
      for (const letter of ROAD_LETTERS) on(K[letter], () => this.pressLetter(letter));
      kb.addKey(K.J).on('down', () => {
        if (this.state.combat) this.logOpen = !this.logOpen;
        else this.logOpenExplore = !this.logOpenExplore;
        this.refresh();
      });
      kb.addKey(K.C).on('down', () => {
        const combat = this.state.combat;
        this.sheet.toggle(
          combat
            ? combat.activeId
            : (this.state.selectedIds[0] ?? this.state.creatures.find((c) => isHero(c))?.id),
        );
      });
    }
    onEscape(ESCAPE.aim, () => this.cancel());

    const unsubscribe = this.session.subscribe((_state, events, meta) => {
      // Un autre joueur a recommencé la rencontre ou relancé un combat : le panneau de fin disparaît.
      if (meta.reset || events.some((e) => e.type === 'combatStarted'))
        this.endPanel.setVisible(false);
      this.refresh();
    });
    const onBusy = (b: boolean): void => {
      const was = this.busy;
      this.busy = b;
      // La main nous revient : la demi-seconde de garde part de là.
      const key = `${this.state.combat?.round ?? 0}|${this.state.combat?.activeId ?? ''}`;
      if (!b && this.handed !== key) {
        this.handed = key;
        this.turnMark = { key, at: performance.now() };
      }
      this.refresh();
      if (was && !b) this.playQueued();
    };
    const onVetoes = (v: Map<string, string> | null): void => {
      if (!v && this.vetoes.size === 0) return;
      this.vetoes = v ?? new Map();
      this.refresh();
    };
    this.game.events.on('aim-vetoes', onVetoes);
    const onTooltip = (lines: string[] | null): void => {
      const all = [...(this.card ? [this.card.text] : []), ...(lines ?? [])];
      this.tooltip.setVisible(all.length > 0).setText(all.join('\n'));
    };
    const onBanner = (text: string): void => this.showBanner(text);
    const onEnded = (result: 'victory' | 'defeat'): void => this.showEnd(result);
    const onSheet = (id: string): void => this.sheet.show(id);
    // Lot 8 : créatures hors de vue de notre personnage (barre d'initiative anonymisée).
    const onFog = (hidden: Set<string>): void => {
      this.hidden = hidden;
      this.refresh();
    };
    this.game.events.on('fog-hidden', onFog);
    const onModeSync = (mode: CombatMode): void => {
      this.popover = null;
      if (mode.kind === 'auto' && this.mode.kind !== 'auto') this.dropCard();
      this.mode = mode;
      this.refresh();
    };
    this.game.events.on('combat-mode-sync', onModeSync);
    const onHelp = (): void => this.refresh();
    this.game.events.on('help-toggled', onHelp);
    this.game.events.on('dice-free', onHelp);
    const onCancel = (): void => void this.cancel();
    this.game.events.on('hud-cancel', onCancel);
    const onRoadTool = (on: boolean): void => void (this.roadOpen = on);
    this.game.events.on('road-tool', onRoadTool);
    this.game.events.on('combat-busy', onBusy);
    this.game.events.on('hud-tooltip', onTooltip);
    this.game.events.on('banner', onBanner);
    this.game.events.on('combat-ended', onEnded);
    this.game.events.on('open-sheet', onSheet);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      this.game.events.off('aim-vetoes', onVetoes);
      this.game.events.off('combat-busy', onBusy);
      this.game.events.off('hud-tooltip', onTooltip);
      this.game.events.off('banner', onBanner);
      this.game.events.off('combat-ended', onEnded);
      this.game.events.off('open-sheet', onSheet);
      this.game.events.off('road-tool', onRoadTool);
      this.game.events.off('fog-hidden', onFog);
      this.game.events.off('combat-mode-sync', onModeSync);
      this.game.events.off('help-toggled', onHelp);
      this.game.events.off('dice-free', onHelp);
      this.game.events.off('hud-cancel', onCancel);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.refresh, this);
    });
    this.refresh();
  }

  /** Le journal attend que la scène du monde ait recalculé ce que l'on voit. */
  override update(): void {
    if (!this.journalDirty) return;
    this.journalDirty = false;
    this.journal.update(this.state, this.hidden);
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
    if (owner && !owner.me) return elide(`Tour de ${active.name} — joué par ${owner.pseudo}`);
    // Lot 8 : on ne nomme pas une créature que notre personnage ne voit pas.
    const who = this.hidden.has(active.id) ? 'quelque chose, hors de vue' : active.name;
    if (active.side === 'enemy' && this.session.online) return elide(`Tour de ${who} (serveur)…`);
    return elide(`Tour de ${who}…`);
  }

  private setMode(mode: CombatMode): void {
    if (mode.kind === 'auto' && this.mode.kind !== 'auto') this.dropCard();
    this.mode = mode;
    this.popover = null;
    this.game.events.emit('combat-mode', mode);
    this.refresh();
  }

  /** Échap, clic droit, bouton « Annuler » : ferme le petit menu, puis annule la visée. */
  private cancel(): boolean {
    if (this.popover) {
      this.popover = null;
      this.refresh();
      return true;
    }
    if (this.mode.kind === 'auto') return false;
    this.setMode({ kind: 'auto' });
    return true;
  }

  /** La visée s'arrête : le portrait qui servait à viser ne retient plus l'infobulle. */
  private dropCard(): void {
    this.card = null;
    this.tooltip.setVisible(false).setText('');
  }

  private setTab(tab: Tab): void {
    if (tab !== this.tab) sound.play('ui-clic');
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
    if (this.popover) return;
    if (this.page + 1 < this.pageCount) this.page += 1;
    else {
      // Onglet Sorts : la touche 0 tourne aussi les pages du grimoire.
      const me = this.activeMember();
      if (me && this.tab === 'spells') return this.turnSpellPage(me);
      if (this.pageCount <= 1) return;
      this.page = 0;
    }
    this.refresh();
  }

  /** Page suivante du grimoire, ou celle demandée. */
  private turnSpellPage(me: Creature, to?: string): void {
    const pages = this.spellPages(me);
    const i = pages.findIndex((p) => p.id === this.spellPageOf(me));
    const next = to ?? pages[(i + 1) % Math.max(1, pages.length)]?.id;
    if (!next) return;
    if (next !== this.spellPageOf(me)) sound.play('ui-clic');
    if (next === 'metamagie') this.beforeShape = this.spellPageOf(me);
    this.spellPage.set(me.id, next);
    this.page = 0;
    this.setMode({ kind: 'auto' });
  }

  /** Page ouverte du grimoire de ce personnage (la première à défaut). */
  private spellPageOf(me: Creature): string {
    const pages = this.spellPages(me);
    const kept = this.spellPage.get(me.id);
    return pages.find((p) => p.id === kept)?.id ?? pages[0]?.id ?? '';
  }
  private readonly spellPage = new Map<string, string>();
  /** Page ouverte avant celle de la métamagie. */
  private beforeShape: string | null = null;

  /** Onglets non vides pour ce personnage. */
  private tabsOf(me: Creature): Tab[] {
    const all = this.allButtons(me);
    return TAB_ORDER.filter((t) => all.some((b) => b.tab === t));
  }

  private allButtons(me: Creature): ActionButton[] {
    const own = this.buildButtons(me);
    const actions = own.filter((b) => b.tab === 'actions');
    const strikes = actions.filter((b) => b.label.startsWith('Frapper'));
    const craft = actions.filter((b) => CLASS_ACTIONS.test(b.label));
    const common = COMMON.flatMap((re) => actions.filter((b) => re.test(b.label)).slice(0, 1));
    // Grisk lance plus qu'il ne frappe : ses dagues et son ombre d'abord ; Zélie, ses bombes.
    const { thrownReturns, ragingThrower, bombs } = templateOf(this.session.world, me).abilities;
    const thrown =
      thrownReturns || ragingThrower || bombs
        ? actions.filter((b) => /^(Lancer|Prendre)/.test(b.label))
        : [];
    const hit = strikes.slice(0, 1);
    const front = thrown.length ? [...thrown, ...craft, ...hit] : [...hit, ...craft];
    const lead = front.slice(0, FIRST_COMMON);
    while (lead.length < FIRST_COMMON)
      lead.push({ tab: 'actions', label: '', blank: true, enabled: false, run: () => undefined });
    const usual = me.summon ? [] : [...lead, ...common];
    // Toujours dans le même ordre : ce qui apparaît ne pousse pas ce qui était là.
    const place = (b: ActionButton): number => {
      const i = MOMENT.findIndex((re) => re.test(b.label));
      return i < 0 ? MOMENT.length : i;
    };
    const now = actions
      .filter((b) => !usual.includes(b))
      .map((b, i) => ({ b, i }))
      .sort((x, y) => place(x.b) - place(y.b) || x.i - y.i)
      .map((x) => x.b);
    const title: ActionButton = {
      tab: 'actions',
      label: 'En ce moment',
      header: true,
      enabled: false,
      run: () => undefined,
    };
    // Ce qui va et vient passe après ce qui est toujours là : lâcher une main, prendre une arme.
    const late = (b: ActionButton): number =>
      Number(/^(Lâcher une main|Prendre|Deux mains|Ramasser)/.test(b.label));
    const steady = (list: ActionButton[]): ActionButton[] =>
      list
        .map((b, i) => ({ b, i }))
        .sort((a, b) => late(a.b) - late(b.b) || a.i - b.i)
        .map((x) => x.b);
    return [
      ...usual,
      ...(now.length > 0 ? [title, ...now] : []),
      ...own.filter((b) => b.tab !== 'actions' && b.tab !== 'items'),
      ...this.spellsTab(me),
      ...steady(this.maneuverButtons(me)),
      ...steady([
        ...own.filter((b) => b.tab === 'items'),
        ...this.drinkButtons(me),
        ...this.scrollButtons(me),
      ]),
    ];
  }

  /** Rogue Riders : les rênes, les grappins, se coucher. */
  private roadActions(me: Creature, list: ActionButton[], noAction: string | undefined): void {
    const s = this.state;
    if (s.road?.walk) return;
    if (s.road?.scene) {
      this.siteActions(me, list);
      this.beastActions(me, list);
      return this.wagonActions(me, list, noAction);
    }
    const order = (kind: RoadOrder, side?: RoadSide): ActionButton => {
      const def = ORDERS[kind];
      const why = driveProblem(s, me, kind, side) ?? undefined;
      const where = side ? ` au ${side === 'north' ? 'nord' : 'sud'}` : '';
      // Un ordre réussit toujours : on dit seulement s'il sera faible, normal ou fort.
      const grade = kind === 'steady' ? '' : ` · ${GRADES[orderQuality(s, me, kind).grade]}`;
      const now = orderForecast(s, me, kind, side);
      return {
        label: `${def.name}${where} ${'◆'.repeat(orderCost(s, me, kind))}${why ? ` · ${why.replace(/\.$/, '')}` : grade}`,
        enabled: !why,
        ...(why ? { why } : {}),
        tip: `${def.name}${where}\n${def.text}\nMaintenant : ${now.lines.join(' ; ')}`,
        hover: (over) => this.game.events.emit('order-preview', over ? now.moves : null),
        run: () =>
          this.act({ type: 'drive', creatureId: me.id, order: kind, ...(side ? { side } : {}) }),
      };
    };
    const reins = [
      order('steady'),
      order('weave'),
      order('brake'),
      order('gallop'),
      order('close', 'north'),
      order('close', 'south'),
      order('swerve', 'north'),
      order('swerve', 'south'),
    ];
    const bound = isBound(s, me);
    const seated = bound || onBench(me.pos);
    list.unshift({
      tab: 'actions',
      label: bound ? `Parler à Grand-Mère${wordCost(s) ? ' ◆' : ''} ▸` : 'Les rênes ▸',
      enabled: seated && reins.some((o) => o.enabled),
      ...(seated
        ? reins.some((o) => o.enabled)
          ? {}
          : { why: reins.map((o) => o.label).join('\n') }
        : { why: 'Il faut être au siège des rênes, juste derrière Grand-Mère.' }),
      tip: bound
        ? `Un ordre de plus que le pilote, d’où qu’elle soit${wordCost(s) ? '' : ', sans action'} (encore ${wordsLeft(s)} ce round-ci).`
        : 'Prendre la place du pilote : un ordre par round. S’il a seulement tenu droit, vous pouvez encore en donner un autre.',
      // Le même panneau que celui du pilote.
      run: () => this.game.events.emit('reins', me.id),
    });
    this.wagonActions(me, list, noAction);
    this.gearActions(me, list);
    this.steedActions(me, list);
    this.beastActions(me, list);
    const hooked = hookInReach(s, me);
    if (hooked)
      list.unshift({
        tab: 'actions',
        label: `Trancher les grappins ◆`,
        enabled: !noAction,
        ...(noAction ? { why: noAction } : {}),
        tip: `Interagir (1 action, sans jet) : ${hooked.name} se décroche. Qui se tient sur les planches recule et tombe à terre.`,
        run: () => this.act({ type: 'cutHook', creatureId: me.id, vehicleId: hooked.id }),
      });
    if (!me.prone)
      list.push({
        tab: 'actions',
        label: 'Se coucher ◆',
        enabled: !noAction,
        ...(noAction ? { why: noAction } : {}),
        tip: 'Se jeter à terre (1 action) : l’arche basse passe au-dessus. −2 à vos attaques, pris au dépourvu, une action pour se relever.',
        run: () => this.act({ type: 'dropProne', creatureId: me.id }),
      });
  }

  /** Lot 8 : le tremplin, le harpon et son filin. */
  private gearActions(me: Creature, list: ActionButton[]): void {
    const s = this.state;
    const world = this.session.world;
    if (me.prone || me.npcAlly) return;
    const left = s.combat?.actionsLeft ?? 0;
    const need = (n: number): string | undefined =>
      left < n ? `Il faut ${n} action${n > 1 ? 's' : ''}` : undefined;
    const add = (label: string, why: string | undefined, tip: string, run: () => void): void =>
      void list.unshift({
        tab: 'actions',
        label,
        enabled: !why,
        ...(why ? { why } : {}),
        tip,
        run,
      });
    if (gearHere(s, me, 'ramp')) {
      const { label, bonus, dc } = rampSkill(s, world, me);
      const odds = degreeChances(bonus, dc);
      const pct = Math.round((odds.success + odds.critSuccess) * 100);
      add(
        `S’élancer du tremplin ◆◆ · ${pct} %`,
        need(2) ?? (launchTargets(s, world, me, 'ramp').length ? undefined : 'Aucun char à 30 ft'),
        `Bondir jusqu’à ${RAMP_FEET} ft, sur n’importe quel char. ${label} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${dc} : raté, on arrive à terre ; échec critique (${Math.round(odds.critFailure * 100)} %), on tombe.`,
        () => this.setMode({ kind: 'leap', how: 'ramp' }),
      );
    }
    if (gearHere(s, me, 'harpoon')) {
      const bonus = lineBonus(world, me);
      const dc = atSpeed(s, LINE_DC);
      const odds = degreeChances(bonus, dc);
      const pct = Math.round((odds.success + odds.critSuccess) * 100);
      const marks = lineTargets(s, me);
      add(
        `Tirer le harpon ◆◆ · ${pct} % ▸`,
        need(2) ?? (marks.length ? undefined : 'Aucun char libre à 60 ft'),
        `Athlétisme ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${dc} : le char ne manœuvre plus pendant deux rounds, et l’on glisse jusqu’à lui pour 1 action, sans jet.`,
        () =>
          this.openPopover(
            'Quel char ?',
            marks.map((v) => ({
              label: `${v.name} · ${ridersOf(s, v).length} à bord`,
              enabled: true,
              run: () => this.act({ type: 'shootLine', creatureId: me.id, vehicleId: v.id }),
            })),
          ),
      );
    }
    if (launchTargets(s, world, me, 'line').length > 0)
      add(
        'Glisser le long du filin ◆',
        need(1),
        'Sans jet, jusqu’au char harponné. Le filin tient deux rounds.',
        () => this.setMode({ kind: 'leap', how: 'line' }),
      );
  }

  /** Garance et Tocsin. */
  private steedActions(me: Creature, list: ActionButton[]): void {
    const s = this.state;
    if (saddleGround(s, me)) {
      const why = s.combat?.actionsLeft ? saddleProblem(s, me) : 'Plus d’action';
      list.unshift({
        tab: 'actions',
        label: me.saddle ? 'Pied à terre ◆' : 'En selle ◆',
        enabled: !why,
        ...(why ? { why } : {}),
        tip: me.saddle
          ? 'Descendre de Tocsin.'
          : `Tocsin arrive : Vitesse ${STEED_SPEED} ft. Après ${GALLOP_FEET} ft d’une traite, son prochain coup de lance du tour a +${GALLOP.attack} et un dé de plus. Un coup critique la jette à terre.`,
        run: () => this.act({ type: 'saddle', creatureId: me.id }),
      });
      return;
    }
    if (!hasSteed(me) || !s.road || s.road.scene || s.road.step !== 'chase') return;
    const own = steedOf(s);
    if (own ? own.driverId !== me.id : me.prone) return;
    const all = steerChoices(s, me);
    const ok = all.some((x) => !x.why);
    list.unshift({
      tab: 'actions',
      label: own ? 'Mener Tocsin ▸' : 'En selle ◆ ▸',
      enabled: ok,
      ...(ok
        ? {}
        : {
            why:
              [...new Set(all.map((x) => x.why ?? ''))].join('\n') ||
              (steerProblem(s, me, 'launch', { side: 'north' }) ?? ''),
          }),
      tip: own
        ? `Tocsin : ${own.hp}/${own.hpMax} PV. Chaque ordre coûte 1 action. Après un galop, le prochain coup de lance du tour a +${GALLOP.attack} et un dé de plus.`
        : 'Son cheval touche la route à hauteur de ce wagon. Il se faufile entre les chars : à la lance, elle atteint leur équipage, conducteur compris.',
      run: () => this.game.events.emit('steer', me.id),
    });
  }

  /** Lot 8 : siffler une créature qu'on a libérée. */
  private beastActions(me: Creature, list: ActionButton[]): void {
    const s = this.state;
    const world = this.session.world;
    const free = freedBeasts(s);
    if (free.length === 0 || me.npcAlly) return;
    const left = s.combat?.actionsLeft ?? 0;
    const items = free.map((id): ActionButton => {
      const b = BEASTS[id];
      const why = (left < 1 ? 'Il faut 1 action.' : callProblem(s, world, me, id))?.replace(
        /\.$/,
        '',
      );
      const call = (targetId?: string): void =>
        this.act({
          type: 'callBeast',
          creatureId: me.id,
          beast: id,
          ...(targetId ? { targetId } : {}),
        });
      const marks =
        id === 'ver'
          ? beastChars(s).map((v) => ({ id: v.id, name: v.name }))
          : id === 'echassiere'
            ? beastFoes(s, world, me).map((c) => ({ id: c.id, name: `${c.name} · ${c.hp} PV` }))
            : [];
      return {
        label: `${b.name}${b.target === 'all' ? '' : ' ▸'}${why ? ` · ${why}` : ''}`,
        enabled: !why,
        ...(why ? { why } : {}),
        tip: b.effect,
        run: () =>
          b.target === 'all'
            ? call()
            : this.openPopover(
                id === 'ver' ? 'Sous quel char ?' : 'Qui emporte-t-elle ?',
                marks.map((m) => ({ label: m.name, enabled: true, run: () => call(m.id) })),
              ),
      };
    });
    const ok = items.some((i) => i.enabled);
    list.unshift({
      tab: 'actions',
      label: 'Siffler une créature ◆ ▸',
      enabled: ok,
      ...(ok
        ? {}
        : {
            why: s.road?.called
              ? 'Déjà appelée dans ce combat'
              : items.map((i) => i.label).join('\n'),
          }),
      tip: free.map((id) => `${BEASTS[id].name} : ${BEASTS[id].effect}`).join('\n'),
      run: () => this.openPopover('Qui appelez-vous ? (une seule fois par combat)', items),
    });
  }

  /** Lot 4, à l'arrêt : travailler, dégager quelqu'un, prendre une caisse. */
  private siteActions(me: Creature, list: ActionButton[]): void {
    const s = this.state;
    const scene = sceneOf(s);
    if (!scene || me.prone) return;
    const add = (act: SiteAct, label: string, tip: string): void => {
      const cost = SITE_COST[act];
      const why =
        siteProblem(s, me, act) ??
        ((s.combat?.actionsLeft ?? 0) < cost
          ? `Il faut ${cost} action${cost > 1 ? 's' : ''}.`
          : null);
      list.unshift({
        tab: 'actions',
        label: `${label} ${'◆'.repeat(cost)}`,
        enabled: !why,
        ...(why ? { why } : {}),
        tip,
        run: () => this.act({ type: 'siteAct', creatureId: me.id, act }),
      });
    };
    if (scene.goal === 'work' && !s.road?.scene?.open) {
      const bonus = eventBonus(this.session.world, me, 'athletics');
      const odds = degreeChances(bonus, WORK_DC);
      const pct = Math.round((odds.success + odds.critSuccess) * 100);
      add(
        'work',
        `${scene.work?.act ?? 'Travailler'} (${pct} %)`,
        `Athlétisme ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${WORK_DC} : 1 cran, 2 sur une réussite critique. Il en faut ${scene.need}, il y en a ${s.road?.scene?.done ?? 0}.`,
      );
    }
    if (scene.goal === 'rescue')
      add(
        'free',
        'Dégager',
        'Sans jet : il se lève, et court vers le convoi à chacun de ses tours.',
      );
    if (scene.goal === 'loot')
      add(
        'grab',
        'Prendre la caisse',
        `Sans jet : ${scene.each?.works ?? 0} ferraille, si vous repartez avec. L’alerte est donnée.`,
      );
  }

  /** Lot 2 : décrocher, la Forge, la Citerne, la Cage. */
  private wagonActions(me: Creature, list: ActionButton[], noAction: string | undefined): void {
    const s = this.state;
    const road = s.road;
    if (!road || me.prone) return;
    const add = (
      label: string,
      why: string | null | undefined,
      tip: string,
      run: () => void,
    ): void =>
      void list.unshift({
        tab: 'actions',
        label,
        enabled: !why,
        ...(why ? { why } : {}),
        tip,
        run,
      });
    const left = s.combat?.actionsLeft ?? 0;
    const w = couplingInReach(s, me);
    if (w) {
      const loss = cutLoss(s, w);
      const lines = [
        `Perdus pour de bon : ${loss.wagons.join(', ')}`,
        ...(loss.ours.length
          ? [
              `Les vôtres encore dessus : ${loss.ours.join(', ')} (ils ont ce round pour passer devant)`,
            ]
          : []),
        ...(loss.foes.length ? [`Ennemis à bord : ${loss.foes.join(', ')}`] : []),
        ...(loss.hooked.length ? [`Emporté avec : ${loss.hooked.join(', ')}`] : []),
      ].join('\n');
      const cut = (rig: boolean): ActionButton => {
        const why =
          (left < (rig ? 2 : 1) ? `Il faut ${rig ? 2 : 1} action${rig ? 's' : ''}` : undefined) ??
          (rig && (s.survival?.works?.points ?? 0) < RIG_WORKS
            ? `Il faut ${RIG_WORKS} ferraille`
            : undefined);
        return {
          label: rig
            ? `Piéger et décrocher ◆◆ · ${RIG_WORKS} ferraille${why ? ` · ${why}` : ''}`
            : `Décrocher ◆${why ? ` · ${why}` : ''}`,
          enabled: !why,
          ...(why ? { why } : {}),
          tip: `${lines}\n${rig ? `En quittant la route, ${w.name} explose : 6d6 de feu aux chars qui le longent ou le suivent, et à leurs équipages (Réflexes DD ${RIG_DC}).` : 'Au début du prochain round, tout cela reste derrière.'}`,
          run: () =>
            this.act({
              type: 'uncouple',
              creatureId: me.id,
              vehicleId: w.id,
              ...(rig ? { rig } : {}),
            }),
        };
      };
      add(
        `Décrocher ${w.name.replace(/^L/, 'l')} ▸`,
        noAction,
        `${lines}\nCliquez pour choisir : le décrocher, ou le piéger d’abord.`,
        () => this.openPopover(`On perd ${loss.wagons.join(', ')}`, [cut(false), cut(true)]),
      );
    }
    const on = vehicleAt(s, me.pos)?.kind;
    if (on === 'forge') {
      const why = wagonActProblem(s, me, 'forge');
      const cost = '◆'.repeat(wagonActCost(s, 'forge'));
      add(
        `Réparer un wagon ${cost} ▸`,
        why,
        `À la Forge : +${FORGE_HP} PV à un wagon, une fois par round. Réparé à temps, un wagon qui se décroche tient de nouveau.`,
        () =>
          this.openPopover(
            'Quel wagon ?',
            wagonsOf(s)
              .filter((x) => x.hp < x.hpMax && !x.cut)
              .map((x) => ({
                label: `${x.name} · ${x.hp}/${x.hpMax} PV`,
                enabled: true,
                run: () =>
                  this.act({ type: 'wagonAct', creatureId: me.id, wagon: 'forge', targetId: x.id }),
              })),
          ),
      );
    }
    if (on === 'citerne') {
      const why = wagonActProblem(s, me, 'citerne');
      add(
        `Éteindre une Mèche ${'◆'.repeat(wagonActCost(s, 'citerne'))} ▸`,
        why,
        `À la Citerne : une Mèche allumée à ${HOSE_FEET} ft est éteinte, sans jet. Elle devra se rallumer.`,
        () =>
          this.openPopover(
            'Laquelle ?',
            litInReach(s, me).map((x) => ({
              label: x.name,
              enabled: true,
              run: () =>
                this.act({ type: 'wagonAct', creatureId: me.id, wagon: 'citerne', targetId: x.id }),
            })),
          ),
      );
    }
    if (on === 'cage') {
      const cage = road.vehicles.find((v) => v.kind === 'cage');
      add(
        'Ouvrir la Cage ◆',
        wagonActProblem(s, me, 'cage'),
        cage?.up === 'a'
          ? 'Lâcher la bête des sables, muselée : elle ne s’en prend qu’aux ennemis.'
          : 'Lâcher la bête des sables : elle se jette sur le plus proche, ami ou ennemi.',
        () => this.act({ type: 'wagonAct', creatureId: me.id, wagon: 'cage' }),
      );
    }
  }

  private openPopover(title: string, items: ActionButton[]): void {
    this.popover = { title, items, x: this.pressedX };
    this.refresh();
  }

  private toast(msg: string | null, kind?: 'info' | 'warn'): void {
    if (msg) this.game.events.emit('toast', msg, kind);
  }

  private act(intent: Parameters<Session['act']>[0]): void {
    this.toast(this.session.act(intent));
    this.setMode({ kind: 'auto' });
  }

  /** « Fin du tour » a déjà été demandée à l'instant pour ce personnage. */
  private askedEnd(id: string): boolean {
    return this.endAsked.id === id && performance.now() - this.endAsked.at < END_ASK_MS;
  }

  /** Depuis quand ce personnage a la main (par round). */
  private turnSince(id: string): number {
    const key = `${this.state.combat?.round ?? 0}|${id}`;
    if (this.turnMark.key !== key) this.turnMark = { key, at: performance.now() };
    return this.turnMark.at;
  }
  private turnMark = { key: '', at: -Infinity };
  private handed = '';

  /** Entrée : pendant une visée, elle valide la cible ; sinon, elle finit le tour. */
  private enter(): void {
    // Dans une aventure, Entrée fait avancer l'histoire.
    const next = document.activeElement;
    if (next instanceof HTMLButtonElement && next.closest('.rr-event, .rr-curtain'))
      return next.click();
    if (this.roadOpen) return void this.game.events.emit('road-tool-close');
    if (this.mode.kind !== 'auto' && this.activeMember() && !this.busy)
      this.game.events.emit('aim-confirm');
    else if (!this.popover) this.endTurn();
  }

  /** G, B, X, H : les actions de la Route, toujours à la même touche. */
  private pressLetter(letter: string): void {
    const me = this.activeMember();
    if (!me || this.busy || !this.state.road || this.state.pendingReaction) return;
    // Une touche peut servir à deux gestes (tirer, recharger) : celui qui est possible.
    const all = this.allButtons(me).filter((x) => letterOf(x.label) === letter);
    const b = all.find((x) => x.enabled) ?? all[0];
    if (!b) return;
    if (!b.enabled) return this.toast((b.why ?? 'Impossible maintenant').split('\n')[0] ?? '');
    sound.play('ui-clic');
    const x = this.letterX.get(letter);
    this.pressedX = x ?? BUTTONS_X;
    b.run();
  }
  private readonly letterX = new Map<string, number>();

  private endTurn(): void {
    const me = this.activeMember();
    // Lot 7 : pour un sbire, « fin du tour » rend la main à son lanceur.
    if (!me || this.busy || this.state.pendingReaction) return;
    // Une demi-seconde de garde : le 2e clic d'un double-clic ne finit pas le tour du héros suivant.
    if (performance.now() - this.turnSince(me.id) < END_GUARD_MS) return;
    const left = this.state.combat?.actionsLeft ?? 0;
    if (!me.summon && left >= 2 && !this.askedEnd(me.id)) {
      this.endAsked = { id: me.id, at: performance.now() };
      this.toast(
        `${me.name} a encore ${left} actions. Appuyez une 2e fois pour finir le tour.`,
        'warn',
      );
      this.refresh();
      this.time.delayedCall(END_ASK_MS + 50, () => this.refresh());
      return;
    }
    this.endAsked = { id: '', at: -Infinity };
    sound.play('ui-clic');
    this.act({ type: 'endTurn', creatureId: me.id });
  }

  /**
   * Touche tapée pendant une animation : la dernière est gardée, et jouée à la fin si c'est encore
   * le tour du même héros et si le même bouton est là.
   */
  private readonly summons = new SummonPicker();
  private queued: { id: string; label: string; i: number } | null = null;

  private playQueued(): void {
    const q = this.queued;
    this.queued = null;
    if (!q || !this.state.combat || this.state.pendingReaction) return;
    if (this.state.combat.activeId !== q.id || !this.activeMember()) return;
    const same = this.buttons[q.i]?.label === q.label ? q.i : -1;
    const i = same >= 0 ? same : this.buttons.findIndex((b) => b.label === q.label);
    if (i >= 0) this.press(i);
  }

  /** Un panneau de la Route est ouvert (rênes, Guêpe) : les chiffres sont pour lui. */
  private roadOpen = false;

  private press(i: number): void {
    if (!this.state.combat || this.roadOpen) return;
    if (this.busy) {
      const me = this.activeMember();
      const b = this.popover ? undefined : this.buttons[i];
      if (me && b?.label) this.queued = { id: me.id, label: b.label, i };
      return;
    }
    // Petit menu ouvert : les touches choisissent dans le menu.
    const b = this.popover ? this.popover.items[i] : this.buttons[i];
    if (!this.popover) this.pressedX = this.buttonX[i] ?? BUTTONS_X;
    if (b?.enabled) {
      sound.play('ui-clic');
      b.run();
    } else if (b?.why) this.toast(b.why);
  }

  /** Raison pour laquelle un sort ne peut pas être lancé maintenant, ou undefined. */
  private spellGate(
    me: Creature,
    spellId: string,
    actions: number,
    rank?: number,
  ): string | undefined {
    const world = this.session.world;
    const left = this.state.combat?.actionsLeft ?? 0;
    const av = spellAvailability(world, me, spellId, rank);
    if (!av.source) return av.reason ?? 'Sort indisponible';
    const cost = castCost(world, me, spellById(spellId), actions, rank);
    if (left < cost) return `Il faut ${cost} action${cost > 1 ? 's' : ''}`;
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
    // Portée et DD du moment : Allonge de sort, relique, nauséeux ou effrayé compris.
    const range = spellRangeOf(this.state, me, spell);
    const dc = spellDc(this.session.world, me);
    switch (spell.targeting) {
      case 'cone':
        parts.push(`cône de ${area} ft`);
        break;
      case 'line':
        parts.push(`ligne de ${area} ft`);
        break;
      case 'burst':
        parts.push(`explosion de ${spell.areaFeet ?? 20} ft à ${range} ft`);
        break;
      case 'wall':
        parts.push(`mur de ${spell.areaFeet ?? 60} ft à ${range} ft`);
        break;
      case 'burst2x2':
        parts.push(`zone de 10 ft à ${range} ft`);
        break;
      case 'emanation':
        parts.push(`émanation de ${spell.range} ft`);
        break;
      case 'self':
        parts.push('sur soi');
        break;
      default:
        parts.push(range > 0 ? `portée ${range} ft` : 'contact');
    }
    if (spell.maxTargets && spell.maxTargets > 1) parts.push(`${spell.maxTargets} cibles`);
    const save = spell.save
      ? { fortitude: 'Vigueur', reflex: 'Réflexes', will: 'Volonté' }[spell.save]
      : null;
    if (save && sc) parts.push(`${save}${spell.basicSave ? ' basique' : ''} DD ${dc}`);
    if (spell.attack && sc) parts.push(`attaque de sort +${sc.attack}`);
    const at = rank ?? castRank(this.session.world, me, spellId) ?? Math.max(1, spell.rank);
    const dmg = spellDamageText(this.state, this.session.world, me, spell, at);
    if (dmg) parts.push(dmg);
    if (rank !== undefined && spell.rank > 0 && rank > spell.rank)
      parts.push(`intensifié au rang ${rank}`);
    return parts.join(' · ');
  }

  private spellTip(me: Creature, spellId: string, at?: number): string {
    const spell = spellById(spellId);
    const kind = spell.rank === 0 ? 'tour de magie' : `rang ${spell.rank}`;
    return `${spell.name} (${kind}) — ${this.spellDetails(me, spellId, at)}\n${spellSummaryAt(spell, at ?? castRank(this.session.world, me, spellId) ?? Math.max(1, spell.rank))}`;
  }

  /** Précision d'un nombre d'actions (Guérison, Projectile magique). */
  private actionsHint(spellId: string, actions: number): string {
    if (spellId === 'howlingBlizzard')
      return actions === 3 ? ' · explosion de 30 ft à 500 ft' : ' · cône de 60 ft';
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
    if (spell.summon) {
      // Les plus fortes d'abord ; neuf au plus (touches 1 à 9).
      this.summons.open(
        spell.name,
        [...summonChoices(spell, rank)].sort((a, b) => b.level - a.level).slice(0, 9),
        (summonId) =>
          this.setMode({
            kind: 'spell',
            spellId,
            actions: spell.actions[0] ?? 3,
            picks: [],
            rank,
            summonId,
            ...(extra.itemId ? { itemId: extra.itemId } : {}),
          }),
      );
      return;
    }
    if (spell.energyChoice || spell.formChoice) {
      this.openPopover(
        spell.energyChoice ? `${spell.name} : quelle énergie ?` : `${spell.name} : quelle forme ?`,
        this.formItems(me, { spellId, rank, ...(extra.itemId ? { itemId: extra.itemId } : {}) }),
      );
      return;
    }
    // Émanations (Bénédiction, Hymne de courage) et sorts sur soi : pas de cible à choisir.
    if (spell.targeting === 'self' || spell.targeting === 'emanation')
      this.act({ type: 'castSpell', creatureId: me.id, spellId, actions, ...extra });
    else this.setMode({ kind: 'spell', spellId, actions, picks: [], ...extra });
  }

  /** Les façons de lancer un sort connu : rang (intensifié) × nombre d'actions, persistante. */
  private spellVariants(me: Creature, id: string, onlyRank?: number): ActionButton[] {
    const world = this.session.world;
    const spell = spellById(id);
    const ab = templateOf(world, me).abilities;
    const ranks = castableRanks(world, me, id);
    const slotSpell =
      spell.rank > 0 && !templateOf(world, me).spellcasting?.focus?.spells.includes(id);
    // Une page du grimoire ne lance qu'à son rang.
    const rankList: (number | undefined)[] =
      onlyRank !== undefined ? [onlyRank] : slotSpell && ranks.length > 1 ? ranks : [ranks[0]];
    const out: ActionButton[] = [];
    for (const rank of rankList) {
      for (const actions of spell.actions) {
        const why = this.spellGate(me, id, actions, rank);
        const rankText =
          rank !== undefined && (rank > spell.rank || rankList.length > 1) && spell.rank > 0
            ? ` · rang ${rank}`
            : '';
        out.push({
          label: `${'◆'.repeat(actions)}${this.actionsHint(id, actions)}${rankText}${spell.composition && ab.lingeringComposition ? ' · 1 round' : ''}${this.spellResource(me, id, slotSpell ? rank : undefined)}`,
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
    /** Compositions : un clic rejoue la dernière version choisie sous cette clé. */
    again?: string,
  ): ActionButton {
    const ok = variants.filter((v) => v.enabled);
    const why = ok.length === 0 ? variants[0]?.why : undefined;
    const last = again === undefined ? undefined : variants[this.lastVariant.get(again) ?? -1];
    const replay = last?.enabled ? last : undefined;
    const kept = variants.map((v, i) => ({
      ...v,
      run: () => {
        if (again !== undefined) this.lastVariant.set(again, i);
        v.run();
      },
    }));
    return {
      tab,
      label,
      icon,
      enabled: ok.length > 0,
      ...(why ? { why } : {}),
      tip:
        replay && ok.length > 1
          ? `${tip}\nClic : comme la dernière fois (${replay.label.replace(/^[◆◇]+( · )?/, '') || 'simple'}). Maj + clic : choisir.`
          : tip,
      run: () => {
        if (ok.length === 1 && ok[0]) ok[0].run();
        else if (replay && !this.shiftHeld()) replay.run();
        else this.openPopover(title, kept);
      },
    };
  }
  private readonly lastVariant = new Map<string, number>();

  private shiftHeld(): boolean {
    return (this.input.activePointer.event as MouseEvent | undefined)?.shiftKey === true;
  }

  /** Points libres et dépensés, en pastilles (●●○). */
  private pips(free: number, total: number): string {
    return `${'●'.repeat(free)}${'○'.repeat(Math.max(0, total - free))}`;
  }

  /**
   * Pages du grimoire, comme dans Baldur's Gate 2 : les tours de magie, la focalisation, une page
   * par rang d'emplacement, la métamagie. Les pastilles comptent tous les emplacements du rang,
   * celui de l'école compris.
   */
  private spellPages(me: Creature): { id: string; label: string; ids: string[]; rank?: number }[] {
    const world = this.session.world;
    const t = templateOf(world, me);
    const sc = t.spellcasting;
    if (!sc) return [];
    const known = knownSpells(world, me);
    const focus = new Set(sc.focus?.spells ?? []);
    const slots = me.spellcasting?.slots ?? [];
    const ranks = [...new Set(slots.map((x) => x.rank))].sort((a, b) => a - b);
    const ab = t.abilities;
    const shapes =
      ab.reachSpell ||
      ab.widenSpell ||
      ab.quickenedCasting ||
      ab.overwhelmingEnergy ||
      ab.energyAblation ||
      ab.explosiveArrival ||
      ab.bondConservation;
    return [
      {
        id: 'tours',
        label: 'Tours',
        ids: known.filter((id) => spellById(id).rank === 0 && !focus.has(id)),
      },
      {
        id: 'focus',
        label: `Focalisation ${this.pips(me.spellcasting?.focusPoints ?? 0, sc.focus?.points ?? 0)}`,
        ids: known.filter((id) => focus.has(id) && !spellById(id).reaction),
      },
      ...ranks.map((r) => {
        const mine = slots.filter((x) => x.rank === r);
        const spontaneous = sc.spontaneous;
        return {
          id: `rang-${r}`,
          label: `Rang ${r} ${this.pips(mine.filter((x) => !x.used).length, mine.length)}`,
          rank: r,
          // Préparé : ce qui est écrit dans ces emplacements ; spontané : tout ce qui peut en partir.
          ids: spontaneous
            ? known.filter(
                (id) =>
                  spellById(id).rank > 0 &&
                  !focus.has(id) &&
                  (spellById(id).rank === r || spontaneousRankAllowed(sc, id, r)),
              )
            : [...new Set(mine.map((x) => x.spellId))],
        };
      }),
      ...(shapes ? [{ id: 'metamagie', label: 'Métamagie', ids: ['-'] }] : []),
    ].filter((p) => p.ids.length > 0);
  }

  /** Onglet Sorts : la page ouverte du grimoire. */
  private spellsTab(me: Creature): ActionButton[] {
    const world = this.session.world;
    const t = templateOf(world, me);
    const sc = t.spellcasting;
    if (!sc) return [];
    const list: ActionButton[] = [];
    // Lot 7, étape 3 : métamagie (dons de magicien), puis le sort.
    const ab = t.abilities;
    const left = this.state.combat?.actionsLeft ?? 0;
    const shapes: { kind: SpellshapeKind; has: boolean; label: string; tip: string }[] = [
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
      {
        kind: 'quicken',
        has: !!ab.quickenedCasting,
        label: 'Accélérée ◇',
        tip: 'Incantation accélérée (action libre, une fois par vague) : votre prochain tour de magie, ou un sort lancé deux rangs sous votre plus haut emplacement, coûte 1 action de moins.',
      },
      {
        kind: 'overwhelm',
        has: !!ab.overwhelmingEnergy,
        label: 'Énergie écrasante ◆',
        tip: 'Énergie écrasante : le prochain sort ignore les résistances à l’acide, au froid, à l’électricité, au feu et au son, à hauteur de votre niveau.',
      },
      {
        kind: 'ablate',
        has: !!ab.energyAblation,
        label: 'Ablation ◆',
        tip: 'Ablation d’énergie : après un sort d’énergie, résistance à cette énergie égale au rang du sort, jusqu’à la fin de votre prochain tour.',
      },
      {
        kind: 'arrival',
        has: !!ab.explosiveArrival,
        label: 'Arrivée explosive ◇',
        tip: 'Arrivée explosive (action libre) : la créature que vous convoquez arrive dans une explosion : 1d4 de feu par rang à 10 ft, Réflexes basique. Vos alliés et vous compris.',
      },
      {
        kind: 'bond',
        has: !!ab.bondConservation,
        label: 'Conservation ◆',
        tip: 'Conservation du lien : si le prochain sort vient de l’objet lié, vous pourrez le drainer une seconde fois avant la fin du prochain tour, pour un sort deux rangs plus bas.',
      },
    ];
    for (const sh of shapes) {
      if (!sh.has) continue;
      // Préparée par erreur : tant que rien n'a suivi, elle se défait et l'action revient.
      if (me.spellshape === sh.kind) {
        list.push({
          tab: 'spells',
          page: 'metamagie',
          label: `Défaire ${sh.label.replace(/ [◆◇]$/, '')}`,
          enabled: true,
          tip: 'Défaire cette métamagie : l’action revient. Possible tant que vous n’avez rien fait d’autre.',
          run: () => this.act({ type: 'undoSpellshape', creatureId: me.id }),
        });
        continue;
      }
      const why = me.spellshape
        ? 'Une métamagie est déjà prête'
        : sh.kind === 'quicken' && me.quickenedUsed
          ? 'Déjà utilisée pendant cette vague'
          : left < SPELLSHAPES[sh.kind].cost + 1
            ? 'Il faut une action de plus pour le sort'
            : undefined;
      list.push({
        tab: 'spells',
        page: 'metamagie',
        label: sh.label,
        enabled: !why,
        ...(why ? { why } : {}),
        tip: sh.tip,
        run: () => {
          // Le sort vient ensuite : retour à la page d'où l'on vient.
          this.spellPage.set(me.id, this.beforeShape ?? 'tours');
          this.act({ type: 'spellshape', creatureId: me.id, kind: sh.kind });
        },
      });
    }
    const slots = me.spellcasting?.slots ?? [];
    for (const page of this.spellPages(me)) {
      if (page.id === 'metamagie') continue;
      for (const id of page.ids) {
        const spell = spellById(id);
        // Préparé : combien de fois encore à ce rang.
        const left = slots.filter(
          (x) => x.spellId === id && x.rank === page.rank && !x.used,
        ).length;
        // Dépensé, mais l'objet lié peut encore le relancer : on le dit, au lieu de « ×0 ».
        const bond =
          left === 0 &&
          page.rank !== undefined &&
          spellAvailability(this.session.world, me, id, page.rank).source === 'bond';
        const count =
          page.rank === undefined || sc.spontaneous ? '' : bond ? ' (objet lié)' : ` ×${left}`;
        const star = sc.spontaneous?.signature.includes(id) ? ' ★' : '';
        list.push({
          ...this.choiceButton(
            `${spell.name}${star} ${'◆'.repeat(spell.actions[0] ?? 2)}${count}`,
            spell.name,
            this.spellTip(me, id, page.rank),
            this.spellVariants(me, id, page.rank),
            'spells',
            id,
            spell.composition ? `${me.id}|${id}` : undefined,
          ),
          page: page.id,
        });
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
          `${def.wand ? 'Baguette' : 'Parchemin'} : ${spell.name} ${'◆'.repeat(spell.actions[0] ?? 2)}${def.scroll && stack.qty > 1 ? ` ×${stack.qty}` : ''}`,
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

  /** Potions et élixirs du sac : les boire, ou les faire boire à un allié au contact (2 actions). */
  private drinkButtons(me: Creature): ActionButton[] {
    const world = this.session.world;
    const why = (this.state.combat?.actionsLeft ?? 0) < 2 ? 'Il faut 2 actions' : undefined;
    const allies = this.state.creatures.filter(
      (c) => c.id !== me.id && isHero(c) && !c.dead && inMeleeReach(world, me, c),
    );
    // Sur la Route : la réserve commune d'abord.
    const shared = curesOf(this.state).flatMap(({ cure, qty }) => {
      const x = cureById(cure);
      const hp = cureHp(this.state, cure);
      return x
        ? [{ id: cure, name: x.name, qty, text: `Réserve commune. Rend ${hp} PV, toujours.` }]
        : [];
    });
    const own = me.inventory.flatMap((stack) => {
      const d = itemById(stack.itemId);
      return d.heal || d.drink
        ? [{ id: d.id, name: d.name, qty: stack.qty, text: d.description }]
        : [];
    });
    return [...shared, ...own].flatMap((def) => {
      const variants = [me, ...allies].map((c): ActionButton => {
        const hp = `${c.hp}/${maxHpOf(world, c)} PV`;
        return {
          label: c === me ? `Boire · ${hp}` : `Faire boire à ${c.name} · ${hp}`,
          enabled: !why,
          ...(why ? { why } : {}),
          run: () =>
            this.act({ type: 'useItem', creatureId: me.id, itemId: def.id, targetId: c.id }),
        };
      });
      return [
        this.choiceButton(
          `${def.name}${def.qty > 1 ? ` ×${def.qty}` : ''} ◆◆`,
          def.name,
          def.text,
          variants,
          'items',
          def.id,
        ),
      ];
    });
  }

  /** Sorts qui demandent un choix avant de partir : l'énergie, ou la forme. */
  private formItems(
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
    // Forme changeante : la forme, puis le sort part (sur soi).
    if (spell.formChoice)
      return SHIFTING_FORMS.map((f) => ({
        label: f.name,
        enabled: true,
        tip: f.tip,
        run: () =>
          this.act({
            type: 'castSpell',
            creatureId: me.id,
            spellId: m.spellId,
            actions: spell.actions[0] ?? 1,
            rank: m.rank,
            energy: f.id,
          }),
      }));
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
      const w = asHeld(me, weaponById(a.weaponId));
      // Lot 7 : la morsure d'un zombi ne vise qu'une créature qu'il empoigne.
      const grabbing = this.state.creatures.some((x) => x.restraint?.by === me.id);
      add(
        'actions',
        `${w.bomb || (w.thrown && w.kind === 'ranged') ? 'Lancer' : 'Frapper'} : ${w.name}${w.bomb && w.bomb !== 'vial' && !w.shelf ? ` (${dosesLeft(world, me)})` : ''}`,
        noAction ??
          (combat?.finisherDone ? 'Après une botte, plus d’attaque ce tour-ci' : undefined) ??
          (needsReload(me, a.weaponId) && left < 2
            ? 'Il faut la recharger : 2 actions en tout'
            : undefined) ??
          (a.requiresGrabbed && !grabbing
            ? 'Seulement contre une créature qu’il empoigne'
            : undefined),
        () => this.setMode({ kind: 'strike', weaponId: a.weaponId }),
        needsReload(me, a.weaponId)
          ? 'Recharge (1 action), puis tire (1 action).'
          : w.thrown && w.kind === 'ranged' && !comesBack(world, me, a.weaponId)
            ? 'Tombe près de la cible. On ramasse tout à la fin du combat.'
            : w.bomb
              ? w.shelf
                ? `Prise sur l’étagère : 1 action, 20 ft. ${bombText(t, a)}.`
                : `Préparer et lancer, 1 action, 20 ft. ${bombText(t, a)}.${w.bomb === 'vial' ? ' Ne coûte pas de bombe.' : ` Bombes restantes : ${dosesLeft(world, me)}.`}`
              : undefined,
      );
      if (needsReload(me, a.weaponId))
        add(
          'actions',
          `Recharger : ${w.name} ◆`,
          noAction,
          () => this.act({ type: 'reload', creatureId: me.id, weaponId: a.weaponId }),
          'Interagir, 1 action : elle sera prête pour le prochain tour.',
        );
      // Lot 9, étape 3 : lancer une arme tenue (dague, lance, gourdin).
      if (w.thrown && w.kind === 'melee' && usesHands(world, me) && me.held.includes(a.weaponId))
        add(
          'actions',
          `Lancer : ${w.name}`,
          noAction,
          () => this.setMode({ kind: 'strike', weaponId: a.weaponId, thrown: true }),
          t.abilities.thrownReturns
            ? `Frappe à distance (facteur de portée ${t.abilities.thrownReach ?? w.thrown} ft). La dague revient dans sa main. Si l’ombre est mieux placée, elle part de l’ombre.`
            : comesBack(world, me, a.weaponId)
              ? `Frappe à distance (facteur de portée ${w.thrown} ft, Force aux dégâts). Rune de retour : l’arme revient dans la main.`
              : `Frappe à distance (facteur de portée ${w.thrown} ft, Force aux dégâts). L’arme tombe près de la cible : il faudra la ramasser (ou attendre la fin du combat).`,
        );
    }
    if (me.id === this.state.survival?.heroId && hasKit(this.state, 'grisk')) {
      const free = shadeIsFree(this.state);
      const out = !!shadeOf(this.state);
      add(
        'actions',
        `Ombre${free ? '' : ' ◆'}`,
        free ? undefined : noAction,
        () => this.setMode({ kind: 'shade' }),
        `${out ? 'Déplacer son ombre' : 'Envoyer son ombre'} sur une case libre en vue. L’ennemi à son contact est pris au dépourvu contre lui. Un coup sur elle le blesse.`,
      );
      if (hasVariant(this.state, 'grisk', 'b'))
        add(
          'actions',
          'Échanger ◆',
          noAction ?? (out ? undefined : 'Son ombre n’est pas sortie'),
          () => this.act({ type: 'shade', creatureId: me.id, swap: true }),
          'Il prend la place de son ombre, et elle la sienne.',
        );
    }
    if (me.id === this.state.survival?.heroId && hasKit(this.state, 'cendre')) {
      const n = beatTargets(this.state, world).length;
      const cost = beatCost(this.state);
      add(
        'actions',
        'Battement ◆',
        noAction ?? beatProblem(this.state) ?? (n === 0 ? 'Aucun ennemi à portée' : undefined),
        () => this.act({ type: 'heartbeat', creatureId: me.id }),
        `Le cœur bat : ${beatDice(this.state)}d6 de feu à tous les ennemis à ${beatRange(this.state)} ft (Réflexes de base DD ${t.spellcasting?.dc ?? 10}).${cost ? ` Coûte ${cost} PV au cœur.` : ''} Maintenant : ${n === 0 ? 'personne' : `${n} ennemi${n > 1 ? 's' : ''}`}.`,
      );
    }
    if (me.id === this.state.survival?.heroId && hasKit(this.state, 'tropiqueur')) {
      const n = blazeTargets(this.state, world).length;
      const cost = blazeCost(this.state);
      add(
        'actions',
        `Le moulinet ${'◆'.repeat(cost)}`,
        (left < cost ? `Il faut ${cost} action${cost > 1 ? 's' : ''}` : undefined) ??
          litProblem(this.state) ??
          (n === 0 ? 'Aucun ennemi à portée' : undefined),
        () => this.act({ type: 'ignite', creatureId: me.id }),
        `${blazeDice(this.state)}d6 tranchants à tous les ennemis à ${blazeRange(this.state)} ft (Réflexes de base DD ${blazeDc(this.state)}). Une fois par round.${hasTrait(this.state, 'cuir-bouilli') ? '' : ' Ensuite, pris au dépourvu jusqu’à son prochain tour.'} Maintenant : ${n === 0 ? 'personne' : `${n} ennemi${n > 1 ? 's' : ''}`}.`,
      );
    }
    if (me.id === this.state.survival?.heroId && hasKit(this.state, 'garance')) {
      const cost = hornCost(this.state);
      const heard = hornTargets(this.state);
      add(
        'actions',
        `Sonner la charge ${cost ? '◆' : '(libre)'}`,
        (cost ? noAction : undefined) ?? hornProblem(this.state) ?? undefined,
        () => this.act({ type: 'horn', creatureId: me.id }),
        `+${hornBonus(this.state)} aux attaques et aux dégâts pendant ${hornRounds(this.state)} rounds, à ${hornRange(this.state)} ft : ${heard.map((c) => c.name).join(', ') || 'personne'}. Une fois par combat.`,
      );
    }
    if (me.id === this.state.survival?.heroId && hasVariant(this.state, 'locataire', 'a')) {
      const now = soulOf(this.state);
      add(
        'actions',
        'Passer la main ◆',
        noAction ?? (this.state.combat?.soulMoved ? 'Déjà fait ce tour-ci' : undefined),
        () =>
          this.openPopover(
            'À qui passer la main ?',
            SOUL_IDS.filter((id) => id !== now).map((id) => ({
              label: soulName(id),
              icon: SOUL_ICONS[id] ?? 'niveau',
              enabled: true,
              run: () => this.act({ type: 'soul', creatureId: me.id, to: id }),
            })),
          ),
        'Une autre âme prend le corps tout de suite, avec sa classe et ses armes. Une fois par tour.',
      );
    }
    if (me.id === this.state.survival?.heroId && hasKit(this.state, 'couturiere')) {
      const free = sewCost(this.state) === 0;
      const n = threadEnds(this.state);
      add(
        'actions',
        `Coudre${free ? '' : ' ◆'}`,
        free ? undefined : noAction,
        () => this.setMode({ kind: 'sew', picks: [] }),
        `Coudre ensemble ${n > 2 ? 'deux ou trois' : 'deux'} ennemis à ${sewRange(this.state)} ft : ce que l’un perd, l’autre en perd sa part. S’ils s’éloignent de plus de ${threadLength(this.state)} ft, le fil casse.${free ? ' Le premier fil de la vague ne coûte pas d’action.' : ''}${(this.state.combat?.threads ?? []).length >= maxThreads(this.state) ? ' L’ancien fil sera coupé.' : ''}`,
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
      // Un lanceur aux mains vides : la suivante se prend depuis le premier onglet.
      const next = !!w.thrown && !me.held.some((id) => !!WEAPONS[id]);
      add(
        next ? 'actions' : 'items',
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
        'Donner un objet à un allié au contact (1 action), prendre ou ranger une arme.',
      );
    add('move', 'Marcher', noAction ?? prone, () => this.setMode({ kind: 'auto' }));
    const freeStep = combat?.freeStep === me.id;
    add(
      'move',
      freeStep ? 'Second pas (gratuit)' : 'Faire un pas',
      (freeStep ? undefined : noAction) ?? prone,
      () => this.setMode({ kind: 'step' }),
    );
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
      t.abilities.greatLeap
        ? `Grand bond : ${t.abilities.greatLeap} ft pour ${t.abilities.quickJump ? 'une action' : '2 actions, 15 ft pour une seule'}, par-dessus les têtes, 5 ft plus haut au besoin. Il ne manque jamais le bord.`
        : `Bond : ${leapFeet(me, world)} ft en ligne droite ; on peut sauter plus bas (chute au-delà de 5 ft), pas plus haut.`,
    );
    add(
      'move',
      'Traverser',
      noAction ??
        prone ??
        (me.saddle ? 'Pas à cheval' : undefined) ??
        (tumbleOptions(this.state, world, me).length === 0
          ? 'Aucun ennemi dont on puisse traverser la case'
          : undefined),
      () => this.setMode({ kind: 'tumble' }),
      'Marcher en passant par la case d’un ennemi, qui compte double : Acrobaties contre son DD de Réflexes. Raté, on s’arrête devant lui.',
    );
    const melee = attacks.find((a) => weaponById(a.weaponId).kind === 'melee');
    if (t.abilities.viciousSwing && melee)
      add(
        'actions',
        'Coup brutal ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          (combat?.flourishUsed ? 'Une seule action de déluge par tour' : undefined),
        () => this.setMode({ kind: 'strike', weaponId: melee.weaponId, art: 'brutal' }),
        'Une Frappe avec un dé d’arme de plus. Elle compte pour deux attaques.',
      );
    if (t.abilities.dreadStance && !inStance(me))
      add(
        'actions',
        'Posture d’effroi ◆',
        noAction ?? undefined,
        () => this.act({ type: 'stance', creatureId: me.id }),
        'Intimidation. Réussite : jusqu’à la fin du combat, vous et les vôtres à 15 ft avez +1 aux dégâts par dé d’arme, et vos coups critiques effraient.',
      );
    if (t.abilities.cadence)
      add(
        'actions',
        'En cadence ◆',
        noAction ?? cadenceProblem(this.state, world, me) ?? undefined,
        () => this.act({ type: 'cadence', creatureId: me.id }),
        'Une fois par combat : chacun des vôtres à 15 ft a une action de plus à son prochain tour, pour Marcher. Qui s’en sert est ralenti 1 au tour d’après.',
      );
    if ((t.abilities.suddenCharge || (t.abilities.cavalierCharge && me.saddle)) && melee) {
      add(
        'actions',
        me.saddle ? 'Charge de cavalerie ◆◆' : 'Charge soudaine ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          prone ??
          (combat?.flourishUsed ? 'Une seule action de déluge par tour' : undefined),
        () => this.setMode({ kind: 'suddenCharge', weaponId: melee.weaponId }),
        'Deux actions Marcher, puis une Frappe au corps à corps.',
      );
    }
    if (t.abilities.defensiveAdvance && melee)
      add(
        'actions',
        'Avancée défensive ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          prone ??
          (me.shieldBroken ? 'Bouclier brisé' : undefined) ??
          (combat?.flourishUsed ? 'Une seule action de déluge par tour' : undefined),
        () => this.setMode({ kind: 'suddenCharge', weaponId: melee.weaponId, shield: true }),
        'Lever le bouclier et Marcher ; à l’arrivée, une Frappe au corps à corps si un ennemi est là.',
      );
    if (t.abilities.preciseStrike) {
      const blade = finisherWeapon(world, me);
      const spent = combat?.finisherDone ? 'Déjà une botte ce tour-ci' : undefined;
      add(
        'actions',
        'Feinter ◆',
        noAction,
        () => this.setMode({ kind: 'feint' }),
        `Duperie contre Perception, au contact : la cible est prise au dépourvu${hasPanache(me) ? '' : ', et il gagne du panache (bref s’il rate)'}.`,
      );
      const dice = t.abilities.preciseStrike;
      const tips = {
        confident: `Une Frappe avec ${dice}d6 dégâts de plus. Ratée, elle inflige quand même ${t.abilities.preciseFinisher ? `ces ${dice}d6` : 'la moitié de ces dés'}.`,
        impaling: `Une Frappe avec ${dice}d6 dégâts de plus, qui touche aussi l’ennemi juste derrière la cible, dans l’alignement.`,
        bleeding: `Une Frappe avec ${dice}d6 dégâts de plus ; touchée, la cible saigne de ${dice}d6 par tour.`,
      };
      for (const kind of finishersOf(world, me))
        add(
          'actions',
          `${FINISHER_NAMES[kind]} ◆`,
          noAction ?? spent ?? finisherBlocked(this.state, world, me) ?? undefined,
          () => this.setMode({ kind: 'strike', weaponId: blade ?? '', art: kind }),
          `${tips[kind]} Dépense le panache ; plus d’attaque ensuite ce tour-ci.`,
        );
    }
    if (t.abilities.twinShot)
      add(
        'actions',
        'Lame et carreau ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
          twinProblem(this.state, world, me, []) ??
          undefined,
        () => {
          const arms = twinArms(world, me);
          if (arms)
            this.setMode({
              kind: 'multishot',
              weaponId: arms.blade,
              count: 2,
              picks: [],
              bolt: arms.bolt,
            });
        },
        'Une Frappe d’épée au contact, puis un tir d’arbalète, sur la même cible ou sur une autre. Le malus d’attaques multiples ne vient qu’après. L’arbalète se recharge toute seule au début de son tour.',
      );
    if (t.abilities.extravagantParry)
      add(
        'actions',
        'Parade extravagante ◆',
        noAction ?? parryBlocked(world, me) ?? undefined,
        () => this.act({ type: 'extravagantParry', creatureId: me.id }),
        '+2 à la CA jusqu’à son prochain tour (+1 sans main libre). Un ennemi qui le rate lui donne du panache.',
      );
    if (t.abilities.flurryOfBlows)
      add(
        'actions',
        'Déluge de coups ◆',
        noAction ?? flurryBlocked(this.state, world, me) ?? undefined,
        () => this.setMode({ kind: 'strike', weaponId: 'bandelettes', art: 'flurry' }),
        `Deux Frappes à mains nues sur la même cible, une fois par tour. Si elle tombe au premier coup, le second va à un voisin.${t.abilities.stunningBlows ? ` S’il la blesse : Vigueur DD ${t.classDc ?? 10}, ou étourdie 1.` : ''}`,
      );
    if (t.abilities.tigerSlash)
      add(
        'actions',
        'Entaille du tigre ◆◆',
        (left < 2 ? 'Il faut 2 actions' : undefined) ?? slashBlocked(world, me) ?? undefined,
        () => this.setMode({ kind: 'strike', weaponId: 'bandelettes', art: 'slash' }),
        'Une Frappe avec deux dés de plus ; touchée, la cible est repoussée de 5 ft.',
      );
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
        'Interagir (1 action, manipulation : peut provoquer une Frappe réactive). Fermée, la porte arrête le passage, la vue et les tirs ; l’ennemi peut l’ouvrir ou la briser (Solidité 5, 20 PV).',
      );
    }
    // Porte fermée à côté : la barrer (1 action, 1 pièce) pour que l'ennemi doive la briser.
    if (door && !door.doorOpen && this.state.survival?.works)
      add(
        'actions',
        'Barrer la porte',
        noAction ??
          (door.barred
            ? 'Déjà barrée'
            : !canOpenDoors(world, me)
              ? 'Il faut des mains'
              : (this.state.survival.works.points ?? 0) < BAR_COST
                ? 'Pas assez de pièces de construction'
                : undefined),
        () => this.act({ type: 'barDoor', creatureId: me.id, doorId: door.id }),
        '1 action et 1 pièce de construction. L’ennemi ne peut plus l’ouvrir : il doit la briser (Solidité 5, 20 PV). Vous, vous l’ouvrez comme avant.',
      );
    // Étape D : baliste voisine (tirer, recharger) et échelle à renverser.
    const ballista = summoned ? undefined : ballistaInReach(this.state, me);
    if (ballista) {
      const hands = prone ?? (canOpenDoors(world, me) ? undefined : 'Il faut des mains');
      if (ballistaLoaded(ballista) || engineSpent(this.state, ballista))
        add(
          'actions',
          'Tirer à la baliste ◆',
          noAction ??
            hands ??
            engineProblem(this.state, ballista, 'La baliste')?.replace(/\.$/, ''),
          () => this.setMode({ kind: 'ballista', ballistaId: ballista.id }),
          '1 action. Portée 120 ft, 3d8 + 4 perforants ; critique : double, et repoussé de 10 ft. Un tir par round, puis 3 actions pour recharger, à plusieurs ou sur plusieurs tours.',
        );
      if (!ballistaLoaded(ballista))
        add(
          'actions',
          `Recharger la baliste (${reloadLeft(this.state, ballista)}) ◆`,
          noAction ?? hands,
          () => this.act({ type: 'reloadBallista', creatureId: me.id, ballistaId: ballista.id }),
          'Interagir (1 action, manipulation). Le nombre est celui des actions qui restent avant le prochain tir : n’importe qui peut s’y mettre.',
        );
    }
    const flamer = summoned ? undefined : flamerInReach(this.state, me);
    if (flamer) {
      const hands = prone ?? (canOpenDoors(world, me) ? undefined : 'Il faut des mains');
      add(
        'actions',
        'Lance-flammes ◆',
        noAction ??
          hands ??
          engineProblem(this.state, flamer, 'Le lance-flammes')?.replace(/\.$/, ''),
        () => this.setMode({ kind: 'flame', engineId: flamer.id }),
        `1 action. Cône de feu de ${FLAMER_FEET} ft : ${flamerDice(this.state)}d6, Réflexes de base DD ${flamerDc(this.state)}, la caisse des chars comprise. Brûle aussi vos alliés. Un tir par round, puis 3 actions pour recharger, à plusieurs ou sur plusieurs tours.`,
      );
      if (!engineLoaded(flamer))
        add(
          'actions',
          `Recharger le lance-flammes (${reloadLeft(this.state, flamer)}) ◆`,
          noAction ?? hands,
          () => this.act({ type: 'reloadBallista', creatureId: me.id, ballistaId: flamer.id }),
          'Interagir (1 action, manipulation). Le nombre est celui des actions qui restent avant le prochain tir : n’importe qui peut s’y mettre.',
        );
    }
    const thrower = summoned ? undefined : catapultInReach(this.state, me);
    if (thrower)
      add(
        'actions',
        `Catapulte (${shellsLeft(this.state)}) ◆◆`,
        noAction ??
          prone ??
          (canOpenDoors(world, me) ? undefined : 'Il faut des mains') ??
          catapultProblem(this.state, thrower)?.replace(/\.$/, '') ??
          (left < 2 ? 'Il faut 2 actions' : undefined),
        () => this.setMode({ kind: 'shell', engineId: thrower.id }),
        `2 actions, une fois par combat, une munition. Explose à ${shellRadius(this.state)} ft autour du point choisi, de ${CATAPULT_NEAR} à ${CATAPULT_FAR} ft : ${shellDice(this.state)}d6 de feu, Réflexes de base DD ${shellDc(this.state)}, la caisse des chars comprise. Brûle aussi les vôtres.`,
      );
    // Chaudron voisin, et ouvrages à réparer.
    const cauldron = summoned ? undefined : cauldronInReach(this.state, me);
    const noHands = canOpenDoors(world, me) ? undefined : 'Il faut des mains';
    const twoActions = left < 2 ? 'Il faut 2 actions' : undefined;
    if (cauldron)
      add(
        'actions',
        'Verser l’huile ◆◆',
        noHands ??
          (cauldronFull(cauldron)
            ? undefined
            : 'Le chaudron est vide jusqu’à la prochaine vague') ??
          twoActions,
        () => this.setMode({ kind: 'oil', cauldronId: cauldron.id }),
        `Interagir (2 actions). ${OIL_DICE}d6 de feu sur 4 cases à ${OIL_RANGE} ft, par-dessus les portes. Réflexes de base DD ${OIL_DC}. Brûle aussi vos alliés. Une fois par vague.`,
      );
    // Mécanisme de la carte (boule de pierre, lustre) : ses cases s'allument au survol.
    const work = summoned ? undefined : leverInReach(this.state, me);
    const lever = work && leverOf(this.state, work);
    if (work && lever) {
      const why =
        noHands ??
        (leverReady(work) ? undefined : 'Déjà servi : remonté après la vague') ??
        twoActions;
      const seen = leverHits(this.state, lever).filter(
        (c) => c.side === 'party' || knowsWhere(detectionOf(this.state, world, me, c)),
      );
      const foes = seen.filter((c) => c.side === 'enemy').length;
      const friends = seen.filter((c) => c.side === 'party').map((c) => c.name);
      const { count, sides, type } = lever.dice;
      list.push({
        tab: 'actions',
        label: `${lever.action} ◆◆`,
        enabled: !why,
        ...(why ? { why } : {}),
        tip: `${lever.action}\nInteragir (2 actions), une fois par vague\nTouchés maintenant : ${foes} ennemi${foes > 1 ? 's' : ''} en vue${friends.length ? `, et ${friends.join(', ')} (allié !)` : ''}\n${count}d${sides} ${type === 'fire' ? 'de feu' : 'contondants'}, Réflexes de base DD ${lever.dc}${lever.prone ? ' ; à terre sur un échec' : ''}`,
        run: () => this.act({ type: 'pullLever', creatureId: me.id, leverId: work.id }),
        hover: (over) => this.game.events.emit('mark-cells', over ? leverCells(lever) : null),
      });
    }
    const broken = summoned ? [] : repairsInReach(this.state, world, me);
    if (broken.length > 0) {
      const pieces = this.state.survival?.works?.points ?? 0;
      const variants = broken.map((w): ActionButton => {
        const why = repairProblem(this.state, world, me, w.id) ?? twoActions;
        return {
          label: `${w.name} · ${w.hp} PV`,
          enabled: !why,
          ...(why ? { why } : {}),
          run: () => this.act({ type: 'repairWork', creatureId: me.id, workId: w.id }),
          hover: (over) => this.game.events.emit('mark-cells', over ? [w.pos] : null),
        };
      });
      list.push(
        this.choiceButton(
          'Réparer ◆◆',
          'Réparer quoi ?',
          isChallenger(this.session.state)
            ? `Interagir (2 actions) : ${REPAIR_COST} pièces rendent ${REPAIR_HP} PV à un ouvrage ; le cœur coûte 1 pièce par PV (${REPAIR_HP} au plus). Il vous en reste ${pieces}.`
            : `Interagir (2 actions) : ${REPAIR_COST} pièces de construction rendent ${REPAIR_HP} PV. Il vous en reste ${pieces}.`,
          variants,
          'actions',
          'reparer',
        ),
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
    if (!summoned && this.state.road) this.roadActions(me, list, noAction);
    // Carte des ponts : toujours là, avec ce qui manque et qui tomberait.
    const bridges = !summoned && this.state.survival ? survivalMapOf(this.state).bridges : [];
    if (bridges.length > 0) {
      const options = bridges.map((b): ActionButton => {
        const why =
          (left < 2 ? 'Il faut 2 actions' : undefined) ??
          (canOpenDoors(world, me) ? undefined : 'Il faut des mains') ??
          cutBridgeProblem({ s: this.state, world }, me, b.id) ??
          undefined;
        const on = onBridge(this.state, b).filter((c) => !this.hidden.has(c.id));
        const who = on.map((c) => `${c.name}${c.side === 'party' ? ' (allié !)' : ''}`).join(', ');
        return {
          label: `${b.name.charAt(0).toUpperCase()}${b.name.slice(1)} · ${why ? why.replace(/\.$/, '') : who || 'personne dessus, en vue'}`,
          enabled: !why,
          ...(why ? { why } : {}),
          tip: `Couper le ${b.name}\n${who ? `Tombent avec lui : ${who}` : 'Personne dessus, à votre connaissance'}\nRéflexes DD ${GRAB_EDGE_DC} pour se rattraper, sinon chute de ${CHASM_FEET} ft : ${CHASM_FEET / 2} dégâts`,
          run: () => this.act({ type: 'cutBridge', creatureId: me.id, bridgeId: b.id }),
          hover: (over) =>
            this.game.events.emit(
              'mark-cells',
              over ? b.cells.map(([x, y]) => ({ x, y, layer: 1 })) : null,
            ),
        };
      });
      const ok = options.some((o) => o.enabled);
      list.push({
        tab: 'actions',
        label: 'Couper un pont ◆◆ ▸',
        enabled: ok,
        ...(ok ? {} : { why: options.map((o) => o.label).join('\n') }),
        tip: 'Interagir (2 actions). Le pont tombe avec tout ce qui est dessus, jusqu’à la fin de la vague. Il en faut toujours un debout.',
        run: () => this.openPopover('Couper quel pont ?', options),
      });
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
    if (t.abilities.pointBlank && !inStance(me))
      add(
        'actions',
        'Posture ◆',
        noAction ?? stanceProblem(world, me) ?? undefined,
        () => this.act({ type: 'stance', creatureId: me.id }),
        'Posture à bout portant, jusqu’à la fin du combat : +2 dégâts dans le premier facteur de portée ; avec un arc long, plus de malus de salve.',
      );
    if (t.abilities.tigerStance && !inStance(me))
      add(
        'actions',
        'Posture du tigre ◆',
        noAction ?? stanceProblem(world, me) ?? undefined,
        () => this.act({ type: 'stance', creatureId: me.id }),
        'Jusqu’à la fin du combat : griffes 1d8 tranchant (au lieu de poings 1d6), saignement 1d4 au critique, et deux pas pour une action.',
      );
    for (const n of [2, 3] as const) {
      if (!ranged || (n === 2 ? !t.abilities.doubleShot : !t.abilities.tripleShot)) continue;
      const why =
        (left < n ? `Il faut ${n} actions` : undefined) ??
        multishotProblem(this.state, world, me, ranged.weaponId, n, []) ??
        undefined;
      add(
        'actions',
        `${n === 2 ? 'Double' : 'Triple'} tir ${'◆'.repeat(n)}`,
        why,
        () => this.setMode({ kind: 'multishot', weaponId: ranged.weaponId, count: n, picks: [] }),
        n === 3
          ? 'Trois flèches, à −4 chacune, sur une à trois cibles. Le malus d’attaques multiples ne vient qu’après.'
          : `Deux flèches, à −2 chacune, sur ${t.abilities.tripleShot ? 'une ou deux cibles' : 'deux cibles différentes'}. Le malus d’attaques multiples ne vient qu’après.`,
      );
    }
    // Lot 10, étape 4 : objets portés à activer (une fois par combat).
    for (const w of wornOf(me)) {
      if (!w.activation) continue;
      const cost = w.activation.actions;
      const why =
        (left < cost ? `Il faut ${cost} action${cost > 1 ? 's' : ''}` : undefined) ??
        ((me.itemUses ?? []).includes(w.id) ? 'Déjà utilisé pendant ce combat' : undefined) ??
        (w.id === BANDOLIER && !(me.dropped ?? []).length ? 'Aucune arme au sol' : undefined);
      add(
        'items',
        `${w.activation.label} ${'◆'.repeat(cost)}`,
        why,
        () =>
          ['bracelet-vitesse', 'sandales-ailees', BANDOLIER].includes(w.id)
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
    if (me.dread?.sustainedRound !== undefined) {
      const { spellId, label, sustainedRound } = me.dread;
      add(
        'spells',
        `Maintenir : ${label} ◆`,
        noAction ??
          (sustainedRound >= (combat?.round ?? 0) ? 'Déjà maintenue ce round-ci' : undefined),
        () => this.act({ type: 'sustain', creatureId: me.id, spellId }),
        'Sans cette action avant la fin du tour, le sort prend fin.',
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
    // Flamme flottante, Invocation d'esprits : la zone va vers l'ennemi le plus proche.
    for (const z of this.state.zones) {
      if (z.casterId !== me.id || z.sustainedRound === undefined || !z.spellId) continue;
      const spellId = z.spellId;
      const name = ZONE_NAMES[z.kind];
      add(
        'actions',
        `Maintenir : ${name.replace(/^(la|le|les) /, '')} ◆`,
        noAction ??
          (z.sustainedRound >= (combat?.round ?? 0)
            ? 'Déjà lancé ou maintenu ce round-ci'
            : undefined),
        () => this.act({ type: 'sustain', creatureId: me.id, spellId }),
        `Avance de ${z.kind === 'flame' ? 10 : 30} ft vers l’ennemi le plus proche et blesse qui s’y trouve. Sans Maintenir ce round-ci, le sort prend fin.`,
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

  /** Don Assurance : les manœuvres sans dé. */
  private assured = false;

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
      reposition:
        'Athlétisme contre le DD de Vigueur. Réussite : vous mettez la cible sur une case voisine, à portée de bras ; critique : à 10 ft ; échec critique : c’est elle qui vous déplace. Une main libre, ou la tenir déjà. On ne jette personne dans le vide ainsi : pour cela, Pousser.',
      disarm:
        'Athlétisme contre le DD de Réflexes (entraîné seulement). Réussite : −2 avec son arme jusqu’au début de son tour ; critique : il la lâche à ses pieds.',
    };
    for (const kind of ['trip', 'grapple', 'shove', 'reposition', 'disarm'] as const) {
      const why =
        noAction ??
        (kind === 'disarm' && t.athletics === undefined
          ? 'Il faut être entraîné en Athlétisme'
          : undefined) ??
        (!hasFreeHand(world, me) &&
        !maneuverWeapon(world, me, kind) &&
        !(kind === 'shove' && t.abilities.shoveArmed) &&
        !(kind === 'reposition' && this.state.creatures.some((o) => o.restraint?.by === me.id))
          ? 'Il faut une main libre (ou une arme dotée de ce trait)'
          : undefined);
      list.push({
        tab: 'maneuvers',
        label: MANEUVER_LABELS[kind],
        enabled: !why,
        ...(why ? { why } : {}),
        tip: tips[kind],
        run: () =>
          this.setMode({
            kind: 'maneuver',
            maneuver: kind,
            ...(this.assured && t.abilities.assurance ? { assured: true } : {}),
          }),
      });
    }
    if (t.abilities.assurance)
      list.push({
        tab: 'maneuvers',
        label: `Assurance : ${this.assured ? 'oui' : 'non'}`,
        enabled: true,
        tip: `Pour les manœuvres : pas de dé, mais ${assuredTotal(world, me) ?? 10}, sans bonus ni malus. Un clic pour changer.`,
        run: () => {
          this.assured = !this.assured;
          this.setMode({ kind: 'auto' });
        },
      });
    if (t.abilities.clearTheWay) {
      const why =
        (left < 2 ? 'Il faut 2 actions' : undefined) ??
        clearProblem(this.state, world, me) ??
        undefined;
      list.push({
        tab: 'maneuvers',
        label: 'Déblayer ◆◆',
        enabled: !why,
        ...(why ? { why } : {}),
        tip: 'Pousser jusqu’à cinq ennemis à votre contact, chacun son jet, avec le même malus. Qui bascule est perdu.',
        run: () => this.act({ type: 'clearTheWay', creatureId: me.id }),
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
        if (this.mode.art)
          return `${ART_NAMES[this.mode.art]} : cliquez sur un ennemi au contact (Échap pour annuler)`;
        if (weaponById(this.mode.weaponId).bomb)
          return `${weaponById(this.mode.weaponId).name} : cliquez sur une créature (Échap pour annuler)`;
        return this.mode.thrown
          ? `Lancer (${weaponById(this.mode.weaponId).name}) : cliquez sur une créature (Échap pour annuler)`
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
      case 'flame':
        return 'Lance-flammes : visez une direction (cône de 25 ft ; Échap pour annuler)';
      case 'shell':
        return 'Catapulte : visez un char ou un wagon (tout brûle autour, alliés compris ; Échap pour annuler)';
      case 'oil':
        return 'Huile bouillante : visez une case à 15 ft du chaudron ou moins (la zone couvre 4 cases ; Échap pour annuler)';
      case 'demoralize':
        return 'Démoraliser : cliquez sur un ennemi à 30 ft ou moins (Échap pour annuler)';
      case 'tumble':
        return 'Traverser : cliquez sur une case en surbrillance, de l’autre côté d’un ennemi (Échap pour annuler)';
      case 'maneuver':
        if (this.mode.grab)
          return 'Repositionner : cliquez sur la case où le mettre (Échap pour annuler)';
        return `${MANEUVER_LABELS[this.mode.maneuver]} : cliquez sur un ennemi au contact (Échap pour annuler)`;
      case 'feint':
        return 'Feinter : cliquez sur un ennemi au contact (Échap pour annuler)';
      case 'recall':
        return 'Se souvenir : cliquez sur un ennemi en vue, ou sur son portrait (Échap pour annuler)';
      case 'delay':
        return 'Retarder : cliquez la créature après laquelle jouer, sur la carte ou dans la barre d’initiative (Échap pour annuler)';
      case 'huntPrey':
        return 'Chasser une proie : cliquez sur une créature (Échap pour annuler)';
      case 'sew':
        return this.mode.picks.length === 0
          ? 'Coudre : cliquez sur le premier ennemi (Échap pour annuler)'
          : 'Coudre : cliquez sur l’ennemi à lui coudre (Échap pour annuler)';
      case 'multishot':
        if (this.mode.bolt)
          return this.mode.picks.length === 0
            ? 'Lame et carreau : cliquez sur la cible de l’épée, au contact (Échap pour annuler)'
            : 'Lame et carreau : cliquez sur la cible du carreau, la même ou une autre (Échap pour annuler)';
        return `${this.mode.count === 3 ? 'Triple' : 'Double'} tir : cliquez sur la cible de la flèche ${this.mode.picks.length + 1} sur ${this.mode.count} (Échap pour annuler)`;
      case 'shade':
        return 'Ombre : cliquez sur une case libre en vue (Échap pour annuler)';
      case 'leap':
        if (this.mode.how)
          return `${this.mode.how === 'ramp' ? 'Tremplin' : 'Filin'} : cliquez sur une case en surbrillance (Échap pour annuler)`;
        return 'Sauter : cliquez sur une case en surbrillance (Échap pour annuler)';
      case 'suddenCharge':
        if (this.mode.shield)
          return 'Avancée défensive : cliquez sur un ennemi à frapper, ou sur une case où aller (Échap pour annuler)';
        return 'Charge soudaine : cliquez sur un ennemi à deux actions Marcher ou moins (Échap pour annuler)';
      case 'battleMedicine':
        return 'Médecine de guerre : cliquez sur un allié au contact, ou sur vous (Échap pour annuler)';
      case 'item':
        return this.mode.itemId === 'gants-guerisseur'
          ? 'Toucher guérisseur : cliquez sur un allié au contact (Échap pour annuler)'
          : 'Masque de démon : cliquez sur une créature à 30 ft (Échap pour annuler)';
      case 'spell': {
        const spell = spellForm(spellById(this.mode.spellId), this.mode.actions);
        if (spell.targeting === 'summon')
          return `${spell.name} : cliquez sur une case libre à 30 ft (Échap pour annuler)`;
        const what =
          spell.targeting === 'cone'
            ? 'visez une direction'
            : spell.targeting === 'point'
              ? spell.id === 'light'
                ? 'cliquez sur une case (un allié qui s’y tient porte la lumière)'
                : spell.id === 'translocate'
                  ? 'cliquez sur la case où vous téléporter'
                  : 'cliquez sur une case'
              : spell.targeting === 'wall'
                ? 'cliquez là où passe le mur, en travers de votre visée (R : le tourner)'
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
                            : spell.id === 'forceBarrage'
                              ? 'un clic par projectile (Maj + clic : tous ceux qui restent)'
                              : this.mode.picks.length > 0
                                ? 'cliquez une 2e cible, ou la même pour une seule'
                                : 'cliquez sur une créature (alliés compris)';
        return `${spell.name} : ${what} (Échap pour annuler)`;
      }
    }
  }

  private refresh(): void {
    // Un dé roule : la barre garde ce qu'elle montrait.
    if (diceHeld()) return;
    const { width, height } = this.scale;
    const combat = this.state.combat;
    if (combat) this.turnSince(combat.activeId);
    this.initiative.removeAll(true);
    this.actionBar.removeAll(true);
    this.cardRects.clear();
    if (this.tipHeld) {
      this.tipHeld = false;
      this.tooltip.setVisible(false);
    }
    this.game.events.emit('mark-cells', null);
    this.buttons = [];
    this.buttonX = [];
    this.letterX.clear();

    this.barHeight = 0;
    const hudRects: { x: number; y: number; w: number; h: number }[] = [];
    let menuOpen = false;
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
          me.summon
            ? 'Rendre la main\n(Entrée)'
            : this.askedEnd(me.id)
              ? 'Finir quand\nmême ?'
              : aiming
                ? 'Finir\nle tour'
                : 'Fin du tour\n(Entrée)',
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
        menuOpen = true;
      }
    }
    // Le bandeau du héros (ui/heroStrip.ts) laisse la place au petit menu.
    this.game.events.emit('hud-popover', menuOpen);
    if (!this.activeMember()) this.registry.set('actionLetters', '');
    this.registry.set('hudRects', hudRects);
    this.registry.set('hudBarHeight', this.barHeight);

    // Le bandeau de la run et les panneaux se rangent entre les deux barres.
    const under = combat ? initY + INITIATIVE_H : 0;
    const bars = UI_BAR_HEIGHT + this.barHeight;
    document.documentElement.style.setProperty('--sous-initiative', `${under + 4}px`);
    document.documentElement.style.setProperty('--sur-barres', `${bars + 8}px`);

    // Journal (C9, C15) : la partie en ligne garde son cadre en haut à droite.
    const net = document.querySelector('.net-panel')?.getBoundingClientRect();
    this.journalDirty = true;
    this.journal.show(
      combat ? this.logOpen : this.logOpenExplore,
      Math.max(combat ? under + 10 : 52, net ? Math.ceil(net.bottom) + 8 : 0),
      bars + 8,
    );
    this.releaseCard(initY);
    this.tooltip.place(bars, hudRects);
    this.banner.setPosition(width / 2, height * 0.3);
    this.endPanel.setPosition(width / 2, height * 0.42);
    this.sheet.layout(combat ? under + 10 : 48, bars + 8);
  }

  /** Portrait survolé mort, caché ou déplacé : son infobulle et son cadre s'en vont avec lui. */
  private releaseCard(top: number): void {
    if (!this.card) return;
    const r = this.cardRects.get(this.card.id);
    const p = this.input.activePointer;
    const on = r && p.x >= r.x && p.x <= r.x + r.w && p.y >= top && p.y <= top + INITIATIVE_H;
    if (!on) this.hoverCard(null);
  }

  /** Barre d'initiative (C3), compacte : nom, PV (ou état), barre de vie. */
  private drawInitiative(combat: NonNullable<GameState['combat']>, width: number): void {
    // Les morts en sortent ; les créatures convoquées suivent leur lanceur (lot 7).
    let ids = combat.order
      .filter((id) => {
        const c = this.creature(id);
        return !c?.dead && !(c?.side === 'enemy' && (c.hp <= 0 || c.leftBehind));
      })
      .flatMap((id) => [id, ...summonsOf(this.state, id).map((c) => c.id)]);
    // En ligne, le cadre de la partie occupe le coin en haut à droite.
    const reserved = this.session.online ? NET_PANEL_W : 0;
    const gap = 4;
    // Au-delà de 18, les cartes rapetissent un peu plus à chaque combattant, jamais sous les boutons.
    const widthOf = (n: number): number => {
      const full = Math.min(
        74,
        Math.floor((width - 180 - reserved) / Math.min(18, Math.max(1, n))) - gap,
      );
      const fit = Math.floor((width - 180 - reserved) / Math.max(1, n)) - gap;
      return Math.max(26, Math.min(full, fit));
    };
    let cardW = widthOf(ids.length);
    let x0 = Math.round((width - reserved) / 2 - (ids.length * (cardW + gap)) / 2);
    // Pendant un round, chaque carte garde sa place : qui meurt reste, grisé, jusqu'au suivant.
    const key = `${width}|${combat.round}`;
    {
      if (this.strip?.key === key) {
        // Un voleur qui s'est enfui la quitte tout de suite.
        const kept = this.strip.ids.filter((id) => {
          const c = this.creature(id);
          return !!c && !(c.side === 'enemy' && c.leftBehind && !c.dead);
        });
        const fresh = ids.filter((id) => !kept.includes(id));
        // Quelqu'un a retardé son tour : l'ordre a changé, on le redessine.
        const same =
          kept.filter((id) => ids.includes(id)).join() ===
          ids.filter((id) => kept.includes(id)).join();
        if (
          same &&
          this.strip.x0 + (kept.length + fresh.length) * (this.strip.cardW + gap) < width
        ) {
          ids = [...kept, ...fresh];
          cardW = this.strip.cardW;
          x0 = this.strip.x0;
        }
      }
      this.strip = { key, ids, cardW, x0 };
    }
    const h = Math.round(INITIATIVE_H * Math.min(1, Math.max(0.68, cardW / 66)));
    const small = cardW < 48;
    // Le round a sa place sous le bouton Menu : une barre pleine ne le cache plus.
    this.initiative.add(
      this.add
        .text(12, 40, `Round ${combat.round}`, {
          fontFamily: FONT_TITLE,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f3d68c',
        })
        .setOrigin(0, 0),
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
        box.on('pointerover', () => {
          this.tipHeld = true;
          this.tooltip
            .setVisible(true)
            .setText(
              this.mode.kind === 'delay'
                ? 'Jouer après cette créature, que vous ne voyez pas.'
                : 'Quelque chose que vous ne voyez pas joue à ce rang.',
            );
        });
        box.on('pointerout', () => {
          this.tipHeld = false;
          this.tooltip.setVisible(false);
        });
        this.initiative.add([box, q]);
        return;
      }
      // En visée : le portrait d'un allié est cerné de vert, celui qu'on ne peut pas viser est éteint.
      const aiming = this.mode.kind !== 'auto' && !!this.activeMember();
      const veto = aiming ? this.vetoes.get(id) : undefined;
      const friend = aiming && c.side === 'party' && id !== combat.activeId;
      const color = c.side === 'enemy' ? 0x5a1f1c : 0x2b2018;
      if (!c.dead) this.cardRects.set(id, { x, w: cardW });
      const box = this.add
        .rectangle(x, 0, cardW, h, color, 0.95)
        .setOrigin(0, 0)
        .setStrokeStyle(active || friend ? 3 : 1, active ? 0xffe9ae : friend ? 0x5fd66a : 0x6b5330);
      // Habillage : portrait peint, texte sur un bandeau sombre en bas de la carte.
      const art = portraitOf(this, c, heroLook(this.state));
      const face = art ? [addPortrait(this, art, x + 1, 1, cardW - 2, h - 36)] : [];
      const out = c.dead || !!c.leftBehind || (c.side === 'enemy' && c.hp <= 0);
      if (out) for (const f of face) f.setTint(0x555555);
      // Deux portraits se ressemblent parfois : chacun des vôtres a son cadre.
      const frame =
        c.side === 'party' && !c.npcAlly && !c.structure
          ? [
              this.add
                .rectangle(x + 2, 2, cardW - 4, h - 4)
                .setOrigin(0, 0)
                .setStrokeStyle(2, characterColor(c.id)),
            ]
          : [];
      const strip = this.add
        .rectangle(x + 1, h - (small ? 30 : 37), cardW - 2, small ? 29 : 36, 0x15100c, 0.72)
        .setOrigin(0, 0);
      // Même étiquette que sous la figurine : seule si la carte est étroite, sinon dans un coin.
      const short =
        c.side === 'party' && !c.npcAlly && !c.summon
          ? c.name
          : labelAmong(c, this.state.creatures);
      const name = this.add
        .text(
          x + cardW / 2,
          h - (small ? 29 : 35),
          cardW < 70 ? fitName(short, cardW) : fitName(c.name, cardW),
          {
            ...FONT,
            fontSize: small ? '10px' : '12px',
            color: c.side === 'enemy' ? '#ffb3ab' : c.npcAlly ? '#b9c8dc' : nameColor(c.id),
          },
        )
        .setOrigin(0.5, 0);
      const tag =
        cardW < 70 || short === c.name
          ? []
          : [
              this.add.text(x + 3, 3, short, {
                ...FONT,
                fontSize: '11px',
                color: '#ffffff',
                backgroundColor: 'rgba(16,11,7,0.75)',
                padding: { x: 3, y: 1 },
              }),
            ];
      const delayed = (combat.delayed ?? []).some((d) => d.id === id);
      const flag = delayed
        ? 'Retarde'
        : c.dying > 0
          ? `Mourant ${c.dying}`
          : c.asleep
            ? 'Endormi'
            : c.prone
              ? 'À terre'
              : c.broken === 'flee'
                ? 'Fuit'
                : c.broken === 'yield'
                  ? 'Se rend'
                  : '';
      const max = maxHpOf(this.session.world, c);
      const hp = this.add
        .text(
          x + cardW / 2,
          h - (small ? 18 : 21),
          c.dead || !!c.leftBehind || (c.side === 'enemy' && c.hp <= 0)
            ? c.companion && this.state.road
              ? 'À terre'
              : c.leftBehind
                ? 'Parti'
                : c.fallen
                  ? 'Tombé'
                  : 'Mort'
            : small
              ? `${c.hp}`
              : isRiding(c)
                ? 'aux rênes'
                : flag ||
                  `${c.hp}${c.tempHp ? ` +${c.tempHp}` : ''}/${max}${cardW < 60 || c.tempHp ? '' : ' PV'}`,
          {
            ...FONT,
            fontSize: small ? '10px' : '12px',
            color: flag ? '#ff8a80' : c.tempHp ? '#a9d4ff' : '#ffffff',
          },
        )
        .setOrigin(0.5, 0);
      // Rien ne l'atteint : pas de barre de vie.
      const ratio = isRiding(c) ? 0 : Math.max(0, c.hp / max);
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
        if (p.rightButtonDown()) this.sheet.show(c.id);
        else this.game.events.emit('card-click', c.id);
      });
      box.on('pointerover', () =>
        this.hoverCard({
          id: c.id,
          text: `${veto ? `Hors d’atteinte : ${veto}\n` : ''}${friend && !veto ? 'Allié\n' : ''}${c.name} — initiative ${combat.initiative[id] ?? '?'}${c.tempHp ? ` · +${c.tempHp} PV temporaires` : ''}${statusText(c) ? `\n${statusText(c)}` : ''}\nClic : viser, ou centrer la vue · Clic droit : fiche`,
        }),
      );
      box.on('pointerout', () => this.hoverCard(null));
      if (veto) for (const f of face) f.setTint(0x4a4a4a);
      if (veto) for (const o of [...face, ...tag, name, hp, bar]) o.setAlpha(0.5);
      if (delayed) for (const o of [...face, ...tag, name, hp, bar]) o.setAlpha(0.55);
      // Il a pris quelque chose à vous : on doit savoir lequel rattraper.
      const loot =
        !out && c.carries && c.carries.works > 0 && this.textures.exists('ico-sac')
          ? [
              this.add.image(x + cardW - 14, 14, 'ico-sac').setDisplaySize(22, 22),
              this.add.rectangle(x + cardW - 14, 14, 24, 24).setStrokeStyle(1.5, 0xe0574a),
            ]
          : [];
      // Il fuit ou se rend : un bandeau en travers du portrait, et le reste en gris.
      const quits =
        c.broken && !out
          ? [
              this.add.rectangle(
                x + cardW / 2,
                24,
                cardW,
                17,
                c.broken === 'yield' ? 0xe9e2cf : 0xd9a441,
              ),
              this.add
                .text(
                  x + cardW / 2,
                  24,
                  c.broken === 'yield' ? (small ? 'Rendu' : 'Se rend') : 'Fuit',
                  {
                    ...FONT,
                    fontSize: small ? '10px' : '12px',
                    color: '#241a12',
                    fontStyle: 'bold',
                  },
                )
                .setOrigin(0.5),
            ]
          : [];
      if (quits.length > 0) for (const f of face) f.setAlpha(0.55);
      this.initiative.add([
        box,
        ...face,
        ...tag,
        strip,
        name,
        hp,
        bar,
        ...frame,
        ...loot,
        ...quits,
      ]);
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
    // Quatre ou cinq actions (Maître Sourcil, Sablier fendu…) : des losanges plus serrés.
    const shown = Math.max(3, Math.min(5, combat.actionsLeft));
    const size = shown > 4 ? 6 : shown > 3 ? 7 : 8;
    for (let i = 0; i < shown; i++) {
      const cx = shown > 3 ? 13 + (i * 60) / (shown - 1) : 22 + i * 22;
      const cy = 18;
      pips.fillStyle(i < combat.actionsLeft ? 0xe2b857 : 0x6b5330, 1);
      pips.fillPoints(
        [
          { x: cx, y: cy - size },
          { x: cx + size, y: cy },
          { x: cx, y: cy + size },
          { x: cx - size, y: cy },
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
    this.registry.set(
      'actionLetters',
      this.state.road ? all.map((b) => letterOf(b.label) ?? '').join('') : '',
    );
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
    const spells = this.tab === 'spells';
    const open = spells ? this.spellPageOf(me) : '';
    if (spells) {
      // Marque-pages du grimoire : un par rang.
      tx += 14;
      for (const p of this.spellPages(me)) {
        const on = p.id === open;
        const label = this.add.text(tx + 9, 7, p.label, {
          ...FONT,
          fontSize: '13px',
          fontStyle: on ? 'bold' : 'normal',
          color: on ? '#1a1008' : '#f3d68c',
        });
        const w = label.width + 18;
        const zone = this.add
          .zone(tx, 5, w, 22)
          .setOrigin(0, 0)
          .setInteractive({ useHandCursor: true });
        zone.on('pointerdown', () => this.turnSpellPage(me, p.id));
        items.push(buttonBack(this, tx, 5, w, 22, on ? 'primary' : 'plain'), label, zone);
        tx += w + 3;
      }
    }
    items.push(
      this.add.text(
        tx + 8,
        9,
        spells
          ? '0 : page suivante'
          : this.state.road
            ? 'Tab : onglet · 1–9 et lettres : action · survol : détails'
            : 'Tab : onglet · 1–9 : action · survol : détails',
        {
          ...FONT,
          fontSize: '12px',
          color: '#94866b',
        },
      ),
    );

    // Pages d'une rangée de tuiles, jusqu'à la place du bouton « Fin du tour ».
    const list = all.filter((b) => b.tab === this.tab && (!spells || b.page === open));
    const right = width - 190;
    // Tout sur une page quand il suffit de serrer un peu les tuiles.
    const heads = list.filter((b) => b.header).length;
    const room = right - BUTTONS_X;
    const squeeze = room / Math.max(1, (list.length - heads) * TILE_W + heads * GROUP_W);
    const tight = squeeze < 1 && squeeze >= MIN_SQUEEZE ? squeeze : 1;
    this.tileW = Math.floor(TILE_W * tight);
    const groupW = Math.floor(GROUP_W * tight);
    const pages: ActionButton[][] = [[]];
    let x = BUTTONS_X;
    let group: ActionButton | undefined;
    for (const b of list) {
      const w = b.header ? groupW : this.tileW;
      if (b.header) group = b;
      // Un titre de groupe ne reste pas seul en fin de page ; il est rappelé sur la suivante.
      if (x + w + (b.header ? this.tileW : 0) > right && x > BUTTONS_X) {
        pages.push([]);
        x = BUTTONS_X;
        if (group && !b.header) {
          pages[pages.length - 1]?.push(group);
          x += groupW;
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
          .text(x + groupW / 2 - 2, TILE_Y + ICON / 2, b.label.replace(/ ([●○]+)$/, '\n$1'), {
            ...FONT,
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#f3d68c',
            align: 'center',
            wordWrap: { width: groupW - 6 },
          })
          .setOrigin(0.5);
        items.push(h);
        x += groupW;
        continue;
      }
      items.push(...this.drawTile(b, x));
      x += this.tileW;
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
    const letter = this.state.road ? letterOf(b.label) : undefined;
    const i = letter ? -1 : this.buttons.length;
    if (letter) this.letterX.set(letter, x);
    else {
      this.buttons.push(b);
      this.buttonX.push(x);
    }
    if (b.blank) {
      const g = this.add.graphics();
      g.lineStyle(1.5, 0x4a3a24, 0.6).strokeRect(x + (this.tileW - ICON) / 2, TILE_Y, ICON, ICON);
      return [g];
    }
    const usable = b.enabled && !this.busy;
    const popped = this.popover !== null && Math.abs(this.popover.x - x) < 1;
    const cx = x + this.tileW / 2;
    const left = cx - ICON / 2;
    const cost = b.label.match(/◆+/)?.[0].length ?? (ONE_ACTION.test(b.label) ? 1 : 0);
    const stock = b.label.match(/×\d+/)?.[0];
    const count = stock ?? (b.label.includes('(objet lié)') ? 'lié' : undefined);
    const name = b.label
      .replace(/\s*◆+/g, '')
      .replace(/\s*(×\d+|\(objet lié\))/, '')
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
    if (letter || i < 9)
      out.push(
        this.add.text(left + 1, TILE_Y - 3, letter ?? `${i + 1}`, {
          ...small,
          fontSize: '13px',
          color: '#f3e6c8',
        }),
      );
    if (count)
      out.push(
        this.add
          .text(left + ICON - 1, TILE_Y + ICON + 1, count, {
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
          wordWrap: { width: this.tileW - 2 },
          maxLines: 2,
        })
        .setOrigin(0.5, 0),
    );
    const zone = this.add
      .zone(x, TILE_Y - 2, this.tileW, ICON + 32)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: b.enabled });
    zone.on('pointerdown', () => (letter ? this.pressLetter(letter) : this.press(i)));
    zone.on('pointerover', () => {
      b.hover?.(true);
      if (usable) edge(0xffe9ae, 2.5);
      const head = b.tip?.startsWith(name) ? undefined : b.label;
      const lines = [head, b.tip, b.why ? `Impossible : ${b.why}` : undefined].filter(Boolean);
      this.tipHeld = true;
      this.tooltip.setVisible(true).setText(lines.join('\n'));
    });
    zone.on('pointerout', () => {
      b.hover?.(false);
      edge(calm, popped ? 3 : 1.5);
      this.tipHeld = false;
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
        b?.hover?.(true);
        t.setBackgroundColor('#5a4426');
        const lines = [b?.tip, b?.why ? `Impossible : ${b.why}` : undefined].filter(Boolean);
        this.tooltip.setVisible(lines.length > 0).setText(lines.join('\n'));
      });
      t.on('pointerout', () => {
        b?.hover?.(false);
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

  private showBanner(text: string): void {
    this.tweens.killTweensOf(this.banner);
    this.banner.setText(text).setAlpha(1);
    // Une longue annonce rétrécit plutôt que de sortir de l'écran.
    const fit = Math.min(1, (this.scale.width - 80) / Math.max(1, this.banner.width));
    this.banner.setScale(0.8 * fit);
    this.tweens.add({ targets: this.banner, scale: fit, duration: 250, ease: 'Back.easeOut' });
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
            ? this.state.road
              ? 'Vous êtes passés'
              : `Vague ${run.wave} repoussée !`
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
}

/** Actions à une action dont l'étiquette ne porte pas de losange : la tuile le dessine quand même. */
const ONE_ACTION =
  /^(Se relever|Frapper|Lancer|Marcher|Être furtif|Se cacher|Chercher|Se souvenir|Sauter|Traverser|Faire un pas|Croc-en-jambe|Saisir|Pousser|Repositionner|Désarmer|Feinter|Escalader|Lever le bouclier|Se mettre à l’abri|(Ouvrir|Fermer|Barrer) la porte|Recharger|Renverser l’échelle|Démoraliser|Ramasser|Rage|Chasser une proie|Tir du chasseur|Médecine de guerre|Maintenir)/;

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
