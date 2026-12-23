/**
 * Lot 7 : mode survie.
 *  - Étape 2 : bandeau (vague, cœur du fortin, ennemis vaincus), bouton « Lancer la vague », et
 *    fenêtre de fin de run (défaite ou victoire). La run s'enregistre toute seule (SoloSaver).
 *  - Étape 3 : écran de création du magicien (phase « setup ») ; entre deux vagues, le panneau
 *    « Intendance » : récompense à choisir (une sur trois), montée de niveau, intendant (achats),
 *    chausse-trappes à poser d'un clic sur la carte.
 */
import type Phaser from 'phaser';
import type { GameState, Intent, ShopEntry, SurvivalState, WorkKind } from '@jeu-iso/shared';
import {
  LEVEL_UPS,
  MAX_WORKS,
  WORKS,
  survivalMapOf,
  arrivalSides,
  sideName,
  MAX_COMPANIONS,
  MAX_TRAPS,
  aliveCompanions,
  SHOP,
  WAVE_COUNT,
  formatMoney,
  shopProblem,
  templateOf,
  BOONS,
  bossById,
  livingBoss,
  CHECK_NAMES,
  DANGER_NAMES,
  ENGINES,
  maxRelics,
  waveLabel,
  dailyChallenge,
  eventBonus,
  eventById,
  eventChoiceProblem,
  eventDc,
  relicById,
  chosenThreat,
  cursedDef,
  pactById,
  priceOf,
  runWaveDef,
  themeById,
} from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { button, h, portraitImg } from './gamePanels.ts';
import { ESCAPE, onEscape } from './escape.ts';
import { HeroSetupForm, LevelUpForm } from './heroBuilder.ts';

/** Outil de pose sur la carte, entre les vagues (événement « trap-mode »). */
export type MapTool = 'trap' | 'remove' | WorkKind;

const BOSS_PORTRAITS: Readonly<Record<string, string>> = {
  grotgar: 'goblin-commando',
  matriarche: 'ogre-spider',
  fossoyeur: 'plague-zombie',
  warchief: 'orc-warchief',
  karnoth: 'gargoyle',
  vashara: 'skeletal-mage',
};

export interface SurvivalLinks {
  /** Nouvelle run (sur le compte) ; absent hors ligne. */
  newRun?: () => void;
  /** Retour à l'accueil. */
  home: () => void;
  /** Étape 4 : place de la run terminée au tableau des scores (absent hors ligne). */
  rank?: () => Promise<{ rank: number; total: number } | null>;
}

const CATEGORY: Readonly<Record<ShopEntry['category'], string>> = {
  weapon: 'Armes',
  consumable: 'Consommables',
  permanent: 'Objets permanents',
  reinforcement: 'Renforts',
  trap: 'Pièges',
};

const REWARD_KIND: Readonly<Record<string, string>> = {
  consumable: 'Consommable',
  reinforcement: 'Renfort',
  permanent: 'Objet permanent',
  relic: 'Relique',
};

export class SurvivalPanel {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly bar: HTMLElement;
  private readonly info: HTMLElement;
  private readonly next: HTMLElement;
  private readonly end: HTMLElement;
  private readonly camp: HTMLElement;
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
  private campOpen = true;
  private shopOpen = false;
  private campKey = '';

  constructor(session: Session, game: Phaser.Game, links: SurvivalLinks) {
    this.session = session;
    this.game = game;
    this.links = links;
    this.info = h('div', { class: 'sv-run-info' });
    this.next = h('div', { class: 'sv-run-next' });
    this.bar = h('div', { class: 'sv-run' }, this.info, this.next);
    this.end = h('div', { class: 'gp-panel sv-run-end hidden' });
    this.camp = h('div', { class: 'gp-panel sv-camp hidden' });
    this.modal = h('div', { class: 'hb-backdrop hidden' });
    this.event = h('div', { class: 'gp-panel sv-event hidden' });
    document.body.append(this.bar, this.camp, this.end, this.event, this.modal);
    session.subscribe(() => this.refresh());
    // Pendant les animations, on ne lance pas la vague suivante.
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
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
    this.campKey = '';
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
    const heartMax = heart ? templateOf(this.session.world, heart).hpMax : 0;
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
    const heartHp = `${heart && !heart.dead ? heart.hp : 0}/${heartMax} PV`;
    // Étape C : les PV du boss.
    const alive = livingBoss(s);
    const boss = alive
      ? ` · Boss ${alive.boss.hp}/${templateOf(this.session.world, alive.boss).hpMax} PV`
      : '';
    // Refonte du HUD : en combat, une ligne courte.
    this.info.replaceChildren(
      h('b', {}, wave),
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
            : `Prochaine : ${def.name}${run.nextBoss ? ' (boss)' : n === WAVE_COUNT ? ' (le chef)' : chosen ? ` (${DANGER_NAMES[chosen.danger].toLowerCase()})` : ''}, par ${(arrivalSides(s) ?? []).map((x) => sideName(s, this.session.world, x)).join(' et ') || `${def.sides} côté${def.sides > 1 ? 's' : ''}`}. Préparez vos sorts (C : fiche) et placez-vous.`,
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
    if (!prep || (this.tool === 'trap' && (run.stock?.caltrops ?? 0) === 0)) this.setTool(null);
    this.refreshCamp(s, prep);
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

  // ------------------------------------------------------------------------------------------
  // Intendance (entre deux vagues)
  // ------------------------------------------------------------------------------------------

  private refreshCamp(s: GameState, prep: boolean): void {
    const run = s.survival;
    if (!run || !prep) {
      this.camp.classList.add('hidden');
      this.campKey = '';
      return;
    }
    const key = `${s.rev}|${this.campOpen}|${this.shopOpen}|${this.tool ?? ''}|${this.levelLater}`;
    if (key === this.campKey) return;
    this.campKey = key;
    this.camp.classList.remove('hidden');
    const head = h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, 'Intendance'),
      h('span', { class: 'gp-money' }, formatMoney(s.money)),
      button(this.campOpen ? '▾' : '▸', () => {
        this.campOpen = !this.campOpen;
        this.refresh();
      }),
    );
    if (!this.campOpen) {
      this.camp.replaceChildren(head);
      return;
    }
    const body = h('div', { class: 'gp-body sv-camp-body' });
    // Niveau
    const nextLevel = Object.entries(LEVEL_UPS).find(([w]) => Number(w) > run.wave);
    if (run.hero) {
      body.append(
        h(
          'p',
          { class: 'gp-hint' },
          `${run.hero.name}, niveau ${run.level ?? 3}${nextLevel ? ` — niveau ${nextLevel[1]} après la vague ${nextLevel[0]}` : ''}.`,
        ),
      );
    }
    // Lot 11 : renforts (personnages joués) : deux au plus, en plus des gardes.
    const companions = s.creatures.filter((c) => !!c.companion);
    if (companions.length > 0)
      body.append(
        h(
          'p',
          { class: 'gp-hint' },
          `Renforts (${aliveCompanions(s).length}/${MAX_COMPANIONS}) : ${companions
            .map((c) => {
              const t = this.session.world.templates[c.templateId];
              return c.dead
                ? `${c.name} (mort)`
                : `${c.name} (${t?.summary ?? ''}, ${c.hp}/${t?.hpMax ?? c.hp} PV)`;
            })
            .join(' · ')}.`,
        ),
      );
    if (run.pendingLevel && run.hero)
      body.append(
        h(
          'div',
          { class: 'sv-camp-level' },
          button(
            `Monter au niveau ${run.pendingLevel}`,
            () => {
              this.levelLater = 0;
              this.campKey = '';
              this.refresh();
            },
            { primary: true },
          ),
        ),
      );
    // Récompense
    if (run.offer?.length) {
      body.append(
        h('h3', {}, `Récompense de la vague ${run.wave} : choisissez-en une`),
        h(
          'div',
          { class: 'sv-rewards' },
          ...run.offer.map((r, i) =>
            h(
              'button',
              {
                type: 'button',
                class: `sv-reward ${r.kind}`,
                title: r.description,
                onclick: () => this.act({ type: 'chooseReward', index: i }),
              },
              h('span', { class: 'kind' }, REWARD_KIND[r.kind] ?? r.kind),
              h('b', {}, r.label),
              h('span', { class: 'desc' }, r.description),
            ),
          ),
        ),
      );
    }
    body.append(...this.relicSection(s, run), ...this.pactSection(run), ...this.threatSection(run));
    if (run.works) body.append(...this.worksSection(run.works));
    // Pièges
    const stock = run.stock?.caltrops ?? 0;
    const placed = (s.traps ?? []).length;
    body.append(
      h('h3', {}, 'Pièges'),
      h(
        'div',
        { class: 'sv-traps' },
        h('span', {}, `Chausse-trappes à poser : ${stock} · posées : ${placed}/${MAX_TRAPS}`),
        stock > 0
          ? this.tool === 'trap'
            ? button('Terminer', () => this.setTool(null), { primary: true })
            : button('Poser sur la carte', () => this.setTool('trap'), {
                disabled: placed >= MAX_TRAPS ? `${MAX_TRAPS} pièges au plus.` : false,
              })
          : null,
      ),
    );
    if (this.tool === 'trap')
      body.append(
        h(
          'p',
          { class: 'gp-hint' },
          'Cliquez sur des cases libres du sol (Échap : terminer). Elles touchent aussi vos alliés !',
        ),
      );
    // Intendant
    body.append(
      h(
        'h3',
        { class: 'sv-shop-title' },
        button(this.shopOpen ? 'Intendant ▾' : 'Intendant ▸', () => {
          this.shopOpen = !this.shopOpen;
          this.refresh();
        }),
      ),
    );
    if (this.shopOpen) {
      const groups: ShopEntry['category'][] = [
        'reinforcement',
        'trap',
        'weapon',
        'consumable',
        'permanent',
      ];
      for (const g of groups) {
        const entries = SHOP.filter((e) => e.category === g && run.wave >= e.minWave);
        if (entries.length === 0) continue;
        body.append(
          h('div', { class: 'sv-shop-cat' }, CATEGORY[g]),
          h(
            'table',
            { class: 'gp-items sv-shop' },
            ...entries.map((e) => {
              const why = shopProblem(s, e);
              return h(
                'tr',
                { title: e.description },
                h('td', {}, e.name),
                h('td', { class: 'qty' }, formatMoney(priceOf(s, e))),
                h(
                  'td',
                  { class: 'acts' },
                  button('Acheter', () => this.act({ type: 'survivalBuy', itemId: e.id }), {
                    disabled: why ?? false,
                  }),
                ),
              );
            }),
          ),
        );
      }
      body.append(
        h(
          'p',
          { class: 'gp-hint' },
          'Un renfort est joué par vous, au niveau du magicien ; à terre à la fin d’une vague, il se relève à 1 PV ; mort, il ne revient pas. Parchemins et baguettes se lancent en combat, onglet Objets.',
        ),
      );
    }
    // Garder la position de lecture : le panneau est redessiné à chaque choix.
    const scroll = this.camp.querySelector('.sv-camp-body')?.scrollTop ?? 0;
    this.camp.replaceChildren(head, body);
    body.scrollTop = scroll;
  }

  /** Événement : texte et choix, puis le dénouement jusqu'à « Continuer ». */
  private refreshEvent(s: GameState, prep: boolean): void {
    const run = s.survival;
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
          h('p', {}, note?.text ?? ''),
          ...(note?.got ?? []).map((g) => h('p', { class: 'gain' }, g)),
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
        h('p', { class: 'story' }, event.text),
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
            );
          }),
        ),
      ),
    );
  }

  /** Reliques gagnées, et ce qui attend la prochaine vague. */
  private relicSection(s: GameState, run: SurvivalState): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (run.relics?.length)
      out.push(
        h('h3', {}, `Reliques : ${run.relics.length}/${maxRelics(s)}`),
        h(
          'ul',
          { class: 'sv-pacts' },
          ...run.relics.map((id) => {
            const r = relicById(id);
            return h('li', {}, h('b', {}, r?.name ?? id), ` : ${r?.effect ?? ''}`);
          }),
        ),
      );
    if (run.boons?.length)
      out.push(
        h('ul', { class: 'sv-pacts sv-boons' }, ...run.boons.map((b) => h('li', {}, BOONS[b]))),
      );
    return out;
  }

  /** Pactes proposés (un malus jusqu'à la fin contre un gain), et ceux déjà acceptés. */
  private pactSection(run: SurvivalState): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (run.pactOffer?.length)
      out.push(
        h('h3', {}, 'Un pacte ? Le malus dure toute la run'),
        h(
          'div',
          { class: 'sv-rewards' },
          ...run.pactOffer.map((o, i) => {
            const p = pactById(o.pactId);
            return h(
              'button',
              {
                type: 'button',
                class: 'sv-reward sv-pact',
                title: o.gain.description,
                onclick: () => this.act({ type: 'choosePact', index: i }),
              },
              h('b', {}, p?.name ?? o.pactId),
              h('span', { class: 'desc' }, p?.curse ?? ''),
              h('span', { class: 'gain' }, `Vous gagnez : ${o.gain.label}`),
            );
          }),
          button('Refuser les trois', () => this.act({ type: 'choosePact', index: null })),
        ),
      );
    if (run.pacts?.length)
      out.push(
        h('h3', {}, `Pactes en cours : ${run.pacts.length}`),
        h(
          'ul',
          { class: 'sv-pacts' },
          ...run.pacts.map((id) => {
            const p = pactById(id);
            return h('li', {}, h('b', {}, p?.name ?? id), ` : ${p?.curse ?? ''}`);
          }),
        ),
      );
    return out;
  }

  /** Prochaine menace : trois vagues au choix, du danger faible au danger élevé. */
  private threatSection(run: SurvivalState): HTMLElement[] {
    const boss = bossById(run.nextBoss);
    if (boss)
      return [
        h('h3', {}, `Vague ${run.wave + 1} : un boss arrive`),
        h(
          'div',
          { class: 'sv-reward sv-threat sv-boss d3' },
          portraitImg(BOSS_PORTRAITS[boss.id] ?? ''),
          h('b', {}, boss.name),
          h('span', { class: 'desc' }, boss.summary),
          boss.engines?.length
            ? h(
                'span',
                { class: 'desc sv-siege' },
                `Siège : ${boss.engines.map((e) => ENGINES[e].name).join(', ')}`,
              )
            : null,
          boss.zone
            ? h(
                'span',
                { class: 'desc' },
                `${boss.zone.name} : une zone rouge apparaît au sol ; vous avez un round pour en sortir.`,
              )
            : null,
          run.wave + 1 !== WAVE_COUNT ? h('span', { class: 'gain' }, 'Trésor : une relique') : null,
        ),
      ];
    if (!run.threats?.length) return [];
    return [
      h('h3', {}, `Vague ${run.wave + 1} : choisissez la menace`),
      h(
        'div',
        { class: 'sv-rewards' },
        ...run.threats.map((t, i) => {
          const theme = themeById(t.themeId);
          return h(
            'button',
            {
              type: 'button',
              class: `sv-reward sv-threat d${t.danger}${run.nextThreat === i ? ' on' : ''}`,
              title: t.bonus?.description ?? '',
              onclick: () => this.act({ type: 'chooseThreat', index: i }),
            },
            h('span', { class: 'kind' }, DANGER_NAMES[t.danger]),
            h('b', {}, theme?.name ?? t.themeId),
            h('span', { class: 'desc' }, theme?.foes ?? ''),
            t.engines?.length
              ? h(
                  'span',
                  { class: 'desc sv-siege' },
                  `Siège : ${t.engines.map((e) => ENGINES[e].name).join(', ')}`,
                )
              : null,
            h(
              'span',
              { class: 'gain' },
              t.bonus ? `Prime : ${t.bonus.label}` : 'Pas de prime, moitié moins d’or',
            ),
          );
        }),
      ),
    ];
  }

  /** Construction : ouvrages à poser sur la carte avec des pièces limitées. */
  private worksSection(works: { points: number; placed: string[] }): HTMLElement[] {
    const cards = Object.values(WORKS).map((w) =>
      h(
        'button',
        {
          type: 'button',
          class: `sv-work${this.tool === w.kind ? ' on' : ''}`,
          title: w.text,
          disabled: works.points < w.cost,
          onclick: () => this.setTool(this.tool === w.kind ? null : w.kind),
        },
        h('b', {}, w.name),
        h('span', {}, `${w.cost} pièce${w.cost > 1 ? 's' : ''}`),
      ),
    );
    const out = [
      h('h3', {}, `Construction : ${works.points} pièce${works.points > 1 ? 's' : ''}`),
      h('div', { class: 'sv-works' }, ...cards),
      h(
        'div',
        { class: 'sv-traps' },
        h('span', {}, `Ouvrages construits : ${works.placed.length}/${MAX_WORKS}`),
        this.tool === 'remove'
          ? button('Terminer', () => this.setTool(null), { primary: true })
          : button('Reprendre', () => this.setTool('remove'), {
              title: 'Démonter ce que vous avez construit : les pièces reviennent',
            }),
      ),
    ];
    if (this.tool && this.tool !== 'trap')
      out.push(
        h(
          'p',
          { class: 'gp-hint' },
          this.tool === 'remove'
            ? 'Cliquez sur un ouvrage que vous avez construit (Échap : terminer).'
            : 'Cliquez sur des cases libres du sol (Échap : terminer).',
        ),
      );
    return out;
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
          won || run.victory ? survivalMapOf(s).held : survivalMapOf(s).fallen,
        ),
      ),
      h(
        'div',
        { class: 'gp-body' },
        h(
          'p',
          {},
          won
            ? `Les ${WAVE_COUNT} vagues sont repoussées et ${bossById(run.boss?.id)?.name ?? 'le chef de guerre'} est vaincu.`
            : `${run.lostReason ?? 'Défaite.'} ${run.victory ? `Votre victoire reste acquise. Mode sans fin : vague ${run.wave}.` : `Vague atteinte : ${run.wave}/${WAVE_COUNT}.`}`,
        ),
        h('p', {}, `Ennemis vaincus : ${run.kills} · XP gagnés : ${run.xp}.`),
        rankLine,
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
