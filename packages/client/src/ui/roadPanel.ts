/**
 * Rogue Riders : tout ce qui n'est pas le combat. Choix du héros, équipage et wagons, l'offre de
 * Monseigneur Midi, le bandeau de la poursuite, et le bilan.
 */
import type Phaser from 'phaser';
import type {
  Creature,
  GameState,
  Intent,
  RoadAnswer,
  RoadOrder,
  RoadSide,
  RoadTongue,
  WalkAct,
  WorkKind,
} from '@jeu-iso/shared';
import {
  ACTS,
  BARGAIN_DC,
  ELITES,
  MAX_DEGREE,
  roadScore,
  buggyOf,
  degreeDef,
  noDeal,
  spotsOf,
  MODULES,
  carsOf,
  chiefOf,
  helps,
  kitById,
  midiMemory,
  whoIsNear,
  MOODS,
  ORDERS,
  berths,
  goldOwned,
  moodOf,
  pursuitOf,
  repOf,
  wagonsOf,
  wholeTally,
  PILOTS,
  isNight,
  isPilot,
  nightAdvance,
  orderFuel,
  orderSkill,
  pilotOfTemplate,
  pilotProblem,
  pilotOf,
  awaitsOrder,
  WORD_DC,
  isBound,
  orderCost,
  hasSteed,
  steerChoices,
  wordsLeft,
  driveProblem,
  driveSkill,
  orderForecast,
  BRAISE_PRICE,
  CHECK_NAMES,
  FAITHFUL_DC,
  ROAD_WORKS,
  WORKS,
  companionSpec,
  degreeChances,
  eventBonus,
  isWagon,
  maxHpOf,
  roadBeat,
  rollProblem,
  sceneOf,
  strandedOf,
  roadRecruits,
  workCost,
} from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import type { Session } from '../session.ts';
import { button, h, portraitImg, priceTag } from './dom.ts';
import { artId, heroLook } from '../render/art.ts';
import { api, getToken } from '../net/api.ts';
import { approachPanel } from './approachPanel.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { aidLine, eventPanel } from './eventPanel.ts';
import { atStall, haltPanel, haltTags, packingRows } from './haltPanel.ts';
import type { HaltTab, HaltView, Stall } from './haltPanel.ts';
import { lastCrew, rememberCrew, takeSame, wantSame } from './lastCrew.ts';
import { prizePanel } from './prizePanel.ts';
import { paintedHead, paintPanel, preloadScenes } from './menuFrame.ts';
import { recruitCard } from './statCard.ts';
import { ownedLine, po } from './roadGoods.ts';
import { HeroSetupForm, LevelUpForm } from './heroBuilder.ts';
import { Curtain } from './curtain.ts';
import { FatePanel } from './fatePanel.ts';
import { crans, journeyPanel, nightPanel } from './journeyPanel.ts';
import type { MapTool } from './survivalPanel.ts';
import { rememberRoadStart } from './roadStart.ts';
import { salvoPanel, salvoTags } from './salvoPanel.ts';
import type { SalvoView } from './salvoPanel.ts';
import { waspPanel, waspTags } from './waspPanel.ts';
import type { WaspView } from './waspPanel.ts';
import { walkPanel, walkTags } from './walkPanel.ts';
import type { WalkView } from './walkPanel.ts';
import { WorldTags } from './worldTags.ts';
import { lockedNow, noteAnswer, noteRun, variantOpen } from './unlocks.ts';
import './road.css';

const TONGUES: readonly RoadTongue[] = ['diplomacy', 'deception', 'intimidation'];

export interface RoadLinks {
  /** Une nouvelle poursuite, depuis le début. */
  restart: () => void;
  home: () => void;
}

const CHOICES: readonly (readonly [RoadOrder, RoadSide?])[] = [
  ['steady'],
  ['weave'],
  ['brake'],
  ['gallop'],
  ['swerve', 'north'],
  ['swerve', 'south'],
];

/** Son nom dans une phrase. */
const article = (c: Creature): string =>
  isPilot(c.templateId)
    ? pilotOfTemplate(c.templateId).called
    : c.name === 'Servant'
      ? 'le Servant'
      : c.name;

export class RoadPanel {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly links: RoadLinks;
  private readonly modal = h('div', { class: 'hb-backdrop hidden' });
  private readonly veil = h('div', { class: 'sv-veil hidden' });
  private readonly crew = h('div', { class: 'gp-panel rr-crew hidden' });
  /** La halte entre deux poursuites. */
  private readonly halt = h('div', { class: 'gp-panel rr-crew rr-halt hidden' });
  /** Avant de partir : l'équipe, plein écran, puis l'atelier, à côté du convoi. */
  private crewPage: 'riders' | 'atelier' = 'riders';
  private haltTab: HaltTab = 'lieu';
  private stall: Stall = 'cartes';
  /** Trois récompenses après un combat gagné. */
  private readonly prize = h('div', { class: 'gp-panel rr-offer rr-prize hidden', role: 'dialog' });
  /** La carte de la Route, et ce que la nuit demande. */
  private readonly journey = h('div', { class: 'gp-panel jr-panel hidden' });
  private readonly night = h('div', { class: 'gp-panel rr-offer hidden' });
  private readonly event = h('div', { class: 'gp-panel rr-offer rr-event hidden' });
  private readonly salvo = h('div', { class: 'gp-panel rr-orders hidden' });
  /** Ce que l'on clique sur la route elle-même. */
  private readonly tags = new WorldTags();
  private readonly approach = h('div', { class: 'gp-panel rr-crew rr-halt hidden' });
  private readonly walk = h('div', { class: 'gp-panel rr-crew rr-halt rr-walk hidden' });
  /** À pied : l'endroit dont on lit le détail, et le dernier où l'on est arrivé. */
  private spot: number | null = null;
  private near = '';
  private wish: number | null = null;
  private mapOpen = false;
  /** Lieu pour lequel la carte s'est déjà ouverte seule. */
  private mapSeen = '';
  private levelForm: { level: number; form: LevelUpForm } | null = null;
  private levelLater = 0;
  private readonly offer = h('div', { class: 'gp-panel rr-offer hidden' });
  private readonly strip = h('div', { class: 'rr-strip hidden' });
  /** Que tente le pilote ? */
  private readonly orders = h('div', { class: 'gp-panel rr-orders hidden' });
  /** La Guêpe : où va-t-elle ? */
  private readonly wasp = h('div', { class: 'gp-panel rr-orders hidden' });
  /** Le panneau que le héros actif a ouvert lui-même, et l'état où il l'a ouvert. */
  private hand: { kind: 'reins' | 'steer'; id: string; rev: number } | null = null;
  private readonly end = h('div', { class: 'gp-panel rr-end hidden' });
  /** La roue, pour tout jet hors combat : elle passe devant le reste. */
  private readonly fate: FatePanel;
  /** Un chef qui parle, un combat gagné, un acte qui s'ouvre : cela passe avant tout. */
  private readonly curtain = new Curtain(() => this.refresh());
  private form: HeroSetupForm | null = null;
  private tool: MapTool | null = null;
  private busy = false;
  private key = '';
  /** La question de la victoire a sa réponse. */
  private answered = false;
  /** « Recommencer » demande deux clics. */
  private sure = 0;

  constructor(session: Session, game: Phaser.Game, links: RoadLinks) {
    this.session = session;
    this.game = game;
    this.links = links;
    this.fate = new FatePanel(
      session.state,
      (reroll) => {
        sound.play('evenement', { duck: true });
        this.act({ type: 'roadFate', reroll });
      },
      () => this.refresh(),
    );
    document.body.append(
      this.tags.el,
      this.veil,
      this.strip,
      this.orders,
      this.wasp,
      this.crew,
      this.halt,
      this.offer,
      this.journey,
      this.approach,
      this.salvo,
      this.event,
      this.walk,
      this.night,
      this.prize,
      this.fate.el,
      this.end,
      this.curtain.el,
      this.modal,
    );
    session.subscribe(() => this.refresh());
    game.events.on('eye', (cam: Parameters<WorldTags['follow']>[0]) => this.tags.follow(cam));
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
    game.events.on('speech', (id: string, text: string, done: () => void) => {
      const c = session.state.creatures.find((x) => x.id === id);
      if (!c) return done();
      sound.play('presage', { duck: true });
      this.curtain.say(session.state, c, text, done);
      this.refresh();
    });
    game.events.on('reins', (id: string) => this.take('reins', id));
    game.events.on('steer', (id: string) => this.take('steer', id));
    game.events.on('road-tool-close', () => this.letGo());
    game.events.on('trap-mode', (tool: MapTool | null) => {
      if (this.tool === tool) return;
      this.tool = tool;
      this.refresh();
    });
    // 1 à 6 : l'ordre du pilote, tant que la fenêtre est ouverte.
    window.addEventListener('keydown', (e) => {
      const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code)?.[1];
      if (!n || e.repeat || this.choices.length === 0) return;
      if (e.target instanceof HTMLInputElement) return;
      const c = this.choices[Number(n) - 1];
      if (c?.ok) c.pick();
    });
    onEscape(ESCAPE.tool, () => {
      if (this.mapOpen && !this.levelForm) {
        this.openMap(false);
        return true;
      }
      if (this.letGo()) return true;
      const placing = !!this.tool;
      this.setTool(null);
      return placing;
    });
    // Les autres fenêtres de la partie prennent le cadre de fer (menu.css).
    document.body.classList.add('sur-route');
    for (const el of [this.approach, this.walk, this.event, this.night, this.offer])
      paintPanel(el, 'cote');
    paintPanel(this.journey, 'carte');
    paintPanel(this.prize, 'recompenses');
    preloadScenes();
    this.refresh();
  }

  private act(intent: Intent): string | null {
    const err = this.session.act(intent);
    if (err) this.game.events.emit('toast', err, 'error');
    return err;
  }

  private take(kind: 'reins' | 'steer', id: string): void {
    this.hand = this.hand?.kind === kind ? null : { kind, id, rev: this.session.state.rev };
    this.game.events.emit('road-tool', !!this.hand);
    this.refresh();
  }

  /** Referme les rênes ou la Guêpe ; faux s'il n'y avait rien à fermer. */
  private letGo(): boolean {
    if (!this.hand) return false;
    this.hand = null;
    this.game.events.emit('road-tool', false);
    this.game.events.emit('order-preview', null);
    this.refresh();
    return true;
  }

  /** Celui qui a ouvert ce panneau, si c'est toujours son tour et que rien n'a changé. */
  private handOf(s: GameState, kind: 'reins' | 'steer'): Creature | null {
    if (this.hand?.kind !== kind || this.busy) return null;
    return s.creatures.find((c) => c.id === this.hand?.id) ?? null;
  }

  private setTool(tool: MapTool | null): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.game.events.emit('trap-mode', tool);
    this.refresh();
  }

  private refresh(): void {
    const s = this.session.state;
    const road = s.road;
    if (!road) return;
    this.fate.sync(s);
    // Tant que la roue tourne, rien derrière ne dit ce qu'elle a donné.
    if (!this.fate.open) this.curtain.sync(s, this.busy);
    const spun = !this.fate.open && !this.curtain.open;
    // La récompense se choisit avant tout le reste, une fois le dernier coup joué.
    const won = !!road.prize && !this.busy;
    const show = (el: HTMLElement, on: boolean): void =>
      void el.classList.toggle('hidden', !on || !spun || (won && el !== this.prize));
    show(this.prize, won);
    this.refreshSetup(road.step === 'setup');
    show(this.crew, road.step === 'crew');
    const halted = road.step === 'halt' && !this.busy && !road.prize;
    // Au départ, la première chose à faire est de choisir une route.
    if (halted && road.site?.kind === 'depart' && this.mapSeen !== 'depart') {
      this.mapSeen = 'depart';
      this.mapOpen = true;
    }
    if (road.step !== 'halt') this.mapOpen = false;
    this.refreshLevelUp(s, halted);
    show(this.halt, halted && !this.mapOpen);
    show(this.journey, halted && this.mapOpen);
    show(this.night, road.step === 'night');
    show(this.approach, road.step === 'approach');
    show(this.salvo, road.step === 'salvo' && !this.busy);
    // Une action faite, ou le tour passé : le panneau ouvert à la main se referme.
    if (this.hand && (this.hand.rev !== s.rev || s.combat?.activeId !== this.hand.id)) this.letGo();
    show(this.event, road.step === 'event' && !this.busy);
    show(this.walk, road.step === 'walk' && !s.combat && !this.busy);
    if (road.step === 'walk') this.watchSpots(s);
    else this.spot = null;
    this.drawTags(s);
    show(this.offer, road.step === 'offer');
    this.veil.classList.toggle(
      'hidden',
      spun &&
        !this.curtain.open &&
        !won &&
        !['offer', 'night', 'event'].includes(road.step) &&
        !(halted && this.mapOpen),
    );
    show(this.strip, road.step === 'chase');
    // Le dernier coup d'abord, le bilan ensuite.
    show(this.end, road.step === 'over' && !this.busy);
    this.drawOrders(s);
    if (!['crew', 'halt', 'approach'].includes(road.step) && this.tool) this.setTool(null);
    if (road.step !== 'halt') this.haltTab = 'lieu';
    if (road.step === 'chase') this.drawStrip(s);
    const key = `${road.step}|${s.rev}|${this.tool ?? ''}|${this.mapOpen}|${this.spot}|${won}|${this.crewPage}`;
    if (key === this.key) return;
    this.key = key;
    this.prize.replaceChildren(
      ...prizePanel({
        state: s,
        world: this.session.world,
        pick: (index) => {
          sound.play('bienfait', { duck: true });
          this.act({ type: 'roadPrize', index });
        },
      }),
    );
    if (road.step === 'crew') this.drawCrew(s);
    if (road.step === 'halt') this.drawHalt(s);
    if (road.step === 'halt' && this.mapOpen) this.drawJourney(s);
    if (road.step === 'night')
      this.night.replaceChildren(
        ...nightPanel(s, (answer) => {
          sound.play(answer === 'face' ? 'presage' : 'ui-clic');
          this.act({ type: 'roadNight', answer });
        }),
      );
    if (road.step === 'offer') this.drawOffer(s);
    if (road.step === 'approach') this.drawApproach(s);
    if (road.step === 'salvo') this.salvo.replaceChildren(...salvoPanel(this.salvoView(s)));
    if (road.step === 'event')
      this.event.replaceChildren(
        ...eventPanel({
          state: s,
          world: this.session.world,
          pick: (option, who) => {
            sound.play('evenement', { duck: true });
            this.act({ type: 'roadEvent', option, ...(who ? { who } : {}) });
          },
          onward: () => {
            sound.play('ui-clic');
            this.act({ type: 'roadEvent' });
          },
        }),
      );
    if (road.step === 'walk' && !s.combat) this.drawWalk(s);
    if (road.step === 'over') this.drawEnd(s);
  }

  private salvoView(s: GameState): SalvoView {
    return {
      state: s,
      world: this.session.world,
      shoot: (shot) => void this.act({ type: 'roadSalvo', shot }),
      go: () => {
        sound.play('presage');
        this.act({ type: 'roadSalvo' });
      },
    };
  }

  private waspView(s: GameState, driver: Creature): WaspView {
    const list = steerChoices(s, driver).filter((x) => !x.why);
    return {
      state: s,
      world: this.session.world,
      driver,
      pick: (order, to) => {
        const id = driver.id;
        this.letGo();
        this.act({ type: 'steer', creatureId: id, order, ...to });
      },
      hover: (x) =>
        void this.game.events.emit(
          'road-spots',
          list.map((o) => ({
            at: o.at,
            hot: !!x && o.at.x === x.at.x && o.at.y === x.at.y,
            bad: o.order === 'ram',
          })),
          hasSteed(driver) ? 'cheval' : 'guepe',
        ),
      close: () => void this.letGo(),
    };
  }

  private tagKey = '';
  /** Les étiquettes de la route : cibles de la salve. */
  private drawTags(s: GameState): void {
    const road = s.road;
    const free = !this.busy && !this.fate.open && !this.curtain.open;
    const driver = free ? this.handOf(s, 'steer') : null;
    const what = driver
      ? 'guepe'
      : free && road?.step === 'salvo'
        ? 'salve'
        : free && road?.step === 'walk' && !s.combat && !road.prize
          ? 'pied'
          : free &&
              road?.step === 'halt' &&
              !road.prize &&
              !this.mapOpen &&
              !this.tool &&
              !this.levelForm
            ? 'halte'
            : '';
    const key = what && `${what}|${s.rev}|${this.spot}|${this.haltTab}|${this.wagon}`;
    if (key === this.tagKey) return;
    this.tagKey = key;
    this.wasp.classList.toggle('hidden', !driver);
    if (driver) {
      const v = this.waspView(s, driver);
      this.wasp.replaceChildren(...waspPanel(v));
      this.tags.set(waspTags(v));
      v.hover(null);
      return;
    }
    this.game.events.emit('road-spots', []);
    this.tags.set(
      what === 'salve'
        ? salvoTags(this.salvoView(s))
        : what === 'pied'
          ? walkTags(this.walkView(s))
          : what === 'halte'
            ? haltTags(this.haltView(s))
            : [],
    );
  }

  // ------------------------------------------------------------------------------------------
  // Le héros

  private refreshSetup(on: boolean): void {
    if (!on) {
      // La même fenêtre sert à la montée de niveau.
      if (!this.form) return;
      this.form.el.remove();
      this.form = null;
      this.modal.classList.add('hidden');
      return;
    }
    if (this.form) return;
    if (takeSame() && this.sameAgain()) {
      // L'état vient de changer sous nos pieds : on redessine avec le neuf.
      queueMicrotask(() => this.refresh());
      return;
    }
    const form: HeroSetupForm = new HeroSetupForm({
      road: true,
      home: this.links.home,
      submit: (spec, prepared) => {
        rememberRoadStart(form.roadStart);
        // La même fenêtre peut être renvoyée après un refus : on prépare, puis on choisit.
        return (
          this.session.act({ type: 'roadSetup', ...form.roadStart, locked: lockedNow() }) ??
          this.session.act({ type: 'configureHero', spec, prepared })
        );
      },
    });
    this.form = form;
    this.modal.replaceChildren(this.form.el);
    this.modal.classList.remove('hidden');
  }

  /** « Repartir avec les mêmes » : héros, convoi, degré, recrues et pilote. Vrai : c'est fait. */
  private sameAgain(): boolean {
    const x = lastCrew();
    if (!x) return false;
    const { spec, prepared, wagons, degree } = x;
    if (
      this.session.act({
        type: 'roadSetup',
        ...(wagons ? { wagons } : {}),
        degree,
        locked: lockedNow(),
      })
    )
      return false;
    if (this.session.act({ type: 'configureHero', spec, prepared })) return false;
    this.sameCrew();
    return true;
  }

  private sameCrew(): void {
    const x = lastCrew();
    if (!x) return;
    this.session.act({
      type: 'roadCrew',
      companions: x.companions.slice(0, berths(this.session.state)),
    });
    this.session.act({ type: 'roadPilot', pilot: x.pilot });
  }

  // ------------------------------------------------------------------------------------------
  // L'équipage et les wagons

  /** Ouvrages à poser sur les wagons, et gardes à poster. */
  private worksRow(s: GameState): HTMLElement {
    const works = s.survival?.works?.points ?? 0;
    return h(
      'div',
      { class: 'rr-works' },
      ...ROAD_WORKS.map((kind: WorkKind) => {
        const cost = workCost(s, kind);
        return h(
          'button',
          {
            type: 'button',
            class: `gp-btn${this.tool === kind ? ' primary' : ''}`,
            disabled: cost > works,
            title: WORKS[kind].text,
            onclick: () => this.setTool(this.tool === kind ? null : kind),
          },
          `${WORKS[kind].name} · ${priceTag(cost)}`,
        );
      }),
      h(
        'button',
        {
          type: 'button',
          class: `gp-btn${this.tool === 'remove' ? ' primary' : ''}`,
          onclick: () => this.setTool(this.tool === 'remove' ? null : 'remove'),
        },
        'Reprendre',
      ),
      h(
        'button',
        {
          type: 'button',
          class: `gp-btn${this.tool === 'guard' ? ' primary' : ''}`,
          title: 'Cliquez un garde, puis sa case.',
          onclick: () => this.setTool(this.tool === 'guard' ? null : 'guard'),
        },
        'Poster un garde',
      ),
    );
  }

  // ------------------------------------------------------------------------------------------
  // La carte et la montée de niveau

  private openMap(open: boolean): void {
    this.mapOpen = open;
    if (open) this.setTool(null);
    sound.play('ui-clic');
    this.refresh();
  }

  private readonly chooseLevel = (): void => {
    this.levelLater = 0;
    this.refresh();
  };

  private drawJourney(s: GameState): void {
    this.journey.replaceChildren(
      ...journeyPanel({
        state: s,
        world: this.session.world,
        scout: (who) => {
          sound.play('evenement', { duck: true });
          this.act({ type: 'roadHalt', act: { do: 'scout', who } });
        },
        close: () => this.openMap(false),
        level: this.chooseLevel,
        go: (to) => {
          this.haltTab = 'lieu';
          if (this.act({ type: 'roadHalt', act: { do: 'travel', to } })) return;
          sound.play('evenement', { duck: true });
          this.mapOpen = false;
          this.refresh();
        },
      }),
    );
  }

  private refreshLevelUp(s: GameState, on: boolean): void {
    const run = s.survival;
    const level = on ? (run?.pendingLevel ?? 0) : 0;
    if (!level || this.levelLater === level) {
      if (this.levelForm) {
        this.levelForm.form.el.remove();
        this.levelForm = null;
        this.modal.classList.add('hidden');
      }
      return;
    }
    if (this.levelForm?.level === level) return;
    const hero = s.creatures.find((c) => c.id === run?.heroId);
    if (!hero || !run?.hero) return;
    const form = new LevelUpForm(
      run.hero,
      level,
      (hero.spellcasting?.slots ?? []).filter((x) => x.kind !== 'font'),
      {
        submit: (choices) => this.session.act({ type: 'levelUp', choices }),
        cancel: () => {
          this.levelLater = level;
          this.refresh();
        },
        road: true,
      },
      run.levelTraits ?? [],
    );
    this.levelForm = { level, form };
    this.modal.replaceChildren(form.el);
    this.modal.classList.remove('hidden');
  }

  /** L'équipe arrive quelque part : le détail s'ouvre de lui-même. */
  private watchSpots(s: GameState): void {
    const walk = s.road?.walk;
    if (!walk || s.combat) return;
    const here = spotsOf(walk.id).flatMap((_, i) =>
      !walk.done.includes(i) && whoIsNear(s, i).length > 0 ? [i] : [],
    );
    const key = here.join(',');
    if (key === this.near) return;
    this.near = key;
    if (this.wish !== null && here.includes(this.wish)) this.spot = this.wish;
    else if (this.spot === null || !here.includes(this.spot)) this.spot = here[0] ?? null;
  }

  private walkView(s: GameState): WalkView {
    return {
      state: s,
      world: this.session.world,
      open: this.spot,
      setOpen: (i) => {
        this.spot = i;
        this.refresh();
      },
      go: (i) => {
        sound.play('ui-clic');
        this.wish = i;
        this.game.events.emit('foot-go', i);
      },
      attempt: (spot, option, who) => {
        if (this.walkAct({ do: 'try', spot, option, ...(who ? { who } : {}) })) return;
        sound.play('evenement', { duck: true });
        this.spot = null;
        this.refresh();
        this.walk.querySelector('.gp-body')?.scrollTo(0, 0);
      },
      back: () => void this.walkAct({ do: 'up' }),
    };
  }

  private drawWalk(s: GameState): void {
    const scroll = this.walk.querySelector('.gp-body')?.scrollTop ?? 0;
    const top = this.walk.dataset['spot'] !== String(this.spot);
    this.walk.dataset['spot'] = String(this.spot);
    this.walk.replaceChildren(...walkPanel(this.walkView(s)));
    const body = this.walk.querySelector('.gp-body');
    if (body) body.scrollTop = top ? 0 : scroll;
  }

  private walkAct(act: WalkAct): string | null {
    return this.act({ type: 'roadWalk', act });
  }

  private drawApproach(s: GameState): void {
    const scroll = this.approach.querySelector('.gp-body')?.scrollTop ?? 0;
    this.approach.replaceChildren(
      ...approachPanel({
        state: s,
        world: this.session.world,
        works: () => this.worksRow(s),
        choose: (choice, heroId) => {
          this.setTool(null);
          sound.play('evenement', { duck: true });
          this.act({ type: 'roadApproach', choice, ...(heroId ? { heroId } : {}) });
        },
      }),
    );
    const body = this.approach.querySelector('.gp-body');
    if (body) body.scrollTop = scroll;
  }

  /** Ce que l'on regarde du convoi. */
  private wagon = '';

  private haltView(s: GameState): HaltView {
    return {
      state: s,
      world: this.session.world,
      tab: this.haltTab,
      stall: this.stall,
      setStall: (stall) => {
        this.stall = stall;
        this.key = '';
        this.refresh();
        this.halt.querySelector('.gp-body')?.scrollTo(0, 0);
      },
      setTab: (tab) => {
        this.haltTab = tab;
        if (tab !== 'convoi') this.setTool(null);
        this.key = '';
        this.refresh();
        this.halt.querySelector('.gp-body')?.scrollTo(0, 0);
      },
      deal: (act) => {
        if (act.do === 'leave') {
          this.setTool(null);
          sound.play('evenement', { duck: true });
        }
        if (!this.act({ type: 'roadHalt', act }) && act.do !== 'leave') sound.play('ui-clic');
      },
      works: () => this.worksRow(s),
      map: () => this.openMap(true),
      level: this.chooseLevel,
      walk: (act) => {
        if (!this.walkAct(act)) sound.play('ui-clic');
      },
      wagon: this.wagon,
      setWagon: (id) => {
        sound.play('ui-clic');
        this.wagon = id;
        this.haltTab = 'convoi';
        this.key = '';
        this.refresh();
        this.halt.querySelector('.rr-wagon.on')?.scrollIntoView({ block: 'nearest' });
      },
    };
  }

  private drawHalt(s: GameState): void {
    const scroll = this.halt.querySelector('.gp-body')?.scrollTop ?? 0;
    const view = this.haltView(s);
    paintPanel(this.halt, atStall(view) ? 'marchand' : 'cote');
    this.halt.replaceChildren(...haltPanel(view));
    const body = this.halt.querySelector('.gp-body');
    if (body) body.scrollTop = scroll;
  }

  private drawCrew(s: GameState): void {
    const aboard = s.creatures.flatMap((c) => (c.companion ? [c.companion] : []));
    const toggle = (id: string): void => {
      const next = aboard.includes(id)
        ? aboard.filter((x) => x !== id)
        : [...aboard.slice(aboard.length >= berths(s) ? 1 : 0), id];
      if (!this.act({ type: 'roadCrew', companions: next })) sound.play('ui-clic');
    };
    // Proposé tant que l'équipe n'est pas déjà celle-là.
    const last = lastCrew();
    const wanted = last?.companions.slice(0, berths(s)) ?? [];
    const same =
      last && wanted.length > 0 && !wanted.every((id) => aboard.includes(id))
        ? [...wanted.map((id) => companionSpec(id).name), pilotOfTemplate(last.pilot).name].join(
            ', ',
          )
        : '';
    const works = s.survival?.works?.points ?? 0;
    const riders = this.crewPage === 'riders';
    const turn = (page: typeof this.crewPage): void => {
      sound.play('ui-clic');
      this.crewPage = page;
      this.setTool(null);
      this.refresh();
      this.crew.querySelector('.gp-body')?.scrollTo(0, 0);
    };
    const depart = button(
      'En route',
      () => {
        this.setTool(null);
        sound.play('evenement', { duck: true });
        const hero = s.creatures.find((c) => c.id === s.survival?.heroId);
        if (s.survival?.hero)
          rememberCrew({
            spec: s.survival.hero,
            prepared: (hero?.spellcasting?.slots ?? [])
              .filter((x) => x.kind !== 'font')
              .map((x) => x.spellId),
            ...(s.road?.first ? { wagons: [...s.road.first] } : {}),
            degree: s.road?.degree ?? 0,
            companions: aboard,
            pilot: pilotOfTemplate(s.road?.pilot).id,
          });
        this.act({ type: 'roadDepart' });
      },
      { primary: true },
    );
    const again = same
      ? button('Les mêmes que la dernière fois', () => this.sameCrew(), { title: same })
      : null;
    const scroll = this.crew.querySelector('.gp-body')?.scrollTop ?? 0;
    paintPanel(this.crew, riders ? 'riders' : 'cote');
    if (riders)
      this.crew.replaceChildren(
        paintedHead('riders', 'Vos Riders'),
        h(
          'div',
          { class: 'gp-body' },
          h(
            'div',
            { class: 'rm-aside' },
            h('h3', {}, `À bord : ${aboard.length} sur ${berths(s)}`),
            h(
              'p',
              { class: 'gp-hint' },
              'Tombés à 0 PV, ils ne sont pas perdus : chaque chute leur coûte 20 % de PV maximum et −1 à tout (CA, attaques, DD, sauvegardes, compétences), jusqu’à la défaite du boss de l’acte. Vos deux gardes, eux, meurent pour de bon.',
            ),
            h(
              'div',
              { class: 'rr-recruits' },
              ...roadRecruits(s).map((id) => {
                const spec = companionSpec(id);
                const t = this.session.world.templates[`renfort-${id}-3`];
                return h(
                  'button',
                  {
                    type: 'button',
                    class: `rr-pilot rr-recruit${aboard.includes(id) ? ' on' : ''}`,
                    title: t?.summary ?? '',
                    onclick: () => toggle(id),
                  },
                  portraitImg(id),
                  t ? recruitCard(id, spec.name, t) : h('b', {}, spec.name),
                );
              }),
            ),
            h('h3', {}, `Aux rênes : ${goldOwned(s)} po`),
            h(
              'p',
              { class: 'gp-hint' },
              'À chaque round, vous choisissez ce que votre pilote tente. Les autres se paient en or : autant de moins chez le marchand. Il chevauche Grand-Mère : on ne peut pas le viser, mais son endurance compte dans la sienne.',
            ),
            h(
              'div',
              { class: 'rr-pilots' },
              ...PILOTS.map((p) => {
                const on = pilotOfTemplate(s.road?.pilot).id === p.id;
                const why = on ? null : pilotProblem(s, p.id);
                return h(
                  'button',
                  {
                    type: 'button',
                    class: `rr-pilot${on ? ' on' : ''}${why ? ' ko' : ''}`,
                    onclick: () => {
                      if (on) return;
                      if (!this.act({ type: 'roadPilot', pilot: p.id })) sound.play('ui-clic');
                    },
                  },
                  portraitImg(p.id),
                  h(
                    'span',
                    {},
                    h('b', {}, p.name),
                    h('i', {}, `${p.role} · ${p.cost ? po(p.cost) : 'gratuit'}`),
                    h('small', { class: 'plus' }, p.strong),
                    p.weak ? h('small', { class: 'moins' }, p.weak) : null,
                  ),
                );
              }),
            ),
          ),
        ),
        h(
          'div',
          { class: 'gp-foot' },
          button(`Pilote : ${pilotOfTemplate(s.road?.pilot).name}`, () =>
            this.crew
              .querySelector('.rr-pilots')
              ?.previousElementSibling?.previousElementSibling?.scrollIntoView({
                behavior: 'smooth',
              }),
          ),
          aboard.length < berths(s) && !same
            ? h('span', { class: 'gp-sub' }, 'Il reste de la place à bord.')
            : null,
          again,
          button(`L’atelier : ${priceTag(works)}`, () => turn('atelier')),
          depart,
        ),
      );
    else
      this.crew.replaceChildren(
        paintedHead('convoi', 'L’atelier', `${works} pièce${works > 1 ? 's' : ''} de construction`),
        h(
          'div',
          { class: 'gp-body' },
          ...(s.road?.trip ? packingRows(this.haltView(s)) : []),
          h('h3', {}, 'Ouvrages'),
          this.worksRow(s),
          h(
            'p',
            { class: 'gp-hint' },
            'Choisissez un ouvrage, puis cliquez sur un wagon. Placez aussi chacun en cliquant sur les wagons.',
          ),
        ),
        h(
          'div',
          { class: 'gp-foot' },
          button('Vos Riders', () => turn('riders')),
          again,
          depart,
        ),
      );
    const body = this.crew.querySelector('.gp-body');
    if (body) body.scrollTop = scroll;
  }

  // ------------------------------------------------------------------------------------------
  // L'offre

  private drawOffer(s: GameState): void {
    const road = s.road;
    if (!road) return;
    const { parley } = road;
    const say = (answer: RoadAnswer, heroId?: string, tongue?: RoadTongue): void => {
      sound.play('ui-clic');
      this.act({
        type: 'roadAnswer',
        answer,
        ...(heroId ? { heroId } : {}),
        ...(tongue ? { tongue } : {}),
      });
    };
    const speakers = s.creatures.filter((c) => c.id === s.survival?.heroId || !!c.companion);
    /** Chacun avec sa meilleure langue. */
    const tries = (answer: RoadAnswer, dc: number): HTMLElement[] =>
      speakers
        .map((c) => {
          const best = TONGUES.map((k) => ({
            k,
            bonus: eventBonus(this.session.world, c, k),
          })).sort((a, b) => b.bonus - a.bonus)[0] ?? { k: 'diplomacy' as const, bonus: 0 };
          const ch = degreeChances(best.bonus, dc);
          return { c, ...best, pct: Math.round((ch.success + ch.critSuccess) * 100) };
        })
        .sort((a, b) => b.pct - a.pct)
        .map(({ c, k, bonus, pct }) =>
          h(
            'button',
            {
              type: 'button',
              class: 'sv-try',
              title: `${CHECK_NAMES[k]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${dc}`,
              onclick: () => say(answer, c.id, k),
            },
            portraitImg(artId(c, heroLook(s)), c.id),
            h('span', {}, `${c.name}, ${CHECK_NAMES[k]}`),
            h('b', {}, `${pct} %`),
          ),
        );
    const fx = (...lines: (readonly [string, boolean | null])[]): HTMLElement =>
      h(
        'span',
        { class: 'fx' },
        ...lines.map(([t, good]) =>
          h('i', { class: good === null ? '' : good ? 'up' : 'down' }, t),
        ),
      );
    const choice = (title: string, body: (HTMLElement | null)[], who: HTMLElement[]): HTMLElement =>
      h(
        'div',
        { class: 'sv-choice' },
        h('div', { class: 'head' }, h('b', {}, title)),
        ...body,
        h('div', { class: 'who' }, ...who),
      );
    const cheap = parley.price === 'braise';
    const again = (parley.count ?? 1) > 1;
    const last = !!road.trip && pursuitOf(s).id === 'miroir';
    const degree = degreeDef(road.degree);
    const shut = noDeal(road);
    const tail = wagonsOf(s).slice(-(parley.count ?? 1));
    const lost = tail.map((v) => v.name).join(' et ');
    const p = pursuitOf(s);
    this.offer.replaceChildren(
      paintedHead('capitaine', 'Monseigneur Midi'),
      h(
        'div',
        { class: 'gp-body' },
        h(
          'p',
          { class: 'story' },
          last
            ? `Un disque de verre, immense, et lui au milieu${shut ? ', debout' : '. Il a fait poser deux chaises'}. Les chars attendent en cercle, à l’arrêt. On entend le soleil.`
            : again
              ? 'Le même char blanc, la même poussière. Il n’a pas changé de place depuis la dernière fois ; c’est vous qui êtes revenus à sa hauteur.'
              : 'Le char blanc se range à votre hauteur, sans une arme sortie. Un homme immense s’y tient debout, le visage caché sous un masque de miroir : vous n’y voyez que vous. Autour, des chars, et des dizaines de fidèles qui se taisent.',
        ),
        h(
          'p',
          { class: 'story' },
          degree
            ? `« ${last ? degree.mirror : degree.meets} »`
            : last
              ? '« Asseyez-vous. Non ? Comme vous voudrez. Voilà trente ans que je pose la même question, et tout le monde me répond en courant. Est-il mort, ou est-ce qu’il regarde ? Laissez-moi deux wagons, et vous serez de ceux qui n’ont rien su. Sinon, nous le lui demanderons ensemble. »'
              : again
                ? '« Bonjour. Vous avez été raisonnables, et j’ai tenu parole. Cette fois, il m’en faut deux. Vous voyez bien que cela vous allège. »'
                : '« Bonjour. Je suis Midi. Vous traînez de l’ombre derrière vous, mes enfants, et c’est lourd, l’ombre. Laissez-moi ce dernier wagon, avec ce qu’il porte. Vous roulerez jusqu’à la prochaine halte, et personne ne vous touchera. Je tiens toujours parole. Demandez-leur. »',
        ),
        ...(last && midiMemory(s).length > 0
          ? [
              h('h3', {}, 'Il se souvient'),
              h(
                'div',
                { class: 'rr-memory' },
                ...midiMemory(s).map((m) =>
                  h(
                    'div',
                    { class: `rr-note ${m.good ? 'ok' : 'ko'}` },
                    h('p', {}, `« ${m.says} »`),
                    h('span', { class: 'fx' }, h('i', { class: m.good ? 'up' : 'down' }, m.effect)),
                  ),
                ),
              ),
            ]
          : []),
        ...aidLine(s),
        parley.note
          ? h(
              'div',
              { class: `rr-note ${parley.note.ok ? 'ok' : 'ko'}` },
              h('small', {}, parley.note.roll),
              h('p', {}, parley.note.text),
            )
          : null,
        h(
          'div',
          { class: 'sv-choices' },
          shut
            ? null
            : choice(
                cheap
                  ? `Payer ${BRAISE_PRICE} mesures de braise`
                  : `Céder ${lost.replace(/^L/, 'l').replace(/ et L/g, ' et l')}`,
                [
                  cheap
                    ? fx(['La poursuite n’a pas lieu', true], [`−${BRAISE_PRICE} braise`, false])
                    : fx(
                        ['La poursuite n’a pas lieu', true],
                        [`${lost} et tout ce qu’il y a dessus : perdus`, false],
                        [
                          last
                            ? 'Vous passez, mais il court toujours : pas de trophée, et les affaiblis le restent'
                            : again
                              ? 'Vous arrivez, mais sans avoir gagné'
                              : 'Ni pièces ni braise à la halte, et il demandera plus la prochaine fois',
                          false,
                        ],
                      ),
                ],
                [button('Accepter', () => say('accept'))],
              ),
          parley.bargained || shut
            ? null
            : choice(
                'Marchander',
                [
                  fx(
                    [`Réussi : il ne demande plus que ${BRAISE_PRICE} mesures de braise`, true],
                    ['Raté : un char de plus si vous refusez', false],
                  ),
                ],
                tries('bargain', BARGAIN_DC),
              ),
          parley.spoke
            ? null
            : choice(
                'Parler à ses fidèles, par-dessus son épaule',
                [
                  fx(
                    ['Réussi : deux Mèches hésiteront au moment de sauter', true],
                    [
                      'Dans tous les cas : ses Cavaliers ont +1 à l’attaque au premier round',
                      false,
                    ],
                  ),
                ],
                tries('faithful', FAITHFUL_DC),
              ),
          choice(
            shut ? 'Rouler' : 'Refuser',
            [
              h(
                'p',
                { class: 'gp-hint' },
                shut
                  ? 'Il n’attend pas de réponse.'
                  : 'Toujours possible, sans jet. Il s’incline, et il s’éloigne.',
              ),
              fx(
                [`Poursuite : ${p.rounds} rounds. Au bout : ${p.goal}`, null],
                ...(road.flags?.includes('midi-fils')
                  ? [['La lettre à son fils : trois Mèches n’oseront plus sauter', true] as const]
                  : []),
                ...(road.trouble || road.extra || road.degree || repOf(s, 'cavaliers') <= -2
                  ? [['Un char de plus', false] as const]
                  : []),
              ),
            ],
            [button(shut ? 'En route' : 'Refuser', () => say('refuse'), { primary: true })],
          ),
        ),
      ),
    );
  }

  // ------------------------------------------------------------------------------------------
  // Le bandeau de la poursuite

  private drawStrip(s: GameState): void {
    const road = s.road;
    if (!road) return;
    if (road.scene) return this.drawSiteStrip(s);
    const round = s.combat?.round ?? 1;
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
    const max = beast ? maxHpOf(this.session.world, beast) : 1;
    const pace =
      road.pace === 'bolt'
        ? h('span', { class: 'bad', title: '−4 aux attaques de tous' }, 'emballée −4')
        : road.pace === 'rough'
          ? h('span', { class: 'warn', title: '−2 aux attaques de tous' }, 'lancée −2')
          : null;
    const next = roadBeat(s, round + 1);
    const p = pursuitOf(s);
    const mood = moodOf(s);
    // Le dernier ordre donné ce round-ci, et par qui.
    const last = road.given?.filter((o) => o.round === round).at(-1);
    const by = s.creatures.find((c) => c.id === last?.by);
    const wagons = road.vehicles.filter(isWagon);
    const chief = p.convoy ? chiefOf(s) : undefined;
    const soon = [p.dark && round < p.rounds ? `Le noir gagne ${nightAdvance(s)} cases.` : '', next]
      .filter(Boolean)
      .join(' ');
    const own = buggyOf(s)?.hp ?? road.buggy?.hp ?? 0;
    this.strip.replaceChildren(
      h(
        'div',
        { class: 'rr-line' },
        h('b', {}, `${p.name} · ${Math.min(round, p.rounds)}/${p.rounds}`),
        h(
          'span',
          { class: 'rr-item' },
          'Grand-Mère',
          this.gauge(beast?.dead ? 0 : (beast?.hp ?? 0), max),
          `${beast?.dead ? 0 : (beast?.hp ?? 0)}`,
          mood === 'calm'
            ? null
            : h('span', { class: mood === 'tender' ? 'ok' : 'warn' }, MOODS[mood].name),
          pace,
        ),
        h(
          'span',
          { class: 'rr-item rr-minis' },
          ...wagons.map((w) => this.gauge(w.hp, w.hpMax, `${w.name} : ${w.hp}/${w.hpMax} PV`)),
          road.buggy ? this.gauge(own, road.buggy.hpMax, `La Guêpe : ${own} PV`) : null,
        ),
        h('span', { class: 'rr-item' }, `Braise ${road.fuel}`),
        chief
          ? h(
              'span',
              { class: 'rr-item' },
              h('b', {}, chief.name.split(',')[0] ?? ''),
              `${chief.hp}/${maxHpOf(this.session.world, chief)}`,
            )
          : null,
        h(
          'span',
          { class: `rr-item ${last && !last.failed ? 'ok' : 'warn'}` },
          last
            ? `${ORDERS[last.kind].name}${last.failed ? ' : raté' : ''}${by ? ` (${isPilot(by.templateId) ? 'le pilote' : by.name})` : ''}`
            : pilotOf(s)
              ? 'Rênes : pas d’ordre'
              : 'Rênes : personne',
        ),
        soon ? h('span', { class: 'rr-soon' }, h('b', {}, '▸ '), soon) : null,
      ),
      h(
        'div',
        { class: 'rr-more' },
        soon ? h('div', { class: 'rr-next' }, h('b', {}, 'Prochain round'), ` ${soon}`) : null,
        road.elite
          ? h(
              'div',
              { class: 'rr-next' },
              h('b', {}, ELITES[road.elite].name),
              ` ${ELITES[road.elite].rule}`,
            )
          : null,
        p.convoy ? this.convoyLine(s) : null,
        h(
          'div',
          { class: 'rr-all' },
          ...wagons.map((w) =>
            h(
              'span',
              { class: 'rr-item' },
              w.name,
              this.gauge(w.hp, w.hpMax),
              `${w.hp}/${w.hpMax}`,
            ),
          ),
          road.buggy
            ? h('span', { class: 'rr-item' }, 'La Guêpe', `${own}/${road.buggy.hpMax}`)
            : null,
          road.trip && !p.dark
            ? h('span', { class: 'rr-item' }, `Avance sur la nuit : ${crans(road.trip.lead)}`)
            : null,
        ),
        ownedLine(s),
        mood === 'calm' ? null : h('div', {}, h('b', {}, MOODS[mood].name), ` ${MOODS[mood].text}`),
        h(
          'button',
          {
            type: 'button',
            class: 'rr-again',
            onclick: () => {
              if (Date.now() - this.sure < 4000) return this.links.restart();
              this.sure = Date.now();
              this.drawStrip(this.session.state);
            },
          },
          Date.now() - this.sure < 4000 ? 'Tout perdre et recommencer ?' : 'Recommencer',
        ),
      ),
    );
  }

  private gauge(now: number, top: number, title = ''): HTMLElement {
    return h(
      'span',
      { class: `rr-bar${now / top <= 0.35 ? ' low' : ''}`, ...(title ? { title } : {}) },
      h('i', { style: `width:${Math.max(0, Math.round((100 * now) / top))}%` }),
    );
  }

  /** Un convoi ennemi : ses modules, et ce que chacun donne aux siens. */
  private convoyLine(s: GameState): HTMLElement {
    const chief = chiefOf(s);
    return h(
      'div',
      { class: 'rr-next rr-modules' },
      chief
        ? h(
            'span',
            { title: 'S’il tombe, les autres se rendent, et vous choisissez un trophée.' },
            h('b', {}, chief.name),
            ` ${chief.hp}/${maxHpOf(this.session.world, chief)} PV`,
          )
        : null,
      ...carsOf(s)
        .filter((v) => v.module)
        .map((v) => {
          const m = MODULES[v.module ?? 'ac'];
          return h(
            'span',
            {
              class: helps(v) ? '' : 'off',
              title: `${v.name}, ${v.hp}/${v.hpMax} PV. ${m.effect}. Pris (plus un ennemi debout, l’un des vôtres à bord) ou brisé, il n’aide plus personne.`,
            },
            h('b', {}, m.name),
            ` ${m.effect.charAt(0).toLowerCase()}${m.effect.slice(1)}`,
          );
        }),
    );
  }

  /** À l'arrêt : le but, où l'on en est, et le départ. */
  private drawSiteStrip(s: GameState): void {
    const { road } = s;
    const scene = sceneOf(s);
    if (!road?.scene || !scene) return;
    const round = s.combat?.round ?? 1;
    const beast = s.creatures.find((c) => c.id === s.survival?.heartId);
    const hp = beast && !beast.dead ? beast.hp : 0;
    const { done, open } = road.scene;
    const progress = {
      hold: `round ${Math.min(round, scene.need)}/${scene.need}`,
      work: open
        ? 'le passage est libre'
        : `${scene.work?.act ?? 'Travail'} : ${done}/${scene.need}`,
      slay: 'les chasser tous',
      rescue: `à bord : ${done}/${scene.need}`,
      loot: `caisses : ${done}/${scene.need}`,
    }[scene.goal];
    const taken = s.creatures.reduce(
      (n, c) => n + (c.carries && !c.dead ? c.carries.works + c.carries.fuel : 0),
      0,
    );
    const why = rollProblem(s);
    const me = s.creatures.find((c) => c.id === s.combat?.activeId);
    const mine = !!me && me.side === 'party' && !me.npcAlly && !me.structure && !this.busy;
    const left = strandedOf(s);
    const next = roadBeat(s, round + 1);
    const go = (): void => {
      if (!me) return;
      if (left.length > 0 && Date.now() - this.leaving > 4000) {
        this.leaving = Date.now();
        this.drawSiteStrip(this.session.state);
        return;
      }
      this.act({ type: 'rollAway', creatureId: me.id });
    };
    this.strip.replaceChildren(
      h(
        'div',
        { class: 'rr-line' },
        h('b', {}, `${pursuitOf(s).name} · ${progress}`),
        scene.goal === 'hold' ? null : h('span', { class: 'rr-item' }, `round ${round}`),
        h(
          'span',
          { class: 'rr-item' },
          'Grand-Mère',
          this.gauge(hp, beast ? maxHpOf(this.session.world, beast) : 1),
          `${hp}`,
        ),
        h(
          'span',
          { class: 'rr-item rr-minis' },
          ...wagonsOf(s).map((w) => this.gauge(w.hp, w.hpMax, `${w.name} : ${w.hp}/${w.hpMax} PV`)),
        ),
        taken > 0 ? h('span', { class: 'rr-item warn' }, `Volé : ${taken}. Rattrapez-les !`) : null,
        scene.goal === 'hold' || scene.goal === 'slay'
          ? null
          : h(
              'button',
              {
                type: 'button',
                class: 'gp-btn rr-go',
                disabled: !!why || !mine,
                title:
                  why ??
                  (mine
                    ? `Le convoi repart tout de suite.${left.length > 0 ? ' Un Rider laissé en arrière vous rattrape, affaibli.' : ''}`
                    : 'Pendant le tour d’un des vôtres.'),
                onclick: go,
              },
              left.length > 0 && !why
                ? Date.now() - this.leaving < 4000
                  ? `Abandonner ${left.map((c) => c.name).join(', ')} ?`
                  : `Repartir sans ${left.map((c) => c.name).join(', ')}`
                : 'Repartir',
            ),
        h('span', { class: 'rr-soon' }, next ? h('b', {}, '▸ ') : null, next ?? scene.aim),
      ),
      h(
        'div',
        { class: 'rr-more' },
        h(
          'div',
          { class: 'rr-next' },
          h('b', {}, 'Prochain round'),
          ` ${next ?? 'rien d’annoncé.'}`,
        ),
        h('div', {}, scene.aim),
        ownedLine(s),
      ),
    );
  }
  private leaving = 0;

  // ------------------------------------------------------------------------------------------
  // Le pilote

  private ordersKey = '';
  private choices: { ok: boolean; pick: () => void }[] = [];

  /** Au début de chaque round, le pilote attend qu'on lui dise quoi tenter. */
  private drawOrders(s: GameState): void {
    // Une réaction en suspens (point d’héroïsme pendant l’embardée) : l’ordre est déjà donné.
    // Le pilote attend ; ou un héros a pris la parole (Treize) ou les rênes.
    const hand = this.handOf(s, 'reins');
    const pilot = this.busy || s.pendingReaction ? null : (awaitsOrder(s) ?? hand);
    this.orders.classList.toggle('hidden', !pilot);
    const key = pilot ? `${pilot.id}|${s.combat?.round}|${s.rev}` : '';
    if (key === this.ordersKey) return;
    this.ordersKey = key;
    this.choices = [];
    this.game.events.emit('order-preview', null);
    if (!pilot) return;
    const { label, bonus, dc } = driveSkill(this.session.world, pilot);
    const odds = degreeChances(bonus, dc);
    const talent = pilotOfTemplate(pilot.templateId);
    const bound = isBound(s, pilot);
    const pct = (x: number): number => Math.round(x * 100);
    const hint = isNight(s)
      ? `Au prochain round, le noir gagnera ${nightAdvance(s)} cases : la ligne en pointillés.`
      : `Survolez un ordre : la route montre où les chars finiraient.${hand ? ' Échap : fermer.' : ''}`;
    const rule = h('p', { class: 'rr-rule' }, hint);
    const card = ([kind, side]: readonly [RoadOrder, RoadSide?], i: number): HTMLElement => {
      const def = ORDERS[kind];
      const why = driveProblem(s, pilot, kind, side);
      const now = why ? null : orderForecast(s, pilot, kind, side);
      const way = orderSkill(s, this.session.world, pilot, kind);
      const chance = degreeChances(way.bonus, way.dc);
      const fuel = orderFuel(pilot, kind, s);
      const where = side ? ` au ${side === 'north' ? 'nord' : 'sud'}` : '';
      const pick = (): void => {
        this.letGo();
        this.game.events.emit('order-preview', null);
        this.act({
          type: 'drive',
          creatureId: pilot.id,
          order: kind,
          ...(side ? { side } : {}),
        });
      };
      this.choices.push({ ok: !why, pick });
      const el = h(
        'button',
        {
          type: 'button',
          class: `rr-order${why ? ' ko' : ''}`,
          onclick: () => (why ? this.game.events.emit('toast', why, 'warn') : pick()),
        },
        h('kbd', {}, String(i + 1)),
        h('b', {}, `${def.name}${where}`),
        h(
          'span',
          { class: 'rr-cost' },
          [
            '◆'.repeat(orderCost(s, pilot, kind)),
            fuel ? `${fuel} braise` : '',
            kind === 'steady' ? 'sans jet' : `${pct(chance.success + chance.critSuccess)} %`,
          ]
            .filter(Boolean)
            .join(' · '),
        ),
        ...(now?.lines ?? [why ?? '']).map((t) => h('small', {}, t)),
      );
      el.addEventListener('mouseenter', () => {
        rule.textContent = def.text;
        this.game.events.emit('order-preview', now?.moves ?? null);
      });
      el.addEventListener('mouseleave', () => {
        rule.textContent = hint;
        this.game.events.emit('order-preview', null);
      });
      return el;
    };
    this.orders.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h(
          'span',
          { class: 'gp-title' },
          bound ? `Que dit ${pilot.name} à Grand-Mère ?` : `Que tente ${article(pilot)} ?`,
        ),
        h(
          'span',
          { class: 'gp-sub' },
          bound
            ? `Un ordre de plus que le pilote. ${label} +${bonus}, DD ${dc + WORD_DC} de loin. Encore ${wordsLeft(s)} ce round-ci.`
            : talent.calm
              ? `${talent.role}. ${label} +${bonus} contre DD ${dc}. Grand-Mère ne s’emballe pas sur un ordre raté.`
              : `${isPilot(pilot.templateId) && talent.cost > 0 ? `${talent.role}. ` : ''}${label} +${bonus} contre DD ${dc}. Échec critique (${pct(odds.critFailure)} %) : Grand-Mère s’emballe, −4 aux attaques de tous.`,
        ),
      ),
      h(
        'div',
        { class: `rr-order-list${bound ? ' five' : ''}` },
        ...CHOICES.filter(([kind]) => !bound || kind !== 'steady').map(card),
      ),
      rule,
    );
  }

  // ------------------------------------------------------------------------------------------
  // Le bilan

  /** La victoire pose sa question au héros ; la réponse ouvre une variante de son pouvoir. */
  private question(s: GameState): HTMLElement | null {
    const kit = kitById(s.survival?.hero?.kit);
    if (!kit) return null;
    const open = kit.variants.filter((v) => variantOpen(kit.id, v.id));
    return h(
      'div',
      { class: 'rr-ending' },
      h('h3', {}, 'Une question'),
      h('p', { class: 'story' }, kit.question),
      this.answered || open.length === kit.variants.length
        ? h(
            'p',
            { class: 'gp-hint' },
            `Ouvert pour ${kit.name} : ${open.map((v) => `${v.name} (${v.effect})`).join(' ')}`,
          )
        : h(
            'div',
            { class: 'rr-works' },
            ...kit.variants
              .filter((v) => !open.includes(v))
              .map((v) =>
                button(
                  v.answer,
                  () => {
                    noteAnswer(kit.id, v.id);
                    sound.play('bienfait', { duck: true });
                    this.answered = true;
                    this.drawEnd(this.session.state);
                  },
                  { title: `Ouvre « ${v.name} » : ${v.effect}` },
                ),
              ),
          ),
    );
  }

  /** Rang de cette partie, une fois le serveur prévenu. */
  private rank = '';
  private sent = false;

  /** Une partie finie part au classement (avec un compte). */
  private async sendScore(s: GameState): Promise<void> {
    const score = roadScore(s);
    if (this.sent || !score) return;
    this.sent = true;
    const r = await api<{ rank: number; total: number }>('/api/route', {
      method: 'POST',
      body: score,
      timeoutMs: 60000,
    });
    this.rank = r.ok
      ? `${r.rank}${r.rank === 1 ? 'er' : 'e'} sur ${r.total}`
      : r.needAuth || !getToken()
        ? 'connectez-vous depuis l’accueil pour y entrer'
        : r.error;
    this.drawEnd(this.session.state);
  }

  private drawEnd(s: GameState): void {
    noteRun(s);
    void this.sendScore(s);
    const road = s.road;
    const report = road?.report;
    if (!road || !report) return;
    const t = wholeTally(road);
    const by = Object.values(s.survival?.tally?.by ?? {}).sort((a, b) => b.damage - a.damage);
    const line = (label: string, text: string): HTMLElement =>
      h('p', { class: 'rr-fact' }, h('b', {}, label), ` ${text}`);
    const mine = s.creatures.filter(
      (c) => c.side === 'party' && !c.structure && !c.npcAlly && !c.dead,
    );
    const lost = report.result === 'lost';
    paintPanel(this.end, lost ? 'defaite' : 'victoire');
    this.end.replaceChildren(
      paintedHead(
        lost ? 'defaite' : 'victoire',
        report.ending
          ? report.ending.name
          : report.result === 'passed'
            ? 'Vous êtes passés'
            : report.result === 'paid'
              ? 'Vous avez payé'
              : 'La route vous a pris',
        report.act ? `Acte ${'I'.repeat(report.act)}, ${ACTS[report.act].name}` : '',
      ),
      h(
        'div',
        { class: 'gp-body' },
        report.ending
          ? h(
              'div',
              { class: 'rr-ending' },
              h('p', { class: 'story' }, report.ending.text),
              h('p', { class: 'story' }, report.ending.hero),
            )
          : h('p', { class: 'story' }, report.text),
        report.ending ? this.question(s) : null,
        report.act && !report.ending
          ? line('Jusqu’où :', `acte ${'I'.repeat(report.act)}, ${ACTS[report.act].name}`)
          : null,
        line('Encore debout :', mine.map((c) => `${c.name} (${c.hp} PV)`).join(', ') || 'personne'),
        t.lost.length ? line('Tombés du convoi :', t.lost.join(', ')) : null,
        t.wagons.length ? line('Wagons perdus :', t.wagons.join(', ')) : null,
        t.chariots || t.thrown
          ? line(
              'Laissés dans la poussière :',
              [
                t.chariots ? `${t.chariots} char${t.chariots > 1 ? 's' : ''}` : '',
                t.thrown ? `${t.thrown} Cavalier${t.thrown > 1 ? 's' : ''}` : '',
              ]
                .filter(Boolean)
                .join(' et '),
            )
          : null,
        t.seen.length ? line('Partis sous les yeux des leurs :', t.seen.join(', ')) : null,
        t.unseen.length ? line('Personne ne regardait :', t.unseen.join(', ')) : null,
        by.length ? line('Dégâts :', by.map((x) => `${x.name} ${x.damage}`).join(' · ')) : null,
        h(
          'blockquote',
          { class: 'rr-midi' },
          h('b', {}, 'Monseigneur Midi'),
          h('p', {}, `« ${report.midi} »`),
        ),
        report.ending && (road.degree ?? 0) < MAX_DEGREE
          ? line(
              'Ouvert :',
              `le degré ${(road.degree ?? 0) + 1}, « ${degreeDef((road.degree ?? 0) + 1)?.name ?? ''} »`,
            )
          : null,
        this.rank ? line('Classement :', this.rank) : null,
        report.result === 'lost' && road.trip
          ? h(
              'p',
              { class: 'gp-hint' },
              'Ce convoi vous attendra au bout du troisième acte, de l’autre côté.',
            )
          : null,
      ),
      h(
        'div',
        { class: 'gp-foot' },
        button('Voir la route', () => this.end.classList.add('hidden')),
        button('Accueil', () => this.links.home()),
        button('Changer d’équipe', () => this.links.restart()),
        button(
          'Repartir avec les mêmes',
          () => {
            wantSame();
            this.links.restart();
          },
          { primary: true, disabled: lastCrew() ? false : 'Pas encore d’équipe retenue.' },
        ),
      ),
    );
  }
}
