/**
 * Lot 7 : mode survie.
 *  - Étape 2 : bandeau (vague, cœur du fortin, ennemis vaincus), bouton « Lancer la vague », et
 *    fenêtre de fin de run (défaite ou victoire). La run s'enregistre toute seule (SoloSaver).
 *  - Étape 3 : écran de création du magicien (phase « setup ») ; entre deux vagues, montée de niveau,
 *    boss vaincu, événements, et l'Intendance (campPanel.ts).
 */
import type Phaser from 'phaser';
import type {
  EventChoice,
  GameState,
  Intent,
  Reward,
  SurvivalState,
  WorkKind,
} from '@jeu-iso/shared';
import {
  survivalMapOf,
  arrivalSides,
  damagedWorks,
  CHALLENGER_TIERS,
  challengerTier,
  isChallenger,
  maxHpOf,
  sideName,
  WAVE_COUNT,
  EVENTS,
  formatMoney,
  templateOf,
  bossById,
  livingBoss,
  CHECK_NAMES,
  DANGER_NAMES,
  waveLabel,
  dailyChallenge,
  eventBonus,
  eventById,
  eventChoiceProblem,
  eventDc,
  chosenThreat,
  cursedDef,
  runWaveDef,
} from '@jeu-iso/shared';
import { sound } from '../audio/engine.ts';
import type { Session } from '../session.ts';
import { CampPanel, rewardCard } from './campPanel.ts';
import { button, h, portraitImg } from './gamePanels.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { HeroSetupForm, LevelUpForm } from './heroBuilder.ts';
import { winTier } from './tiers.ts';

/** Récit illustré : une scène peinte (public/images/evenements) à gauche du texte. */
function tale(image: string | undefined, ...text: HTMLElement[]): HTMLElement {
  if (!image) return h('div', {}, ...text);
  const img = h('img', { src: `images/evenements/${image}.webp`, alt: '' });
  return h('div', { class: 'sv-tale' }, img, h('div', {}, ...text));
}

/** « Challenger 3 », et les règles que ce palier ajoute. */
const tierLabel = (s: GameState): string =>
  challengerTier(s) > 1 ? `Challenger ${challengerTier(s)}` : 'Challenger';
const tierText = (s: GameState): string =>
  CHALLENGER_TIERS.slice(1, challengerTier(s))
    .map((t) => `${t.name} : ${t.rule}`)
    .join('\n');

/** « est, nord et ouest ». */
const LIST = new Intl.ListFormat('fr', { type: 'conjunction' });

/** Outil de pose sur la carte, entre les vagues (événement « trap-mode »). */
export type MapTool = 'trap' | 'remove' | 'mend' | 'plate' | 'guard' | WorkKind;

export interface SurvivalLinks {
  /** Nouvelle run (sur le compte) ; absent hors ligne. */
  newRun?: () => void;
  /** Retour à l'accueil. */
  home: () => void;
  /** Étape 4 : place de la run terminée au tableau des scores (absent hors ligne). */
  rank?: () => Promise<{ rank: number; total: number } | null>;
}

/** Ce que ce choix peut donner, tiré d'avance : on voit l'effet avant de décider. */
function giftLines(run: SurvivalState, c: EventChoice): HTMLElement[] {
  const ends = [c.success, c.failure];
  return [
    ends.some((o) => o?.relic) ? run.eventGifts?.relic : undefined,
    ends.some((o) => o?.permanent) ? run.eventGifts?.permanent : undefined,
  ]
    .filter((r) => r !== undefined)
    .map((r) => h('span', { class: 'gain' }, `${r.label} : ${r.description}`));
}

export class SurvivalPanel {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly bar: HTMLElement;
  private readonly info: HTMLElement;
  private readonly next: HTMLElement;
  private readonly end: HTMLElement;
  private readonly camp: CampPanel;
  private readonly modal: HTMLElement;
  /** Événement entre deux vagues, puis son dénouement. */
  private readonly event: HTMLElement;
  private eventKey = '';
  private noteClosed = '';
  private readonly links: SurvivalLinks;
  private busy = false;
  private shownEnd = '';
  private setupForm: HeroSetupForm | null = null;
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
      act: (intent) => void this.act(intent),
      tool: () => this.tool,
      setTool: (tool) => this.setTool(tool),
      levelUp: () => {
        this.levelLater = 0;
        this.refresh();
      },
    });
    this.modal = h('div', { class: 'hb-backdrop hidden' });
    this.event = h('div', { class: 'gp-panel sv-event hidden' });
    document.body.append(this.bar, this.camp.el, this.end, this.event, this.modal);
    session.subscribe(() => this.refresh());
    // Pendant les animations, on ne lance pas la vague suivante.
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
    // Un clic sur un garde, entre deux vagues, propose de le poster ailleurs.
    game.events.on('map-tool', (tool: MapTool | null) => this.setTool(tool));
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
            ? `Les ${WAVE_COUNT} vagues sont repoussées !`
            : run.wave === 0
              ? `Survie — ${WAVE_COUNT} vagues à repousser`
              : `${waveLabel(run.wave)} repoussée`;
    const mode = isChallenger(s)
      ? h('span', { class: 'sv-mode', title: tierText(s) }, tierLabel(s))
      : '';
    const heartHp = `${heart && !heart.dead ? heart.hp : 0}/${heartMax} PV`;
    // Étape C : les PV du boss.
    const alive = livingBoss(s);
    const boss = alive
      ? ` · Boss ${alive.boss.hp}${alive.boss.tempHp ? ` +${alive.boss.tempHp}` : ''}/${templateOf(this.session.world, alive.boss).hpMax} PV`
      : '';
    // Refonte du HUD : en combat, une ligne courte.
    this.info.replaceChildren(
      h('b', {}, wave),
      mode,
      s.combat
        ? `${boss} · Cœur ${heartHp}`
        : ` · ${survivalMapOf(s).heartName} : ${heartHp} · Ennemis vaincus : ${run.kills} · XP : ${run.xp}${run.level ? ` · Niveau ${run.level}` : ''} · ${formatMoney(s.money)}`,
    );
    this.next.replaceChildren();
    const prep = run.phase === 'prep' && !s.combat;
    if (prep) {
      const n = run.wave + 1;
      const chosen = chosenThreat(run);
      const undecided = !!run.threats?.length && !chosen;
      const def = cursedDef(s, n, runWaveDef(run));
      const wait = this.busy
        ? 'Attendez la fin des animations.'
        : run.pendingLevel
          ? `Montez d’abord au niveau ${run.pendingLevel} (panneau Intendance).`
          : run.relicOffer?.length
            ? 'Choisissez d’abord la relique du boss.'
            : run.offer?.length
              ? 'Choisissez d’abord une récompense (panneau Intendance).'
              : run.eventId
                ? 'Répondez d’abord à l’événement.'
                : run.pactOffer?.length
                  ? 'Acceptez ou refusez d’abord un pacte (panneau Intendance).'
                  : undecided
                    ? 'Choisissez d’abord la prochaine menace (panneau Intendance).'
                    : false;
      this.next.append(
        h(
          'span',
          { class: 'gp-sub' },
          undecided
            ? `Vague ${n} : choisissez la prochaine menace dans l’Intendance.`
            : `Prochaine : ${def.name}${run.nextBoss ? ' (boss)' : n === WAVE_COUNT ? ' (le chef)' : chosen ? ` (${DANGER_NAMES[chosen.danger].toLowerCase()})` : ''} · arrivée : ${LIST.format((arrivalSides(s) ?? []).map((x) => sideName(s, this.session.world, x))) || `${def.sides} côté${def.sides > 1 ? 's' : ''}`}.${n === 1 ? ' Placez-vous et préparez vos sorts (C : fiche).' : ''}`,
        ),
        button('Voir la carte', () => this.game.events.emit('show-map')),
        button(`Lancer la vague ${n}`, () => this.launch(), { primary: true, disabled: wait }),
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
    if (!prep || (this.tool === 'trap' && (run.stock?.caltrops ?? 0) === 0)) this.setTool(null);
    this.camp.refresh(s, prep);
    this.refreshLevelUp(s, prep);
    this.refreshEvent(s, prep);
    this.showEnd(s);
  }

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
    this.setupForm = new HeroSetupForm({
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
    const level = prep && run?.hero ? (run.pendingLevel ?? 0) : 0;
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
    const form = new LevelUpForm(base, level, slots, {
      submit: (choices) => this.session.act({ type: 'levelUp', choices }),
      cancel: () => {
        this.levelLater = level;
        this.refresh();
      },
    });
    this.levelForm = { level, form };
    this.modal.replaceChildren(form.el);
    this.modal.classList.remove('hidden');
  }

  /** Boss vaincu : son portrait, et une relique à garder parmi trois. */
  private bossDown(run: SurvivalState, offer: readonly Reward[]): void {
    const boss = bossById(run.boss?.id);
    const relics = offer.some((r) => r.id !== 'or');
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
              relics
                ? 'Dans ses affaires, trois objets chargés de magie. Vous ne pourrez en éveiller qu’un.'
                : 'Vous portez déjà toutes les reliques que vous pouvez éveiller. Il reste son or.',
            ),
          ),
        ),
        h(
          'div',
          { class: 'sv-relics' },
          ...offer.map((r, i) => rewardCard(r, () => this.act({ type: 'chooseRelic', index: i }))),
        ),
      ),
    );
  }

  /** Boss vaincu ; sinon l'événement : texte et choix, puis le dénouement jusqu'à « Continuer ». */
  private refreshEvent(s: GameState, prep: boolean): void {
    const run = s.survival;
    const relics = prep && !this.busy ? run?.relicOffer : null;
    this.event.classList.toggle('boss', !!relics?.length);
    if (run && relics?.length) {
      const key = `boss|${run.wave}`;
      if (key === this.eventKey) return;
      this.eventKey = key;
      this.event.classList.remove('hidden');
      this.bossDown(run, relics);
      return;
    }
    const event = prep && run?.eventId ? eventById(run.eventId) : undefined;
    const note = prep ? run?.eventNote : null;
    const noteKey = note ? `${run?.wave}|${note.title}` : '';
    const wanted =
      !this.busy && !this.levelForm && (event || (note && noteKey !== this.noteClosed));
    if (!run || !wanted) {
      this.event.classList.add('hidden');
      this.eventKey = '';
      return;
    }
    const key = `${s.rev}|${event?.id ?? noteKey}`;
    if (key === this.eventKey) return;
    if (!this.eventKey && event) sound.play('evenement', { duck: true });
    this.eventKey = key;
    this.event.classList.remove('hidden');
    const title = (t: string): HTMLElement =>
      h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, t));
    if (!event) {
      this.event.replaceChildren(
        title(note?.title ?? ''),
        h(
          'div',
          { class: 'gp-body' },
          tale(
            EVENTS.find((e) => e.title === note?.title)?.id,
            h('p', {}, note?.text ?? ''),
            ...(note?.got ?? []).map((g) => h('p', { class: 'gain' }, g)),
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
    const dc = eventDc(run.level ?? 3);
    this.event.replaceChildren(
      title(event.title),
      h(
        'div',
        { class: 'gp-body' },
        tale(event.id, h('p', { class: 'story' }, event.text)),
        h(
          'div',
          { class: 'sv-rewards' },
          ...event.choices.map((c, i) => {
            const why = eventChoiceProblem(s, c);
            // Chances de réussir : un 20 naturel monte d'un degré, un 1 en perd un.
            const bonus = c.check ? eventBonus(s, this.session.world, c.check) : 0;
            const chance = Math.min(95, Math.max(5, (21 - (dc - bonus)) * 5));
            return h(
              'button',
              {
                type: 'button',
                class: 'sv-reward',
                disabled: !!why,
                title: why ?? '',
                onclick: () => this.act({ type: 'chooseEvent', index: i }),
              },
              h('b', {}, c.label),
              c.check
                ? h(
                    'span',
                    { class: 'gain' },
                    `${CHECK_NAMES[c.check]} DD ${dc} : ${chance} % de réussite`,
                  )
                : null,
              h('span', { class: 'desc' }, why ? `${c.hint} — ${why}` : c.hint),
              ...giftLines(run, c),
            );
          }),
        ),
      ),
    );
  }

  private launch(): void {
    this.setTool(null);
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
    return [...(this.links.newRun ? [again] : []), button('Accueil', () => this.links.home())];
  }

  /** Fenêtre de fin de run, une seule fois par issue. */
  private showEnd(s: GameState): void {
    const run = s.survival;
    if (!run || (run.phase !== 'lost' && run.phase !== 'won')) {
      this.end.classList.add('hidden');
      this.shownEnd = '';
      return;
    }
    const key = `${run.phase}-${run.wave}`;
    if (this.shownEnd === key) return;
    this.shownEnd = key;
    const won = run.phase === 'won';
    const tier = challengerTier(s);
    if (won && tier > 0) winTier(tier);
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
            ? `${isChallenger(s) ? 'Classement Challenger' : 'Tableau des scores'} : ${r.rank === 1 ? '1re' : `${r.rank}e`} place sur ${r.total} run${r.total > 1 ? 's' : ''} terminée${r.total > 1 ? 's' : ''}.`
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
          won || run.victory ? survivalMapOf(s).held : survivalMapOf(s).fallen,
        ),
      ),
      h(
        'div',
        { class: 'gp-body' },
        tale(
          won ? 'victoire' : 'siege',
          h(
            'p',
            {},
            won
              ? `Les ${WAVE_COUNT} vagues sont repoussées et ${bossById(run.boss?.id)?.name ?? 'le chef de guerre'} est vaincu.`
              : `${run.lostReason ?? 'Défaite.'} ${run.victory ? `Votre victoire reste acquise. Mode sans fin : vague ${run.wave}.` : `Vague atteinte : ${run.wave}/${WAVE_COUNT}.`}`,
          ),
          h('p', {}, `Ennemis vaincus : ${run.kills} · XP gagnés : ${run.xp}.`),
          rankLine,
        ),
        h(
          'p',
          { class: 'gp-hint' },
          won
            ? 'Vous pouvez vous arrêter là, ou continuer en mode sans fin : la victoire reste acquise, et chaque vague tenue améliore votre score.'
            : 'Pas de retour en arrière en mode survie : cette run est terminée.',
        ),
        h(
          'div',
          { class: 'sv-run-buttons' },
          won && run.works
            ? button(
                'Continuer (mode sans fin)',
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
