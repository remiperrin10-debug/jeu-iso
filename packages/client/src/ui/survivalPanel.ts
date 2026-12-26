/**
 * Lot 7 : mode survie.
 *  - Étape 2 : bandeau (vague, cœur du fortin, ennemis vaincus), bouton « Lancer la vague », et
 *    fenêtre de fin de run (défaite ou victoire). La run s'enregistre toute seule (SoloSaver).
 *  - Étape 3 : écran de création du magicien (phase « setup ») ; entre deux vagues, montée de niveau,
 *    boss vaincu, événements, et l'Intendance (campPanel.ts).
 */
import type Phaser from 'phaser';
import type {
  EventDef,
  EventChoice,
  EventEffects,
  PactOffer,
  GameState,
  Intent,
  Reward,
  SurvivalState,
  WorkKind,
} from '@jeu-iso/shared';
import {
  kitById,
  survivalMapOf,
  arrivalSides,
  damagedWorks,
  challengerTier,
  isChallenger,
  maxHpOf,
  passageNote,
  sideName,
  SECOND_HALF,
  WAVE_COUNT,
  factorText,
  EVENTS,
  PLACE_EVENTS,
  destinations,
  outingDue,
  guardWarning,
  guardsIn,
  CHALLENGER_TIERS,
  maxRelics,
  formatMoney,
  bossById,
  livingBoss,
  CHECK_NAMES,
  DANGER_NAMES,
  waveLabel,
  dailyChallenge,
  eventHeroes,
  eventEnds,
  heroPointsOf,
  outcomeOf,
  eventChance,
  effectLines,
  EVENT_DEGREE_NAMES,
  eventById,
  eventChoiceProblem,
  eventDc,
  chosenThreat,
  cursedDef,
  runWaveDef,
  omenById,
  omenDue,
} from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import { artId, heroLook } from '../render/art.ts';
import type { Session } from '../session.ts';
import { CampPanel, rewardCard, pactCard } from './campPanel.ts';
import { RegionPanel } from './regionPanel.ts';
import { MapPlan } from './mapPlan.ts';
import {
  curseWindow,
  heroQuestion,
  legendScreen,
  oathWindow,
  omenWindow,
  rewardWindow,
  runStory,
  swapWindow,
  waveReport,
} from './runWindows.ts';
import { ShopPanel } from './shopPanel.ts';
import { button, h, portraitImg, warned } from './dom.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { degreeClass, fateWheel, rollDegree } from './fateWheel.ts';
import { HeroSetupForm, LevelUpForm, lastStart } from './heroBuilder.ts';
import { openTier, winTier } from './tiers.ts';
import { noteAnswer, noteRun, variantOpen } from './unlocks.ts';

/** Récit illustré : une scène peinte (public/images/evenements) à gauche du texte. */
function tale(
  image: string | undefined,
  look: string,
  ...text: (HTMLElement | null)[]
): HTMLElement {
  if (!image) return h('div', {}, ...text);
  const src = image.includes('/') ? `images/${image}.webp` : `images/evenements/${image}.webp`;
  const img = h('img', { src, alt: '' });
  return h('div', { class: `sv-tale ${look}` }, img, h('div', {}, ...text));
}

const ALL_EVENTS = [...EVENTS, ...PLACE_EVENTS];

/** Événement sans scène peinte : la vue de sa carte, ou la scène d'un autre, en attendant. */
const eventImage = (e: EventDef | undefined): string | undefined =>
  e?.mapId ? `cartes/${e.mapId}` : (e?.image ?? e?.id);

/** Fin de run : la scène du fortin, ou la vue de la carte, dorée si elle a tenu, éteinte sinon. */
const endImage = (map: string, won: boolean): [string, string] =>
  map === 'fortin' ? [won ? 'victoire' : 'siege', ''] : [`cartes/${map}`, won ? 'held' : 'fallen'];

/** Demande de « Même départ » portée par l'adresse ; elle ne sert qu'une fois. */
function takeSameStart(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('meme')) return false;
  url.searchParams.delete('meme');
  window.history.replaceState(null, '', url);
  return true;
}

/** « Palier 3 », et les règles que ce palier ajoute. */
const tierLabel = (s: GameState): string => `Palier ${challengerTier(s)}`;
const tierText = (s: GameState): string =>
  CHALLENGER_TIERS.slice(1, challengerTier(s))
    .map((t) => `${t.name} : ${t.rule}`)
    .join('\n');

/** « est, nord et ouest ». */
const LIST = new Intl.ListFormat('fr', { type: 'conjunction' });

/** Outil de pose sur la carte, entre les vagues (événement « trap-mode »). */
export type MapTool = 'remove' | 'mend' | 'plate' | 'guard' | WorkKind;

export interface SurvivalLinks {
  /** Nouvelle run (sur le compte) ; absent hors ligne. */
  newRun?: (same?: boolean) => void;
  /** Retour à l'accueil. */
  home: () => void;
  /** Étape 4 : place de la run terminée au tableau des scores (absent hors ligne). */
  rank?: () => Promise<{ rank: number; total: number } | null>;
}

/** Ce que ce choix peut donner, tiré d'avance : on voit l'effet avant de décider. */
function giftLines(run: SurvivalState, c: EventChoice): HTMLElement[] {
  const ends = [c.success, c.failure, c.crit, c.fumble];
  const gifts = run.eventGifts;
  return [
    ends.some((o) => o?.relic) ? gifts?.relic : undefined,
    ends.some((o) => o?.permanent) ? gifts?.permanent : undefined,
    ends.some((o) => o?.gift === 'rune') ? gifts?.rune : undefined,
    ends.some((o) => o?.gift === 'scrolls') ? gifts?.scrolls : undefined,
    c.cost?.ware === undefined ? undefined : gifts?.wares?.[c.cost.ware]?.reward,
  ]
    .filter((r) => r !== undefined)
    .map((r) => h('span', { class: 'gift' }, `${r.label} : ${r.description}`));
}

/** Effets d'un dénouement, en vert ou en rouge. */
function effectList(o: EventEffects): HTMLElement {
  const lines = effectLines(o);
  return h(
    'span',
    { class: 'fx' },
    ...(lines.length === 0
      ? [h('i', {}, 'Rien ne se passe')]
      : lines.map((l) => h('i', { class: l.good === null ? '' : l.good ? 'up' : 'down' }, l.text))),
  );
}

export class SurvivalPanel {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly bar: HTMLElement;
  private readonly info: HTMLElement;
  private readonly next: HTMLElement;
  private readonly end: HTMLElement;
  private readonly camp: CampPanel;
  private readonly plan: MapPlan;
  private readonly route: RegionPanel;
  private readonly shop: ShopPanel;
  private readonly modal: HTMLElement;
  /** Bloque la carte derrière une fenêtre qui attend une décision. */
  private readonly veil = h('div', { class: 'sv-veil hidden' });
  /** Événement entre deux vagues, puis son dénouement. */
  private readonly event: HTMLElement;
  private eventKey = '';
  private noteClosed = '';
  /** Dénouement dont la roue a déjà tourné. */
  private spun = '';
  private readonly links: SurvivalLinks;
  private busy = false;
  private shownEnd = '';
  private setupForm: HeroSetupForm | null = null;
  /** « Même départ » en cours. */
  private restarting = false;
  private levelForm: { level: number; form: LevelUpForm } | null = null;
  private levelLater = 0;
  private tool: MapTool | null = null;

  constructor(session: Session, game: Phaser.Game, links: SurvivalLinks) {
    this.session = session;
    this.game = game;
    this.links = links;
    this.info = h('div', { class: 'sv-run-info' });
    this.next = h('div', { class: 'sv-run-next' });
    this.bar = h('div', { class: 'sv-run' }, this.info, this.next);
    this.end = h('div', { class: 'gp-panel sv-run-end hidden' });
    this.camp = new CampPanel(session, {
      act: (intent) => this.act(intent),
      tool: () => this.tool,
      setTool: (tool) => this.setTool(tool),
      levelUp: () => {
        this.levelLater = 0;
        this.refresh();
      },
      openMap: () => this.route.open(),
      openShop: () => this.shop.open(),
      openCards: () => {
        this.cardsLater = -1;
        this.refresh();
      },
    });
    this.shop = new ShopPanel(session, {
      act: (intent) => this.act(intent),
      closed: () => this.refresh(),
    });
    this.route = new RegionPanel(session, {
      travel: (place) => this.act({ type: 'travel', place }),
      closed: () => this.refresh(),
    });
    this.modal = h('div', { class: 'hb-backdrop hidden' });
    // Le voile suit les fenêtres : il est là tant que l'une d'elles est ouverte.
    const veil = new MutationObserver(() => {
      const open = [this.event, this.end].some((e) => !e.classList.contains('hidden'));
      this.veil.classList.toggle('hidden', !open);
    });
    this.event = h('div', { class: 'gp-panel sv-event hidden' });
    for (const e of [this.event, this.end])
      veil.observe(e, { attributes: true, attributeFilter: ['class'] });
    this.plan = new MapPlan(session, game);
    document.body.append(
      this.veil,
      this.plan.el,
      this.heartFlash,
      this.bar,
      this.camp.el,
      this.end,
      this.event,
      this.route.el,
      this.shop.el,
      this.modal,
    );
    session.subscribe(() => this.refresh());
    // Pendant les animations, on ne lance pas la vague suivante.
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
    game.events.on('heart-hit', (amount: number) => this.heartHit(amount));
    game.events.on('map-tool', (tool: MapTool | null) => this.setTool(tool));
    onEscape(ESCAPE.sheet, () => this.shop.close() || this.route.close());
    onEscape(ESCAPE.tool, () => {
      const placing = !!this.tool;
      this.setTool(null);
      return placing;
    });
    this.refresh();
  }

  private act(intent: Intent): string | null {
    const err = this.session.act(intent);
    if (err) this.game.events.emit('toast', err, 'error');
    return err;
  }

  private setTool(tool: MapTool | null): void {
    if (this.tool === tool) return;
    this.tool = tool;
    this.game.events.emit('trap-mode', tool);
    this.camp.invalidate();
    this.refresh();
  }

  private refresh(): void {
    const s = this.session.state;
    const run = s.survival;
    if (!run) {
      this.bar.classList.add('hidden');
      return;
    }
    this.refreshSetup(s);
    for (const id of noteRun(s))
      this.game.events.emit('toast', `Nouveau héros : ${kitById(id)?.name ?? id} vous attend.`);
    this.bar.classList.toggle('hidden', run.phase === 'setup');
    this.bar.classList.toggle('in-combat', !!s.combat);
    const heart = s.creatures.find((c) => c.id === run.heartId);
    const heartMax = heart ? maxHpOf(this.session.world, heart) : 0;
    const wave =
      run.phase === 'fight'
        ? `${waveLabel(run.wave)} — ${runWaveDef(run).name}`
        : run.phase === 'lost'
          ? `Run finie à la ${waveLabel(run.wave).toLowerCase()}`
          : run.phase === 'won'
            ? `Les ${run.triumph ? SECOND_HALF : WAVE_COUNT} vagues sont repoussées !`
            : run.wave === 0
              ? `Survie — ${WAVE_COUNT} vagues à repousser`
              : `${waveLabel(run.wave)} repoussée`;
    const mode =
      challengerTier(s) > 1
        ? h('span', { class: 'sv-mode', title: tierText(s) }, tierLabel(s))
        : '';
    const hpNow = heart && !heart.dead ? heart.hp : 0;
    // Pendant les animations, la barre descend coup par coup, avec les coups.
    if (!s.combat || this.heartShown === null || hpNow > this.heartShown) this.heartShown = hpNow;
    else if (hpNow < this.heartShown && !this.busy)
      // Les coups pas encore montrés arrivent juste après ; sinon (vue passée), on s'aligne.
      window.setTimeout(() => {
        if (this.busy) return;
        this.heartShown = this.heartNow;
        this.drawHeart();
      }, 500);
    this.heartMax = heartMax;
    this.heartNow = hpNow;
    // Étape C : les PV du boss.
    const alive = livingBoss(s);
    const boss = alive
      ? ` · Boss ${alive.boss.hp}${alive.boss.tempHp ? ` +${alive.boss.tempHp}` : ''}/${maxHpOf(this.session.world, alive.boss)} PV`
      : '';
    // La roue tourne encore : la bourse et l'Intendance ne disent rien avant elle.
    const hush = this.spinning(run);
    // Refonte du HUD : en combat, une ligne courte.
    if (!hush)
      this.info.replaceChildren(
        h('b', {}, wave),
        mode,
        s.combat ? `${boss} · Cœur ` : ` · ${survivalMapOf(s).heartName} : `,
        this.heartBar,
        s.combat
          ? ''
          : ` · Ennemis vaincus : ${run.kills} · Score : ${run.xp}${run.curses?.length ? ` (${factorText(run)})` : ''}${run.level ? ` · Niveau ${run.level}` : ''} · ${formatMoney(s.money)}`,
      );
    this.drawHeart();
    this.next.replaceChildren();
    const prep = run.phase === 'prep' && !s.combat;
    if (prep) {
      const n = run.wave + 1;
      const chosen = chosenThreat(run);
      const due = outingDue(s);
      const undecided = due || (!!run.threats?.length && !chosen);
      const def = cursedDef(s, n, runWaveDef(run));
      const passage = passageNote(s);
      const wait = this.busy
        ? 'Attendez la fin des animations.'
        : run.oathOffer?.length
          ? 'Choisissez d’abord le serment qu’Ost reçoit.'
          : run.curseOffer?.length
            ? 'Choisissez d’abord une malédiction.'
            : run.pendingLevel
              ? `Montez d’abord au niveau ${run.pendingLevel} (panneau Intendance).`
              : run.relicOffer?.length
                ? 'Choisissez d’abord la relique du boss.'
                : run.offer?.length
                  ? 'Choisissez d’abord une récompense (panneau Intendance).'
                  : run.eventId
                    ? 'Répondez d’abord à l’événement.'
                    : run.pactOffer?.length
                      ? 'Acceptez ou refusez d’abord un pacte.'
                      : due
                        ? 'Faites d’abord une sortie (carte de route).'
                        : undecided
                          ? 'Choisissez d’abord la prochaine menace (panneau Intendance).'
                          : false;
      this.next.append(
        h(
          'span',
          { class: 'gp-sub' },
          undecided
            ? due
              ? `Vague ${n} : votre route décidera de l’ennemi.`
              : `Vague ${n} : choisissez la prochaine menace dans l’Intendance.`
            : `Prochaine : ${def.name}${run.nextBoss ? ' (boss)' : n === WAVE_COUNT ? ' (le chef)' : chosen ? ` (${DANGER_NAMES[chosen.danger].toLowerCase()})` : ''} · ${LIST.format((arrivalSides(s) ?? []).map((x) => sideName(s, this.session.world, x))) || `${def.sides} côté${def.sides > 1 ? 's' : ''}`}.${n === 1 ? ' Placez-vous et préparez vos sorts (C : fiche).' : ''}${omenById(run.omen?.chosen) ? ` Ismérie a prédit : ${omenById(run.omen?.chosen)?.fact}` : ''}`,
        ),
        ...(passage ? [h('span', { class: 'gp-sub sv-passage' }, passage)] : []),
        button('Voir la carte', () => this.game.events.emit('show-map')),
        ...(run.region
          ? [
              button('Route', () => this.route.open(), {
                primary: due,
                title: this.canPush(run)
                  ? 'Il vous reste de quoi pousser jusqu’à un second lieu.'
                  : 'Où aller entre deux vagues.',
              }),
            ]
          : []),
        button(omenDue(s) ? 'Faire prédire Ismérie' : `Lancer la vague ${n}`, () => this.launch(), {
          primary: true,
          disabled: wait,
        }),
      );
    }
    // Fin de run : la fenêtre se ferme pour voir la carte, les choix restent dans le bandeau.
    if (run.phase === 'lost' || run.phase === 'won')
      this.next.append(
        button('Résultat', () => this.end.classList.remove('hidden')),
        ...this.leaveButtons(run),
      );
    if (this.tool === 'mend' && damagedWorks(s, this.session.world).length === 0)
      this.setTool(null);
    if (!prep) this.setTool(null);
    this.plan.refresh(prep);
    if (!hush || !prep) this.camp.refresh(s, prep);
    this.shop.refresh(s, prep);
    this.refreshLevelUp(s, prep);
    this.refreshEvent(s, prep);
    this.refreshRoute(s, prep);
    this.showEnd(s);
  }

  /** Un jet d'événement dont la roue n'a pas fini de tourner. */
  private spinning(run: SurvivalState): boolean {
    const note = run.phase === 'prep' ? run.eventNote : null;
    if (!note?.roll || note.roll.kept) return false;
    const key = `${run.wave}|${note.title}`;
    return this.spun !== key && this.noteClosed !== key;
  }

  /** De quoi pousser jusqu'à un second lieu avant la vague ? */
  private canPush(run: SurvivalState): boolean {
    return run.region?.legs === 1 && destinations(run.region).length > 0;
  }

  /** La carte de route s'ouvre d'elle-même quand il ne reste plus qu'à partir, une fois par vague. */
  private refreshRoute(s: GameState, prep: boolean): void {
    const run = s.survival;
    if (!prep || !run) {
      this.route.close();
      return;
    }
    const free =
      !this.busy &&
      !this.levelForm &&
      this.reportSeen === run.wave &&
      !run.offer?.length &&
      !run.relicOffer?.length &&
      !run.curseOffer?.length &&
      !run.oathOffer?.length &&
      !run.eventId &&
      !run.pactOffer?.length &&
      (!run.pendingLevel || this.levelLater === run.pendingLevel);
    if (free && outingDue(s) && this.routeShown !== run.wave) {
      this.routeShown = run.wave;
      this.route.open();
    }
    this.route.refresh();
  }
  private routeShown = -1;

  /** Barre de vie du cœur : verte, puis orange sous 50 % et rouge sous 25 %. */
  private drawHeart(): void {
    const ratio = this.heartMax > 0 ? (this.heartShown ?? 0) / this.heartMax : 0;
    this.heartFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    this.heartText.textContent = `${this.heartShown ?? 0}/${this.heartMax}`;
    this.heartBar.classList.toggle('low', ratio <= 0.5 && ratio > 0.25);
    this.heartBar.classList.toggle('dire', ratio <= 0.25);
    const level = ratio <= 0.25 ? 2 : ratio <= 0.5 ? 1 : 0;
    const fight = this.session.state.combat && (this.heartShown ?? 0) > 0;
    if (level > this.heartAlert && fight) {
      const name = survivalMapOf(this.session.state).heartName;
      this.game.events.emit(
        'banner',
        level === 2
          ? `${name} : il va céder ! ${this.heartShown}/${this.heartMax} PV`
          : `${name} : moins de la moitié`,
      );
      sound.play('boss-arrive', { volume: 0.5 });
    }
    this.heartAlert = level;
  }

  /** Un coup sur le cœur : la barre tremble et l'écran rougit aux bords. */
  private heartHit(amount: number): void {
    this.heartShown = Math.max(this.heartNow, (this.heartShown ?? 0) - amount);
    this.drawHeart();
    for (const el of [this.heartBar, this.heartFlash]) {
      el.classList.remove('hit');
      void el.offsetWidth;
      el.classList.add('hit');
    }
  }
  private heartShown: number | null = null;
  private heartNow = 0;
  private heartMax = 0;
  /** 0 : rien ; 1 : sous 50 % annoncé ; 2 : sous 25 %. */
  private heartAlert = 0;
  private readonly heartFill = h('i', {});
  private readonly heartText = h('span', {});
  private readonly heartBar = h('span', { class: 'sv-heart' }, this.heartFill, this.heartText);
  private readonly heartFlash = h('div', { class: 'sv-flash' });

  // ------------------------------------------------------------------------------------------
  // Création du magicien
  // ------------------------------------------------------------------------------------------

  private refreshSetup(s: GameState): void {
    const setup = s.survival?.phase === 'setup';
    if (!setup) {
      if (this.setupForm) {
        this.setupForm.el.remove();
        this.setupForm = null;
      }
      if (!this.levelForm) this.modal.classList.add('hidden');
      return;
    }
    if (this.setupForm) return;
    const date = s.survival?.daily;
    // « Même départ » : le dernier personnage et ses réglages, sans repasser par la fiche.
    if (this.restarting) return;
    const last = !date && takeSameStart() ? lastStart() : null;
    if (last) {
      // Après ce rafraîchissement : la partie change sous nos pieds sinon.
      this.restarting = true;
      window.setTimeout(() => {
        const err = this.session.act({
          type: 'configureHero',
          spec: last.spec,
          prepared: last.prepared,
          ...last.field,
        });
        this.restarting = false;
        // Refusé (personnage d'une ancienne version) : la fiche s'ouvre.
        if (err) this.refresh();
      }, 0);
      return;
    }
    this.setupForm = new HeroSetupForm({
      onMap: (mapId) => this.game.events.emit('map-displayed', mapId),
      ...(date ? { daily: dailyChallenge(date) } : {}),
      submit: (spec, prepared, field) =>
        this.session.act({ type: 'configureHero', spec, prepared, ...field }),
    });
    this.modal.replaceChildren(this.setupForm.el);
    this.modal.classList.remove('hidden');
  }

  // ------------------------------------------------------------------------------------------
  // Montée de niveau
  // ------------------------------------------------------------------------------------------

  private refreshLevelUp(s: GameState, prep: boolean): void {
    const run = s.survival;
    // Une fenêtre à la fois : le bilan, les reliques, les serments et les cartes passent d'abord.
    const others =
      !!run &&
      ((!!run.report && run.report.wave === run.wave && this.reportSeen !== run.wave) ||
        !!run.oathOffer?.length ||
        !!run.relicOffer?.length ||
        !!run.curseOffer?.length ||
        (!!run.offer?.length && this.cardsLater !== run.wave));
    const level = prep && run?.hero && !others ? (run.pendingLevel ?? 0) : 0;
    if (!level || this.levelLater === level) {
      if (this.levelForm) {
        this.levelForm.form.el.remove();
        this.levelForm = null;
        if (!this.setupForm) this.modal.classList.add('hidden');
      }
      return;
    }
    if (this.levelForm?.level === level) return;
    const hero = s.creatures.find((c) => c.id === run?.heroId);
    const base = run?.hero;
    if (!hero || !base) return;
    const slots = (hero.spellcasting?.slots ?? []).filter((x) => x.kind !== 'font');
    const form = new LevelUpForm(
      base,
      level,
      slots,
      {
        submit: (choices) => this.session.act({ type: 'levelUp', choices }),
        cancel: () => {
          this.levelLater = level;
          this.refresh();
        },
      },
      run?.levelTraits ?? [],
    );
    this.levelForm = { level, form };
    this.modal.replaceChildren(form.el);
    this.modal.classList.remove('hidden');
  }

  /** Boss vaincu : son portrait, et une relique à garder parmi trois. */
  private bossDown(s: GameState, run: SurvivalState, offer: readonly Reward[]): void {
    const boss = bossById(run.boss?.id);
    const relics = offer.some((r) => r.id !== 'or');
    const full = (run.relics ?? []).length >= maxRelics(s);
    const take = (r: Reward, index: number): void => {
      // Au maximum : il faut d'abord dire laquelle on rend.
      if (full && r.id !== 'or') {
        this.swap = index;
        this.refresh();
      } else this.act({ type: 'chooseRelic', index });
    };
    // Une relique gagnée ailleurs (prime, événement), alors qu'on en a déjà le maximum.
    if (run.relicWhy) {
      this.event.replaceChildren(
        h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, run.relicWhy)),
        h(
          'div',
          { class: 'gp-body' },
          h(
            'p',
            { class: 'story' },
            'Vous portez déjà toutes les reliques que vous pouvez éveiller. Échangez l’une des vôtres, ou prenez l’or.',
          ),
          h('div', { class: 'sv-relics' }, ...offer.map((r, i) => rewardCard(r, () => take(r, i)))),
        ),
      );
      return;
    }
    this.event.replaceChildren(
      h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, 'Boss vaincu')),
      h(
        'div',
        { class: 'gp-body' },
        h(
          'div',
          { class: 'sv-fallen' },
          portraitImg(boss?.templateId ?? ''),
          h(
            'div',
            {},
            h('b', {}, boss?.name ?? 'Le boss'),
            h(
              'p',
              { class: 'story' },
              !relics
                ? 'Il reste son or.'
                : full
                  ? 'Dans ses affaires, trois objets chargés de magie. Vous portez déjà le maximum : échangez l’une de vos reliques, ou prenez l’or.'
                  : 'Dans ses affaires, trois objets chargés de magie. Vous ne pourrez en éveiller qu’un.',
            ),
          ),
        ),
        h('div', { class: 'sv-relics' }, ...offer.map((r, i) => rewardCard(r, () => take(r, i)))),
      ),
    );
  }

  /** Bilan de la vague d'abord, puis les reliques d'un boss, puis les trois cartes. Vrai : affichée. */
  private waveWindows(s: GameState, run: SurvivalState): boolean {
    if (this.legend) {
      this.event.classList.add('hidden');
      return true;
    }
    const show = (key: string, look: string, draw: () => HTMLElement[]): boolean => {
      this.event.classList.remove('boss');
      this.event.classList.toggle('cards', look === 'cards');
      if (key !== this.eventKey) {
        this.eventKey = key;
        this.event.replaceChildren(...draw());
        this.event.classList.remove('hidden');
      }
      return true;
    };
    if (run.report?.wave === run.wave && this.reportSeen !== run.wave)
      return show(`bilan|${run.wave}`, '', () =>
        waveReport(run, () => {
          this.reportSeen = run.wave;
          this.eventKey = '-';
          this.refresh();
        }),
      );
    this.reportSeen = run.wave;
    if (run.oathOffer?.length)
      return show(`serment|${s.rev}`, 'cards', () =>
        oathWindow(run, (index) => {
          sound.play('bienfait', { duck: true });
          this.act({ type: 'chooseOath', index });
        }),
      );
    if (run.relicOffer?.length) return false;
    if (run.curseOffer?.length)
      return show(`malediction|${run.wave}`, 'cards', () =>
        curseWindow(s, run, (index) => {
          sound.play('evenement', { duck: true });
          this.act({ type: 'chooseCurse', index });
        }),
      );
    if (this.omenOpen && !omenDue(s)) this.omenOpen = false;
    if (this.omenOpen)
      return show(`prediction|${s.rev}`, 'cards', () =>
        omenWindow(s, {
          take: (index) => {
            sound.play('evenement', { duck: true });
            this.act({ type: 'chooseOmen', index });
          },
          silent: () => void this.act({ type: 'chooseOmen', silent: true }),
          redraw: () => void this.act({ type: 'chooseOmen', redraw: true }),
          later: () => {
            this.omenOpen = false;
            this.refresh();
          },
        }),
      );
    if (!run.offer?.length || this.cardsLater === run.wave) return false;
    return show(`cartes|${s.rev}`, 'cards', () =>
      rewardWindow(s, this.session.world, run, {
        take: (index) => void this.act({ type: 'chooseReward', index }),
        reroll: () => void this.act({ type: 'rerollOffer' }),
        later: () => {
          this.cardsLater = run.wave;
          this.refresh();
        },
      }),
    );
  }
  private reportSeen = -1;
  /** Fenêtre des prédictions d'Ismérie, ouverte par « Lancer la vague ». */
  private omenOpen = false;
  /** « Plus tard » : la vague dont on a remis les cartes à plus tard. */
  private cardsLater = -1;
  /** Relique voulue, au maximum : on choisit celle qui part. */
  private swap: number | null = null;

  private swapFor(run: SurvivalState, wanted: Reward, index: number): void {
    this.event.replaceChildren(
      ...swapWindow(run, wanted, {
        drop: (drop) => {
          this.swap = null;
          this.act({ type: 'chooseRelic', index, drop });
        },
        back: () => {
          this.swap = null;
          this.refresh();
        },
      }),
    );
  }

  /** Trois fragments réunis : l'annonce prend tout l'écran, une fois. */
  private watchLegends(run: SurvivalState | null | undefined): void {
    const have = run?.legends?.length ?? 0;
    if (!run || this.legendsKnown === null || run.phase === 'setup') {
      this.legendsKnown = run ? have : null;
      return;
    }
    const got = run.legends?.[have - 1];
    if (have <= this.legendsKnown || !got || this.busy) {
      if (have < this.legendsKnown) this.legendsKnown = have;
      return;
    }
    this.legendsKnown = have;
    sound.play('bienfait', { duck: true });
    this.legend = legendScreen(got, () => {
      this.legend = null;
      this.refresh();
    });
    document.body.append(this.legend);
  }
  private legendsKnown: number | null = null;
  private legend: HTMLElement | null = null;

  /** Boss vaincu ; sinon l'événement : texte et choix, puis le dénouement jusqu'à « Continuer ». */
  private refreshEvent(s: GameState, prep: boolean): void {
    const run = s.survival;
    this.watchLegends(run);
    if (run && prep && !this.busy && this.waveWindows(s, run)) return;
    this.event.classList.remove('cards');
    const relics = prep && !this.busy && !this.legend ? run?.relicOffer : null;
    this.event.classList.toggle('boss', !!relics?.length);
    if (run && relics?.length) {
      const key = `boss|${run.wave}|${relics.map((r) => r.id).join()}|${this.swap ?? ''}`;
      if (key === this.eventKey) return;
      this.eventKey = key;
      this.event.classList.remove('hidden');
      const wanted = this.swap === null ? undefined : relics[this.swap];
      if (wanted) this.swapFor(run, wanted, this.swap ?? 0);
      else this.bossDown(s, run, relics);
      return;
    }
    const note = prep ? run?.eventNote : null;
    const noteKey = note ? `${run?.wave}|${note.title}` : '';
    // Le dénouement du chemin d'abord, puis ce qui attend dans le lieu.
    const unread = !!run?.region && !!note && noteKey !== this.noteClosed;
    const event = prep && run?.eventId && !unread ? eventById(run.eventId) : undefined;
    const pacts = prep && !unread && !run?.eventId ? run?.pactOffer : null;
    if (run && pacts?.length && !this.busy && !this.levelForm) {
      const key = `pacte|${s.rev}`;
      if (key === this.eventKey) return;
      if (!this.eventKey) sound.play('evenement', { duck: true });
      this.eventKey = key;
      this.event.classList.remove('hidden');
      this.altar(pacts);
      return;
    }
    const wanted =
      !this.busy &&
      !this.levelForm &&
      !this.legend &&
      (event || (note && noteKey !== this.noteClosed));
    if (!run || !wanted) {
      this.event.classList.add('hidden');
      this.eventKey = '';
      return;
    }
    const pending = event ? run.eventRoll : null;
    const key = pending
      ? `jet|${run.wave}|${event?.id}|${pending.roll.natural}`
      : `${s.rev}|${event?.id ?? noteKey}`;
    if (key === this.eventKey) return;
    if (!this.eventKey && event) sound.play('evenement', { duck: true });
    this.eventKey = key;
    this.event.classList.remove('hidden');
    const title = (t: string): HTMLElement =>
      h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, t));
    if (event && pending) {
      this.event.replaceChildren(title(event.title), this.fateChoice(s, event, pending));
      return;
    }
    // La roue d'abord : le texte et les effets se découvrent quand l'aiguille s'arrête.
    if (!event && note?.roll && !note.roll.kept && this.spun !== noteKey) {
      const { roll } = note;
      const who = s.creatures.find((c) => c.id === roll.heroId)?.name ?? 'Votre héros';
      this.event.replaceChildren(
        title(note.title),
        h(
          'div',
          { class: 'gp-body' },
          fateWheel(roll, `${who}, ${CHECK_NAMES[roll.check]}`, () => {
            const degree = rollDegree(roll);
            const ok = degree === 'success' || degree === 'critSuccess';
            sound.play(ok ? 'bienfait' : 'ui-refus');
            window.setTimeout(() => {
              this.spun = noteKey;
              this.eventKey = '-';
              this.refresh();
            }, 1100);
          }),
        ),
      );
      return;
    }
    if (!event) {
      this.event.replaceChildren(
        title(note?.title ?? ''),
        h(
          'div',
          { class: 'gp-body' },
          tale(
            eventImage(ALL_EVENTS.find((e) => e.title === note?.title)),
            '',
            note?.roll
              ? h(
                  'p',
                  { class: 'gp-hint' },
                  `${s.creatures.find((c) => c.id === note.roll?.heroId)?.name ?? 'Votre héros'}, ${CHECK_NAMES[note.roll.check]} ${note.roll.natural + note.roll.bonus} contre DD ${note.roll.dc} : ${EVENT_DEGREE_NAMES[rollDegree(note.roll)].toLowerCase()}`,
                )
              : h('span', {}),
            h('p', { class: 'story' }, note?.text ?? ''),
            ...(note?.got ?? []).map((g) => h('p', { class: 'gain' }, g)),
            ...(note?.lost ?? []).map((g) => h('p', { class: 'loss' }, g)),
          ),
          button(
            'Continuer',
            () => {
              this.noteClosed = noteKey;
              this.refresh();
            },
            { primary: true },
          ),
        ),
      );
      return;
    }
    this.event.replaceChildren(
      title(event.title),
      h(
        'div',
        { class: 'gp-body' },
        tale(eventImage(event), '', h('p', { class: 'story' }, event.text)),
        h(
          'div',
          { class: 'sv-choices' },
          // Un choix que ce mode interdit toujours ne s'affiche pas.
          ...event.choices.flatMap((c, i) =>
            c.calm && isChallenger(s) ? [] : [this.eventChoice(s, run, c, i)],
          ),
        ),
      ),
    );
  }

  /** Autel sombre : un pacte parmi trois, ou aucun. */
  private altar(offers: readonly PactOffer[]): void {
    this.event.replaceChildren(
      h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, 'Autel sombre')),
      h(
        'div',
        { class: 'gp-body' },
        tale(
          'autel',
          '',
          h(
            'p',
            { class: 'story' },
            'La pierre est tiède, et l’encre encore fraîche. Trois contrats, une plume, et de la place pour un seul nom.',
          ),
          h('p', { class: 'gp-hint' }, 'Le malus dure jusqu’à la fin de la partie.'),
        ),
        h(
          'div',
          { class: 'sv-rewards sv-altar' },
          ...offers.map((o, i) =>
            pactCard(
              o,
              () => this.act({ type: 'choosePact', index: i }),
              guardWarning(this.session.state, guardsIn(o.gain)),
            ),
          ),
        ),
        button('Refuser les trois', () => this.act({ type: 'choosePact', index: null })),
      ),
    );
  }

  /** Jet raté : la roue, puis s'y tenir ou la relancer contre un point d'héroïsme. */
  private fateChoice(
    s: GameState,
    event: EventDef,
    { index, roll }: NonNullable<SurvivalState['eventRoll']>,
  ): HTMLElement {
    const choice = event.choices[index];
    const hero = s.creatures.find((c) => c.id === roll.heroId);
    const name = hero?.name ?? 'Votre héros';
    const points = hero ? heroPointsOf(hero) : 0;
    const settle = (reroll: boolean): void => {
      this.act({ type: 'settleEvent', reroll });
    };
    const options = h(
      'div',
      { class: 'sv-fate' },
      h(
        'div',
        { class: 'sv-choice' },
        h('div', { class: 'head' }, h('b', {}, 'S’y tenir')),
        choice ? effectList(outcomeOf(choice, rollDegree(roll))) : null,
        h(
          'div',
          { class: 'who' },
          button('Accepter', () => settle(false)),
        ),
      ),
      h(
        'div',
        { class: 'sv-choice' },
        h(
          'div',
          { class: 'head' },
          h('b', {}, 'Forcer le destin'),
          h('span', { class: 'cost' }, `1 point d’héroïsme (${name} en a ${points})`),
        ),
        h(
          'span',
          { class: 'fx' },
          h(
            'i',
            {},
            `${choice ? eventChance(choice, roll.bonus, roll.dc) : 0} % de réussir ; le second jet compte, même pire.`,
          ),
        ),
        h(
          'div',
          { class: 'who' },
          button('Relancer', () => settle(true), { primary: true }),
        ),
      ),
    );
    const wheel = fateWheel(roll, `${name}, ${CHECK_NAMES[roll.check]}`, () => {
      sound.play('ui-refus');
      options.classList.add('on');
    });
    return h('div', { class: 'gp-body' }, wheel, options);
  }

  /** Un choix : son prix, ses dénouements avec leurs chances, et qui peut le tenter. */
  private eventChoice(
    s: GameState,
    run: SurvivalState,
    c: EventChoice,
    index: number,
  ): HTMLElement {
    const why = eventChoiceProblem(s, c);
    const ware = c.cost?.ware === undefined ? undefined : run.eventGifts?.wares?.[c.cost.ware];
    const price = [
      c.cost?.gold ? `${c.cost.gold} po` : '',
      c.cost?.pieces ? `${c.cost.pieces} pièces de construction` : '',
      c.cost?.keys ? `1 clé (vous en avez ${run.region?.keys ?? 0})` : '',
      c.cost?.provisions ? `${c.cost.provisions} provision` : '',
      ware ? formatMoney(ware.price) : '',
    ]
      .filter(Boolean)
      .join(' et ');
    const head = h(
      'div',
      { class: 'head' },
      h('b', {}, ware?.reward.label ?? c.label),
      price ? h('span', { class: 'cost' }, price) : null,
    );
    // Des recrues que la garnison ne peut pas loger : on le dit avant, et le premier clic insiste.
    const recruits = Math.max(
      0,
      ...[c.success, c.failure, c.crit, c.fumble].map((o) => o?.guards ?? 0),
      guardsIn(ware?.reward),
    );
    const w = warned(why ? null : guardWarning(s, recruits));
    const act = (heroId?: string): void => {
      w.ask(() => {
        this.act({ type: 'chooseEvent', index, ...(heroId ? { heroId } : {}) });
      })();
    };
    if (!c.check)
      return h(
        'div',
        { class: `sv-choice${why ? ' off' : ''}` },
        head,
        ware ? h('span', { class: 'fx' }, ware.reward.description) : effectList(c.success),
        ...(ware ? [] : giftLines(run, c)),
        w.note,
        h(
          'div',
          { class: 'who' },
          button(ware ? 'Acheter' : 'Choisir', () => act(), { disabled: why ?? false }),
          why ? h('span', { class: 'why' }, why) : null,
        ),
      );
    const check = c.check;
    const dc = eventDc(run.level ?? 3, c);
    const heroes = eventHeroes(s, this.session.world, check);
    const best = heroes[0]?.bonus ?? 0;
    // Les chances sont celles du plus doué ; survoler un autre héros montre les siennes.
    const ends = eventEnds(c, best, dc).map((x) => {
      const chance = h('span', { class: `odds ${degreeClass(x.degree)}` }, `${x.chance} %`);
      return {
        degree: x.degree,
        chance,
        row: h(
          'div',
          { class: 'end' },
          chance,
          h('span', { class: 'deg' }, EVENT_DEGREE_NAMES[x.degree]),
          effectList(x.outcome),
        ),
      };
    });
    const show = (bonus: number): void => {
      for (const x of eventEnds(c, bonus, dc)) {
        const e = ends.find((y) => y.degree === x.degree);
        if (e) e.chance.textContent = `${x.chance} %`;
      }
    };
    return h(
      'div',
      { class: `sv-choice${why ? ' off' : ''}` },
      head,
      ...ends.map((e) => e.row),
      ...giftLines(run, c),
      w.note,
      h(
        'div',
        { class: 'who', onmouseleave: () => show(best) },
        h(
          'span',
          { class: 'ask' },
          `${CHECK_NAMES[check]}, DD ${dc}${c.hard ? (c.hard < 0 ? ' (facile)' : c.hard > 2 ? ' (très difficile)' : ' (difficile)') : ''}`,
        ),
        ...heroes.map(({ hero, bonus }) => {
          const src = portraitImg(artId(hero, heroLook(s)));
          return h(
            'button',
            {
              type: 'button',
              class: `sv-try${bonus === best ? ' best' : ''}`,
              disabled: !!why,
              title:
                why ??
                `${hero.name} tente sa chance : ${CHECK_NAMES[check]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)}. Une séquelle serait pour lui.`,
              onmouseenter: () => show(bonus),
              onfocus: () => show(bonus),
              onclick: () => act(hero.id),
            },
            src,
            h('span', {}, hero.name),
            h('b', {}, `${eventChance(c, bonus, dc)} %`),
          );
        }),
        why ? h('span', { class: 'why' }, why) : null,
      ),
    );
  }

  private launch(): void {
    this.setTool(null);
    if (omenDue(this.session.state)) {
      this.omenOpen = true;
      this.refresh();
      return;
    }
    const r = this.session.dispatch([{ type: 'nextWave' }]);
    if (r.rejected[0]) this.game.events.emit('toast', r.rejected[0], 'error');
  }

  /** Nouvelle run (sur le compte seulement) et retour à l'accueil. */
  private leaveButtons(run: NonNullable<GameState['survival']>): HTMLElement[] {
    const again = button(
      run.daily ? 'Nouvel essai du défi' : 'Nouvelle run',
      () => this.links.newRun?.(),
      { primary: run.phase !== 'won' },
    );
    const same = button('Même départ', () => this.links.newRun?.(true), {
      title: 'Même héros, même carte, mêmes réglages : la vague 1 tout de suite',
    });
    return [
      ...(this.links.newRun ? [again] : []),
      ...(this.links.newRun && !run.daily && lastStart() ? [same] : []),
      button('Accueil', () => this.links.home()),
    ];
  }

  /** Fenêtre de fin de run, une seule fois par issue. */
  private showEnd(s: GameState): void {
    const run = s.survival;
    if (!run || (run.phase !== 'lost' && run.phase !== 'won')) {
      this.end.classList.add('hidden');
      this.shownEnd = '';
      return;
    }
    const key = `${run.phase}-${run.wave}-${run.heroAnswer ?? ''}`;
    if (this.shownEnd === key) return;
    this.shownEnd = key;
    const won = run.phase === 'won';
    const tier = challengerTier(s);
    const best = openTier() - 1;
    if (won && tier > 0) winTier(tier);
    // Un palier vaincu pour la première fois ouvre le suivant.
    const newTier = won && tier > best && tier < CHALLENGER_TIERS.length ? tier + 1 : 0;
    // Étape 4 : place au tableau des scores (runs sur le compte seulement).
    const rankLine = h(
      'p',
      { class: 'sv-rank' },
      this.links.rank
        ? 'Tableau des scores : enregistrement…'
        : 'Run d’essai sans compte : elle n’entre pas au tableau des scores.',
    );
    const rank = this.links.rank;
    if (rank) {
      // Laisser la sauvegarde automatique partir avant de demander la place.
      window.setTimeout(() => {
        void rank().then((r) => {
          rankLine.textContent = r
            ? `Tableau des scores : ${r.rank === 1 ? '1re' : `${r.rank}e`} place sur ${r.total} run${r.total > 1 ? 's' : ''} terminée${r.total > 1 ? 's' : ''}.`
            : 'Tableau des scores : pas encore enregistrée (réessayez depuis l’accueil).';
        });
      }, 1200);
    }
    this.end.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h(
          'span',
          { class: 'gp-title' },
          won
            ? run.triumph
              ? `Triomphe ! ${survivalMapOf(s).held}`
              : survivalMapOf(s).held
            : run.victory
              ? `${run.triumph ? 'Mode sans fin' : 'Deuxième moitié'} : tombé à la vague ${run.wave}`
              : survivalMapOf(s).fallen,
        ),
      ),
      h(
        'div',
        { class: 'gp-body' },
        tale(
          ...endImage(survivalMapOf(s).id, won),
          h(
            'p',
            {},
            won
              ? `Les ${run.triumph ? SECOND_HALF : WAVE_COUNT} vagues sont repoussées et ${bossById(run.boss?.id)?.name ?? 'le chef de guerre'} est vaincu.`
              : `${run.lostReason ?? 'Défaite.'} ${run.victory ? `${run.triumph ? 'Votre triomphe reste acquis' : 'Votre victoire reste acquise'}. Vague atteinte : ${run.wave}.` : `Vague atteinte : ${run.wave}/${WAVE_COUNT}.`}`,
          ),
          h(
            'p',
            {},
            `Ennemis vaincus : ${run.kills} · Score : ${run.xp}${run.curses?.length ? ` (malédictions ${factorText(run)})` : ''}.`,
          ),
          newTier ? h('p', { class: 'rw-tier' }, `Palier ${newTier} débloqué !`) : null,
          rankLine,
        ),
        won
          ? heroQuestion(
              s,
              (v) => !!run.hero?.kit && variantOpen(run.hero.kit, v),
              (v) => {
                if (this.act({ type: 'answerHero', variant: v }) || !run.hero?.kit) return;
                sound.play('bienfait', { duck: true });
                noteAnswer(run.hero.kit, v);
              },
            )
          : null,
        ...runStory(run),
        h(
          'p',
          { class: 'gp-hint' },
          won
            ? run.triumph
              ? 'Vous pouvez vous arrêter là, ou continuer en mode sans fin : le triomphe reste acquis, et chaque vague tenue améliore votre score.'
              : `Vous pouvez vous arrêter là. Ou jouer la deuxième moitié, jusqu’à la vague ${SECOND_HALF} : une malédiction à prendre après chaque vague, un score qu’elle multiplie, une pièce de maître à la boutique. La victoire reste acquise.`
            : 'Pas de retour en arrière en mode survie : cette run est terminée.',
        ),
        h(
          'div',
          { class: 'sv-run-buttons' },
          won && run.works
            ? button(
                run.triumph ? 'Continuer (mode sans fin)' : 'Jouer la deuxième moitié',
                () => {
                  this.end.classList.add('hidden');
                  this.act({ type: 'continueRun' });
                },
                { primary: true },
              )
            : null,
          ...this.leaveButtons(run),
          button('Voir la carte', () => this.end.classList.add('hidden')),
        ),
      ),
    );
    // Laisser le temps de voir le coup final.
    window.setTimeout(() => {
      if (this.shownEnd === key) this.end.classList.remove('hidden');
    }, 1500);
  }
}
