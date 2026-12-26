/**
 * Intendance (mode survie) : ce qui se décide entre deux vagues, une étape à la fois, dans l'ordre :
 * récompense, pacte, menace, puis préparatifs (soins, boutique, construction). On passe tout seul à
 * l'étape suivante ; on peut aussi aller voir les autres avant de choisir.
 */
import type {
  Creature,
  GuardOrder,
  CreatureTemplate,
  GameState,
  Intent,
  Reward,
  ShopEntry,
  BossDef,
  PactOffer,
  Scar,
  Threat,
  SurvivalState,
  TollSource,
} from '@jeu-iso/shared';
import {
  BOONS,
  boonLine,
  cureProblem,
  scarDef,
  wavesLabel,
  DANGER_NAMES,
  ENGINES,
  HEART_UPGRADE,
  heartUpgrades,
  LEVEL_UPS,
  maxCompanions,
  hasTier,
  TIER,
  MAX_WORKS,
  PIECE_PRICE,
  PLATE,
  SHOP,
  WAVE_COUNT,
  WORKS,
  itemById,
  runeUsers,
  servesWhom,
  usefulWork,
  companionTemplateId,
  levelOfCompanion,
  traineesOf,
  trainingOfEntry,
  trainingPrice,
  workCount,
  aliveCompanions,
  LANDS,
  LEGENDS,
  PLACES,
  bossById,
  outingDue,
  carePrice,
  companionOfEntry,
  careHpPerGold,
  chosenThreat,
  cursedDef,
  damagedWorks,
  formatMoney,
  GUARD_ORDERS,
  maxGuards,
  workCost,
  guardWarning,
  guardsIn,
  isChallenger,
  maxHpOf,
  mendCost,
  maxQty,
  maxRelics,
  offered,
  pactById,
  priceOf,
  relicById,
  runeProblem,
  shopProblem,
  themeById,
  threatDef,
  woundedDefenders,
} from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { itemIcon } from './bagPanel.ts';
import { button, h, portraitImg, priceTag, warned } from './dom.ts';
import type { MapTool } from './survivalPanel.ts';
import { statCard } from './statCard.ts';
import { THREAT_FACES, WORK_ICONS } from './campIcons.ts';

/** Icône peinte de l'interface (public/images/icones). */
function paint(name: string): HTMLElement {
  return h(
    'span',
    { class: 'it-icon paint' },
    h('img', { src: `images/icones/${name}.webp`, alt: '' }),
  );
}

const REWARD_KIND: Readonly<Record<string, string>> = {
  consumable: 'Consommables',
  reinforcement: 'Renfort',
  permanent: 'Objet permanent',
  relic: 'Relique',
};

type Step = 'reward' | 'route' | 'prep';
type Tab = 'care' | 'shop' | 'works' | 'guards';

const TABS: readonly [Tab, string][] = [
  ['care', 'Soins'],
  ['shop', 'Boutique'],
  ['works', 'Construction'],
  ['guards', 'Garnison'],
];

/** Rayons de la boutique. */
const SHELVES: readonly [string, (e: ShopEntry) => boolean][] = [
  ['Potions', (e) => e.category === 'consumable' && !e.id.startsWith('parchemin-')],
  ['Parchemins', (e) => e.id.startsWith('parchemin-')],
  ['Baguettes', (e) => e.id.startsWith('baguette-')],
  ['Runes', (e) => e.id.startsWith('rune-')],
  ['Objets', (e) => e.category === 'permanent' && !/^(baguette|rune)-/.test(e.id)],
  ['Armes', (e) => e.category === 'weapon'],
  ['Renforts', (e) => e.category === 'reinforcement'],
];

export interface CampHost {
  /** Renvoie ce qui l'empêche, ou null. */
  act: (intent: Intent) => string | null;
  tool: () => MapTool | null;
  setTool: (tool: MapTool | null) => void;
  /** Rouvrir la fenêtre de montée de niveau remise à plus tard. */
  levelUp: () => void;
  /** Ouvrir la carte de route. */
  openMap: () => void;
}

/** Image d'un article ou d'une récompense : objet, garde, renfort, relique ou or. */
function goodsIcon(id: string): HTMLElement | null {
  const face = id === 'garde' ? 'garde-fortin' : (companionOfEntry(id) ?? trainingOfEntry(id));
  if (face) return h('span', { class: 'it-icon face' }, portraitImg(face));
  if (relicById(id)) return paint(`relique-${id}`);
  if (id === 'or' || id === 'pieces') return paint(id);
  if (id === 'chausse-trappes') return paint('ouvrage-chausse-trappes');
  return itemIcon(id);
}

/** Carte d'une récompense, d'une relique… : genre, nom, texte, valeur. */
export function rewardCard(
  r: Reward,
  onPick: () => void,
  /** Renfort : son profil, pour ses quatre chiffres. */
  profile?: CreatureTemplate,
  /** Avertissement (garnison pleine) : visible, et confirmé par un second clic. */
  warn?: string | null,
): HTMLElement {
  const w = warned(warn);
  return h(
    'button',
    { type: 'button', class: `sv-reward ${r.kind}`, onclick: w.ask(onPick) },
    goodsIcon(r.id),
    h(
      'span',
      { class: 'kind' },
      REWARD_KIND[r.kind] ?? r.kind,
      r.worth ? h('i', {}, `≈ ${formatMoney(Math.round(r.worth / 100) * 100)}`) : null,
    ),
    h('b', {}, r.label),
    profile && companionOfEntry(r.id) ? statCard(companionOfEntry(r.id) ?? '', profile) : null,
    h('span', { class: 'desc' }, r.description),
    w.note,
  );
}

/** Un pacte proposé à l'autel : son malus jusqu'à la fin de la run, contre un gain immédiat. */
export function pactCard(o: PactOffer, onPick: () => void, warn?: string | null): HTMLElement {
  const w = warned(warn);
  const p = pactById(o.pactId);
  return h(
    'button',
    { type: 'button', class: 'sv-reward sv-pact', onclick: w.ask(onPick) },
    paint(`pacte-${o.pactId}`),
    h('b', {}, p?.name ?? o.pactId),
    h('span', { class: 'desc' }, p?.curse ?? ''),
    h('span', { class: 'gain' }, `Vous gagnez : ${o.gain.label}`),
    gainText(o.gain),
    w.note,
  );
}

/** Effet d'un gain, écrit en clair (rien pour l'or, dont le nom suffit). */
function gainText(r: Reward): HTMLElement | null {
  return r.id === 'or' ? null : h('span', { class: 'desc' }, r.description);
}

/** Genres d'ouvrages à réparer, comme on les nomme dans la liste (singulier, pluriel). */
const WORK_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  heart: ['Le cœur', 'Le cœur'],
  gate: ['Porte extérieure', 'Portes extérieures'],
  door: ['Porte', 'Portes'],
  palisade: ['Palissade', 'Palissades'],
  barricade: ['Barricade', 'Barricades'],
  ballista: ['Baliste', 'Balistes'],
  cauldron: ['Chaudron', 'Chaudrons'],
  brazier: ['Brasero', 'Braseros'],
  barrel: ['Baril', 'Barils'],
  standard: ['Étendard', 'Étendards'],
};

const TOLL_NAMES: Readonly<Record<TollSource, string>> = {
  pit: 'fosses',
  caltrops: 'chausse-trappes',
  barrel: 'barils',
  oil: 'huile bouillante',
  ballista: 'balistes',
};

/** Gardes en vie, dans l'ordre de leur numéro. */
const guardsOf = (s: GameState): Creature[] => s.creatures.filter((c) => c.npcAlly && !c.dead);

export class CampPanel {
  readonly el: HTMLElement;
  private readonly session: Session;
  private readonly host: CampHost;
  private open = true;
  private key = '';
  private wave = -1;
  /** Étape ouverte à la main (null : la première qui attend une décision). */
  private view: Step | null = null;
  private tab: Tab = 'works';
  private shelf = 'Potions';
  private readonly qty = new Map<string, number>();
  private sell = 5;
  private boonsOpen = false;

  constructor(session: Session, host: CampHost) {
    this.session = session;
    this.host = host;
    this.el = h('div', { class: 'gp-panel sv-camp hidden' });
  }

  /** Redessiner au prochain passage, même si la partie n'a pas changé. */
  invalidate(): void {
    this.key = '';
  }

  private redraw(): void {
    this.key = '';
    this.refresh(this.session.state, true);
  }

  refresh(s: GameState, prep: boolean): void {
    const run = s.survival;
    if (!run || !prep) {
      this.el.classList.add('hidden');
      this.key = '';
      return;
    }
    if (run.wave !== this.wave) {
      this.wave = run.wave;
      this.view = null;
      const hurt = woundedDefenders(s, this.session.world).length > 0;
      const broken = damagedWorks(s, this.session.world).length > 0;
      this.tab = hurt ? 'care' : run.wave === 0 || broken ? 'works' : 'shop';
    }
    const key = `${s.rev}|${this.open}|${this.host.tool() ?? ''}|${this.view ?? ''}|${this.tab}`;
    if (key === this.key) return;
    this.key = key;
    this.el.classList.remove('hidden');
    const head = h(
      'div',
      { class: 'gp-head sv-keeper' },
      portraitImg('intendant'),
      h('span', { class: 'gp-title' }, 'Intendance'),
      h('span', { class: 'gp-money' }, formatMoney(s.money)),
      button(
        this.open ? '▾' : '▸',
        () => {
          this.open = !this.open;
          this.redraw();
        },
        { title: this.open ? 'Replier' : 'Déplier' },
      ),
    );
    if (!this.open) {
      this.el.replaceChildren(head);
      return;
    }
    const steps = this.stepsOf(run);
    const step = this.view ?? steps.find((x) => x.todo)?.id ?? 'prep';
    const body = h('div', { class: 'gp-body sv-camp-body' });
    if (step !== 'prep') body.append(...this.levelRow(run));
    body.append(
      ...(step === 'reward'
        ? this.rewardStep(run)
        : step === 'route'
          ? this.routeStep(s, run)
          : this.prepStep(s, run)),
    );
    // Garder la position de lecture : le panneau est redessiné à chaque choix.
    const scroll = this.el.querySelector('.sv-camp-body')?.scrollTop ?? 0;
    const same = this.el.dataset['step'] === `${step}${this.tab}${this.shelf}`;
    this.el.dataset['step'] = `${step}${this.tab}${this.shelf}`;
    this.el.replaceChildren(head, ...(steps.length > 1 ? [this.stepBar(steps, step)] : []), body);
    body.scrollTop = same ? scroll : 0;
  }

  private levelRow(run: SurvivalState): HTMLElement[] {
    if (!run.pendingLevel || !run.hero) return [];
    return [
      h(
        'div',
        { class: 'sv-camp-level' },
        button(`Monter au niveau ${run.pendingLevel}`, () => this.host.levelUp(), {
          primary: true,
        }),
      ),
    ];
  }

  /** Étapes de cette préparation, dans l'ordre, et celles qui attendent une décision. */
  private stepsOf(run: SurvivalState): { id: Step; name: string; todo: boolean }[] {
    const prep = { id: 'prep' as const, name: 'Préparatifs', todo: false };
    if (run.wave === 0) return [prep];
    return [
      { id: 'reward', name: 'Récompense', todo: !!run.offer?.length },
      ...(run.region
        ? [{ id: 'route' as const, name: 'Route', todo: outingDue(this.session.state) }]
        : run.threats?.length
          ? [{ id: 'route' as const, name: 'Menace', todo: !chosenThreat(run) }]
          : []),
      prep,
    ];
  }

  private stepBar(steps: { id: Step; name: string; todo: boolean }[], step: Step): HTMLElement {
    return h(
      'div',
      { class: 'sv-steps' },
      ...steps.map((x, i) =>
        h(
          'button',
          {
            type: 'button',
            class: `sv-step${x.id === step ? ' on' : ''}${x.todo ? ' todo' : x.id === 'prep' ? '' : ' done'}`,
            title: x.todo ? 'À décider' : x.id === 'prep' ? 'Soins, achats, construction' : 'Fait',
            onclick: () => {
              this.view = x.id;
              this.redraw();
            },
          },
          h('i', {}, x.todo || x.id === 'prep' ? String(i + 1) : '✓'),
          x.name,
        ),
      ),
    );
  }

  /** Décision prise : on revient à la première étape qui reste. */
  private decide(intent: Intent): void {
    this.view = null;
    this.host.act(intent);
  }

  // ------------------------------------------------------------------------------------------
  // Récompense, pacte, menace
  // ------------------------------------------------------------------------------------------

  private rewardStep(run: SurvivalState): HTMLElement[] {
    if (!run.offer?.length) return [h('p', { class: 'gp-hint' }, 'Récompense choisie.')];
    return [
      h('h3', {}, `Vague ${run.wave} repoussée : gardez une récompense`),
      h(
        'div',
        { class: 'sv-rewards' },
        ...run.offer.map((r, i) =>
          rewardCard(
            r,
            () => this.decide({ type: 'chooseReward', index: i }),
            this.recruit(this.session.state, companionOfEntry(r.id) ?? ''),
            guardWarning(this.session.state, guardsIn(r)),
          ),
        ),
      ),
      h(
        'p',
        { class: 'gp-hint' },
        'Trois récompenses de valeur proche, toutes utilisables tout de suite.',
      ),
    ];
  }

  private pactList(run: SurvivalState): HTMLElement[] {
    if (!run.pacts?.length) return [];
    return [
      h(
        'ul',
        { class: 'sv-pacts' },
        ...run.pacts.map((id) => {
          const p = pactById(id);
          return h(
            'li',
            {},
            paint(`pacte-${id}`),
            h('span', {}, h('b', {}, p?.name ?? id), ` : ${p?.curse ?? ''}`),
          );
        }),
      ),
    ];
  }

  /** La sortie : à faire, ou faite (la vague qui en découle). */
  private routeStep(s: GameState, run: SurvivalState): HTMLElement[] {
    const r = run.region;
    if (!r) return this.oldThreats(run);
    const map = button(
      outingDue(s) ? 'Ouvrir la carte de route' : 'Revoir la carte',
      () => this.host.openMap(),
      {
        primary: outingDue(s),
      },
    );
    if (outingDue(s))
      return [
        h('h3', {}, 'Une sortie avant la prochaine vague'),
        h(
          'p',
          { class: 'gp-hint' },
          'Le lieu que vous visiterez décide de la prochaine vague, de ce que vous y gagnerez, et si vous croiserez un pacte.',
        ),
        map,
      ];
    const place = r.places[r.at];
    const boss = bossById(run.nextBoss);
    const threat = chosenThreat(run);
    return [
      h('h3', {}, `Vague ${run.wave + 1}${boss ? ' : un boss arrive' : ''}`),
      place && place.id !== 0
        ? h(
            'p',
            { class: 'gp-sub' },
            `Sortie : ${PLACES[place.kind].name}, ${LANDS[place.land].name}`,
          )
        : null,
      boss ? this.bossCard(s, run, boss) : threat ? this.threatCard(s, run, threat) : null,
      map,
      button('Aux préparatifs', () => {
        this.view = 'prep';
        this.redraw();
      }),
    ].filter((x) => x !== null);
  }

  private bossCard(s: GameState, run: SurvivalState, boss: BossDef): HTMLElement {
    return h(
      'div',
      { class: 'sv-reward sv-threat sv-boss d3' },
      portraitImg(boss.templateId),
      h('b', {}, boss.name),
      h('span', { class: 'desc' }, boss.summary),
      boss.engines?.length
        ? h(
            'span',
            { class: 'desc sv-siege' },
            `Siège : ${boss.engines.map((e) => ENGINES[e].name).join(', ')}`,
          )
        : null,
      isChallenger(s)
        ? h('span', { class: 'desc' }, 'Il agit aussi entre vos tours, à chaque round.')
        : null,
      boss.zone
        ? h(
            'span',
            { class: 'desc' },
            `${boss.zone.name} : une zone rouge apparaît au sol ; vous avez un round pour en sortir.`,
          )
        : null,
      run.wave + 1 !== WAVE_COUNT
        ? h('span', { class: 'gain' }, 'Trésor : une relique à choisir parmi trois')
        : null,
    );
  }

  /** La vague que la sortie a attirée. */
  private threatCard(s: GameState, run: SurvivalState, t: Threat): HTMLElement {
    const theme = themeById(t.themeId);
    // Engins compris ceux d'un pacte (« Train de siège »).
    const engines = cursedDef(s, run.wave + 1, threatDef(run.wave + 1, t)).engines ?? [];
    return h(
      'div',
      { class: `sv-reward sv-threat sv-boss d${t.danger}` },
      h('span', { class: 'it-icon face' }, portraitImg(THREAT_FACES[t.themeId] ?? '')),
      h('span', { class: 'kind' }, paint(`danger-${t.danger}`), DANGER_NAMES[t.danger]),
      h('b', {}, theme?.name ?? t.themeId),
      h('span', { class: 'desc' }, theme?.foes ?? ''),
      engines.length
        ? h(
            'span',
            { class: 'desc sv-siege' },
            `Siège : ${engines.map((e) => ENGINES[e].name).join(', ')}`,
          )
        : null,
      h(
        'span',
        { class: 'gain' },
        t.bonus ? `Prime : ${t.bonus.label}` : 'Pas de prime, moitié moins d’or',
      ),
      t.bonus ? gainText(t.bonus) : null,
      warned(guardWarning(s, guardsIn(t.bonus))).note,
    );
  }

  /** Run commencée avant la carte de route : la menace se choisit encore dans une liste. */
  private oldThreats(run: SurvivalState): HTMLElement[] {
    return (run.threats ?? []).map((t, i) =>
      button(
        `${themeById(t.themeId)?.name ?? t.themeId} · ${DANGER_NAMES[t.danger].toLowerCase()}`,
        () => this.decide({ type: 'chooseThreat', index: i }),
        { primary: run.nextThreat === i },
      ),
    );
  }

  // ------------------------------------------------------------------------------------------
  // Préparatifs
  // ------------------------------------------------------------------------------------------

  private prepStep(s: GameState, run: SurvivalState): HTMLElement[] {
    const wounded = woundedDefenders(s, this.session.world).length;
    const tabs = h(
      'div',
      { class: 'sv-tabs' },
      ...TABS.filter(([id]) => id !== 'works' || run.works).map(([id, name]) =>
        h(
          'button',
          {
            type: 'button',
            class: `gp-btn${this.tab === id ? ' on' : ''}`,
            onclick: () => {
              this.tab = id;
              // L'outil en main (poser, poster…) ne survit pas à un changement d'onglet.
              this.host.setTool(null);
              this.redraw();
            },
          },
          id === 'care' && wounded
            ? `${name} (${wounded})`
            : id === 'works'
              ? `${name} (${run.works?.points ?? 0})`
              : id === 'guards'
                ? `${name} (${guardsOf(s).length}/${maxGuards(s)})`
                : name,
        ),
      ),
    );
    // Les onglets d'abord : ils restent à la même hauteur d'une vague à l'autre.
    return [
      tabs,
      ...this.levelRow(run),
      ...this.report(run),
      ...this.summary(s, run),
      ...(this.tab === 'care'
        ? this.careTab(s)
        : this.tab === 'works' && run.works
          ? this.worksTab(s, run, run.works)
          : this.tab === 'guards'
            ? this.guardsTab(s)
            : this.shopTab(s, run)),
    ];
  }

  /** Bilan de la vague : son butin en une ligne, puis ce que pièges et engins ont fait. */
  private report(run: SurvivalState): HTMLElement[] {
    const r = run.report;
    if (!r || r.wave !== run.wave) return [];
    const toll = (Object.keys(TOLL_NAMES) as TollSource[]).flatMap((k) => {
      const x = r.toll[k];
      return x
        ? [
            `${TOLL_NAMES[k]} ${x.damage}${x.kills ? ` (${x.kills} mort${x.kills > 1 ? 's' : ''})` : ''}`,
          ]
        : [];
    });
    return [
      h(
        'div',
        { class: 'sv-loot' },
        h('b', {}, `Butin de la vague ${r.wave}`),
        h('span', { class: 'it', title: 'Or gagné' }, goodsIcon('or'), `+${formatMoney(r.gold)}`),
        ...r.loot.map((x) =>
          h(
            'span',
            { class: 'it', title: itemById(x.id).description },
            goodsIcon(x.id),
            `${itemById(x.id).name}${x.qty > 1 ? ` ×${x.qty}` : ''}`,
          ),
        ),
      ),
      ...(r.bags.length
        ? [h('p', { class: 'gp-hint' }, `Sac récupéré : ${r.bags.join(', ')}.`)]
        : []),
      ...(toll.length
        ? [h('p', { class: 'gp-hint' }, `Dégâts infligés : ${toll.join(' · ')}.`)]
        : []),
    ];
  }

  /** Le magicien, ses renforts, et les effets qui durent. */
  private summary(s: GameState, run: SurvivalState): HTMLElement[] {
    const out: HTMLElement[] = [];
    const nextLevel = Object.entries(LEVEL_UPS).find(([w]) => Number(w) > run.wave);
    const allies = aliveCompanions(s);
    if (run.hero)
      out.push(
        h(
          'p',
          { class: 'gp-hint' },
          [
            `${run.hero.name}, niveau ${run.level ?? 3}${nextLevel ? ` (niveau ${nextLevel[1]} après la vague ${nextLevel[0]}${Number(nextLevel[0]) > WAVE_COUNT && !run.endless ? ', en mode sans fin' : ''})` : ''}`,
            allies.length
              ? `Renforts ${allies.length}/${maxCompanions(s)} : ${allies.map((c) => (isChallenger(s) ? `${c.name} (niveau ${levelOfCompanion(c)})` : c.name)).join(', ')}${traineesOf(s).length ? ' ; entraînement possible, rayon Renforts' : ''}`
              : '',
          ]
            .filter(Boolean)
            .join('. ') + '.',
        ),
      );
    if (run.boons?.length)
      out.push(
        h(
          'ul',
          { class: 'sv-pacts sv-boons' },
          ...run.boons.map((b) => h('li', { class: boonLine(b).good ? '' : 'bad' }, BOONS[b])),
        ),
      );
    if (run.scars?.length)
      out.push(
        h(
          'ul',
          { class: 'sv-pacts sv-boons' },
          ...run.scars.map((x) =>
            h('li', { class: scarDef(x.id).good ? '' : 'bad' }, this.scarText(s, x)),
          ),
        ),
      );
    const relics = run.relics ?? [];
    const pacts = run.pacts ?? [];
    const legends = run.legends ?? [];
    if (relics.length + pacts.length + legends.length > 0) {
      const box = h(
        'details',
        { class: 'sv-lasting', open: this.boonsOpen },
        h(
          'summary',
          {},
          [
            relics.length ? `Reliques ${relics.length}/${maxRelics(s)}` : '',
            pacts.length ? `Pactes ${pacts.length}` : '',
            legends.length ? 'Trésor légendaire' : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ),
        h(
          'ul',
          { class: 'sv-pacts' },
          ...legends.map((id) =>
            h(
              'li',
              {},
              paint('relique-gemme'),
              h('span', {}, h('b', {}, LEGENDS[id].name), ` : ${LEGENDS[id].effect}`),
            ),
          ),
          ...relics.map((id) => {
            const r = relicById(id);
            return h(
              'li',
              {},
              paint(`relique-${id}`),
              h('span', {}, h('b', {}, r?.name ?? id), ` : ${r?.effect ?? ''}`),
            );
          }),
        ),
        ...this.pactList(run),
      ) as HTMLDetailsElement;
      box.addEventListener('toggle', () => (this.boonsOpen = box.open));
      out.push(box);
    }
    return out;
  }

  /** « Kael — Cheville foulée : −10 ft de Vitesse (encore 2 vagues) ». */
  private scarText(s: GameState, x: Scar): string {
    const d = scarDef(x.id);
    const who = s.creatures.find((c) => c.id === x.heroId)?.name;
    return `${who ? `${who} — ` : ''}${d.name} : ${d.effect} (encore ${wavesLabel(x.left)})`;
  }

  /** Séquelles des événements : on peut s'en débarrasser avant leur terme. */
  private scarRows(s: GameState): HTMLElement[] {
    const rows = (s.survival?.scars ?? []).flatMap((x, index) => {
      const { care, good } = scarDef(x.id);
      if (good) return [];
      const price = care?.gold
        ? formatMoney(care.gold * 100)
        : care?.pieces
          ? `${care.pieces} pièces`
          : '';
      return [
        h(
          'div',
          { class: 'sv-care scar' },
          h('span', {}, this.scarText(s, x)),
          button(
            care ? `${x.heroId ? 'Soigner' : 'Régler'} · ${price}` : 'Repos',
            () => this.host.act({ type: 'cureScar', index }),
            { disabled: cureProblem(s, x) ?? false },
          ),
        ),
      ];
    });
    return rows.length ? [h('h4', {}, 'Séquelles'), ...rows] : [];
  }

  /** Infirmerie : la vague a rendu la moitié des PV perdus, le reste se paie. */
  private careTab(s: GameState): HTMLElement[] {
    const world = this.session.world;
    const wounded = woundedDefenders(s, world);
    const hint = h(
      'p',
      { class: 'gp-hint' },
      isChallenger(s)
        ? 'Mode Challenger : une vague repoussée ne rend aucun PV. Il reste l’infirmerie (1 po par PV, ou pour 3 PV d’un garde), les potions et les élixirs de vie.'
        : `Une vague repoussée rend la moitié des PV perdus. L’infirmerie rend le reste : 1 po pour ${careHpPerGold(s)} PV. Potions et sorts marchent aussi.`,
    );
    if (wounded.length === 0)
      return [
        h('p', { class: 'sv-ok' }, 'Tout le monde a ses PV au maximum.'),
        ...this.scarRows(s),
        hint,
      ];
    const row = (
      name: string,
      hp: string,
      ratio: number,
      patients: typeof wounded,
    ): HTMLElement => {
      const price = carePrice(s, world, patients);
      return h(
        'div',
        { class: 'sv-care' },
        h('b', {}, name),
        h(
          'span',
          { class: `hp ${ratio > 0.5 ? 'fine' : ratio > 0.25 ? 'hurt' : ''}` },
          h('i', { style: `width:${Math.round(ratio * 100)}%` }),
          hp,
        ),
        button(
          `Soigner · ${formatMoney(price)}`,
          () =>
            this.host.act({
              type: 'careFor',
              patientId: patients.length === 1 ? (patients[0]?.id ?? null) : null,
            }),
          {
            disabled: hasTier(s, TIER.noCare)
              ? 'L’infirmerie est fermée à ce palier.'
              : s.money < price
                ? 'Pas assez d’or.'
                : false,
          },
        ),
      );
    };
    const rows = wounded.map((c) => {
      const max = maxHpOf(world, c);
      return row(c.name, `${c.hp}/${max} PV`, c.hp / max, [c]);
    });
    if (wounded.length > 1) {
      const missing = wounded.reduce((n, c) => n + maxHpOf(world, c) - c.hp, 0);
      const all = row('Tout le monde', `${missing} PV à rendre`, 0, wounded);
      all.classList.add('all');
      rows.push(all);
    }
    return [...rows, ...this.scarRows(s), hint];
  }

  /** Pour qui l'on achète : le héros choisi ici, le magicien au départ. */
  private buyerOf(s: GameState): string {
    const team = [s.survival?.heroId ?? '', ...aliveCompanions(s).map((c) => c.id)];
    return this.buyer && team.includes(this.buyer) ? this.buyer : (team[0] ?? '');
  }
  private buyer: string | null = null;

  /** « Dans le sac de : Fenn, Kael, Bram ». */
  private buyers(s: GameState): HTMLElement[] {
    const allies = aliveCompanions(s);
    if (allies.length === 0) return [];
    const mage = s.creatures.find((c) => c.id === s.survival?.heroId);
    const now = this.buyerOf(s);
    return [
      h(
        'div',
        { class: 'sv-buyers' },
        h('span', {}, 'Dans le sac de'),
        ...[...(mage ? [mage] : []), ...allies].map((c) =>
          h(
            'button',
            {
              type: 'button',
              class: `sv-buyer${c.id === now ? ' on' : ''}`,
              onclick: () => {
                this.buyer = c.id;
                this.redraw();
              },
            },
            c.name,
          ),
        ),
      ),
    ];
  }

  /** Boutique : un rayon à la fois, du moins cher au plus cher, avec la quantité. */
  private shopTab(s: GameState, run: SurvivalState): HTMLElement[] {
    const open = SHELVES.map(([name, fits]) => ({
      name,
      list: SHOP.filter((e) => fits(e) && offered(s, e.id) && run.wave >= e.minWave).sort(
        (a, b) => a.price - b.price,
      ),
    })).filter((x) => x.list.length > 0);
    const shelf = open.find((x) => x.name === this.shelf) ?? open[0];
    const shelves = h(
      'div',
      { class: 'sv-shelves' },
      ...open.map((x) =>
        h(
          'button',
          {
            type: 'button',
            class: `sv-shelf${x === shelf ? ' on' : ''}`,
            onclick: () => {
              this.shelf = x.name;
              this.redraw();
            },
          },
          x.name,
        ),
      ),
    );
    return [
      shelves,
      ...(shelf?.list.some((e) => e.kind === 'item') ? this.buyers(s) : []),
      ...(shelf?.name === 'Renforts' ? this.trainingRows(s) : []),
      ...(shelf?.list ?? []).map((e) => this.shopRow(s, e)),
      ...(shelf?.name === 'Renforts'
        ? [
            h(
              'p',
              { class: 'gp-hint' },
              isChallenger(s)
                ? 'Mode Challenger : un renfort est joué par vous. Il arrive au niveau 3 ; les suivants se paient ici ou se gagnent en récompense, et il reste un niveau sous le magicien. Il meurt à 0 PV et ne revient pas.'
                : 'Un renfort est joué par vous, au niveau du magicien ; à terre à la fin d’une vague, il se relève à 1 PV ; mort, il ne revient pas.',
            ),
          ]
        : []),
    ];
  }

  /** Profil d'un renfort au niveau où il arriverait. */
  private recruit(s: GameState, id: string): CreatureTemplate | undefined {
    const level = isChallenger(s) ? 3 : (s.survival?.level ?? 3);
    return this.session.world.templates[companionTemplateId(id, level)];
  }

  /** Challenger : payer un niveau à un renfort en retard sur le magicien. */
  private trainingRows(s: GameState): HTMLElement[] {
    return traineesOf(s).flatMap((c) => {
      const id = c.companion ?? '';
      const level = levelOfCompanion(c);
      const templates = this.session.world.templates;
      const now = templates[c.templateId];
      const then = templates[companionTemplateId(id, level + 1)];
      const price = trainingPrice(s, level + 1);
      if (!now || !then) return [];
      return [
        h(
          'div',
          { class: `sv-item train${s.money < price ? ' off' : ''}` },
          goodsIcon(`entrainement-${id}`),
          h(
            'div',
            { class: 'what' },
            h('b', {}, `Entraîner ${c.name} : niveau ${level} → ${level + 1}`),
            statCard(id, now, then),
          ),
          h(
            'div',
            { class: 'buy' },
            button(
              `Payer · ${formatMoney(price)}`,
              () => void this.host.act({ type: 'trainCompanion', companionId: id }),
              { disabled: s.money < price ? 'Pas assez d’or.' : false },
            ),
          ),
        ),
      ];
    });
  }

  private shopRow(s: GameState, e: ShopEntry): HTMLElement {
    const recruit = companionOfEntry(e.id);
    const profile = recruit ? this.recruit(s, recruit) : undefined;
    const most = maxQty(s, e);
    const qty = Math.min(this.qty.get(e.id) ?? 1, most);
    const why = shopProblem(s, e, qty);
    // Une rune de propriété se vend avant la rune de puissance qu'elle demande : le dire.
    const users = e.id.startsWith('rune-') && !why ? runeUsers(s, e.id) : [];
    const note =
      users.length === 1 && users[0]?.id === s.survival?.heroId ? runeProblem(s, e.id) : null;
    const serves = e.kind === 'item' && !why ? servesWhom(s, this.session.world, e.id) : null;
    const set = (n: number): void => {
      this.qty.set(e.id, Math.max(1, Math.min(most, n)));
      this.redraw();
    };
    return h(
      'div',
      { class: `sv-item${why ? ' off' : ''}` },
      goodsIcon(e.id),
      h(
        'div',
        { class: 'what' },
        h('b', {}, e.name),
        profile && recruit
          ? statCard(recruit, profile)
          : h('span', { class: 'desc' }, e.description),
        serves
          ? h(
              'span',
              { class: serves.length ? 'serves' : 'note' },
              serves.length ? `Sert à ${serves.join(', ')}` : 'Ne sert à aucun de vos héros',
            )
          : null,
        note ? h('span', { class: 'note' }, `Pas encore utilisable. ${note}`) : null,
      ),
      h(
        'div',
        { class: 'buy' },
        most > 1
          ? h(
              'span',
              { class: 'sv-qty' },
              button('−', () => set(qty - (qty > 5 ? 5 : 1)), {
                disabled: qty <= 1 ? 'Un au moins' : false,
              }),
              h('b', {}, String(qty)),
              button('+', () => set(qty < 5 ? qty + 1 : qty + 5), {
                disabled: qty >= most ? `${most} au plus` : false,
              }),
            )
          : null,
        button(
          `Acheter · ${formatMoney(priceOf(s, e) * qty)}`,
          () => {
            this.qty.delete(e.id);
            this.host.act({
              type: 'survivalBuy',
              itemId: e.id,
              ...(qty > 1 ? { qty } : {}),
              ...(e.kind === 'item' ? { forId: this.buyerOf(s) } : {}),
            });
          },
          { disabled: why ?? false },
        ),
      ),
    );
  }

  /** Améliorer : le cœur et les ouvrages. */
  private upgradeRows(s: GameState, points: number): HTMLElement[] {
    const done = heartUpgrades(s);
    const tool = this.host.tool();
    const row = (name: string, state: string, action: HTMLElement): HTMLElement =>
      h(
        'div',
        { class: 'sv-care' },
        h('b', {}, name),
        h('span', { class: 'state' }, state),
        action,
      );
    const poor = 'Pas assez de pièces de construction.';
    return [
      h('h3', {}, 'Améliorer'),
      row(
        'Renforcer le cœur',
        `+${HEART_UPGRADE.hp} PV au maximum, ${HEART_UPGRADE.heal} rendus · ${done}/${HEART_UPGRADE.most}`,
        button(`${HEART_UPGRADE.cost} pièces`, () => this.host.act({ type: 'reinforceHeart' }), {
          disabled:
            done >= HEART_UPGRADE.most
              ? 'Le cœur est renforcé au maximum.'
              : points < HEART_UPGRADE.cost
                ? poor
                : false,
        }),
      ),
      row(
        'Ferrer un ouvrage',
        `+${PLATE.hp} PV, Solidité +${PLATE.hardness}`,
        tool === 'plate'
          ? button('Terminer', () => this.host.setTool(null), { primary: true })
          : button(`${PLATE.cost} pièces`, () => this.host.setTool('plate'), {
              title: 'Puis cliquez sur la carte',
              disabled: points < PLATE.cost ? poor : false,
            }),
      ),
    ];
  }

  /**
   * Bouton qui se répète tant qu'on le tient (réparer le cœur, 1 pièce par PV) : l'écran est
   * redessiné à chaque coup, on guette donc le relâchement sur toute la fenêtre.
   */
  private holdButton(
    label: string,
    intent: Extract<Intent, { type: 'mendWork' }>,
    poor: boolean,
  ): HTMLElement {
    const el = button(label, () => undefined, {
      disabled: poor ? 'Pas assez de pièces de construction.' : false,
      title: 'Gardez le bouton enfoncé pour réparer en continu',
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || poor) return;
      let wait = 380;
      let timer = 0;
      const stop = (): void => {
        window.clearTimeout(timer);
        for (const k of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(k, stop);
      };
      const since = performance.now();
      const again = (): void => {
        // Plus on tient, plus chaque coup en répare : une grosse réparation prend deux secondes.
        const held = performance.now() - since;
        const qty = held > 2000 ? 10 : held > 1000 ? 4 : 1;
        if (this.host.act({ ...intent, qty })) return stop();
        timer = window.setTimeout(again, wait);
        wait = Math.max(28, wait * 0.72);
      };
      for (const k of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(k, stop);
      again();
    });
    el.addEventListener('click', (e) => {
      // Au clavier (Entrée), pas de pointeur : un coup.
      if ((e as MouseEvent).detail === 0) this.host.act(intent);
    });
    return el;
  }

  /** Garnison : les PV de chaque garde, son ordre pour la vague, et son poste. */
  private guardsTab(s: GameState): HTMLElement[] {
    const guards = guardsOf(s);
    if (guards.length === 0)
      return [
        h(
          'p',
          { class: 'gp-hint' },
          'Aucun garde. Des recrues se gagnent en récompense, dans les événements et les primes.',
        ),
      ];
    const orders = (id: string | null, now: GuardOrder | null | undefined): HTMLElement =>
      h(
        'span',
        { class: 'sv-orders' },
        ...(Object.keys(GUARD_ORDERS) as GuardOrder[]).map((o) =>
          h(
            'button',
            {
              type: 'button',
              class: `gp-btn${now === o ? ' on' : ''}`,
              title: GUARD_ORDERS[o].text,
              onclick: () =>
                void this.host.act({
                  type: 'orderGuard',
                  guardId: id,
                  // Recliquer sur l'ordre donné : il reprend sa liberté.
                  order: now === o ? null : o,
                }),
            },
            GUARD_ORDERS[o].name,
          ),
        ),
      );
    const same = guards.every((c) => c.guardOrder === guards[0]?.guardOrder)
      ? guards[0]?.guardOrder
      : null;
    const tool = this.host.tool();
    return [
      ...(guards.length > 1
        ? [
            h(
              'div',
              { class: 'sv-guard all' },
              h('span', { class: 'who' }, h('b', {}, 'Tous')),
              orders(null, same),
            ),
          ]
        : []),
      ...guards.map((c) =>
        h(
          'div',
          { class: 'sv-guard' },
          portraitImg('garde-fortin'),
          h(
            'span',
            { class: 'who' },
            h('b', {}, c.name),
            h('i', {}, `${c.hp}/${maxHpOf(this.session.world, c)} PV`),
          ),
          orders(c.id, c.guardOrder),
        ),
      ),
      h(
        'div',
        { class: 'sv-traps' },
        h('span', {}, 'Choisir leur poste'),
        tool === 'guard'
          ? button('Terminer', () => this.host.setTool(null), { primary: true })
          : button('Poster sur la carte', () => this.host.setTool('guard'), {
              title: 'Un clic sur le garde, un clic sur la case. Il y revient après chaque vague.',
            }),
      ),
      h(
        'p',
        { class: 'gp-hint' },
        tool === 'guard'
          ? 'Cliquez sur un garde, puis sur la case de son poste (Échap : terminer).'
          : 'Tenir : il ne quitte pas son poste. Baliste : il va la servir et y reste. Charger : il va au contact, même dehors. Sans ordre, il décide seul. Un garde contourne toujours vos pièges.',
      ),
    ];
  }

  /** Challenger : ce que la vague a abîmé, par genre, et son prix en pièces. */
  private mendRows(s: GameState, points: number): HTMLElement[] {
    if (!isChallenger(s)) return [];
    const world = this.session.world;
    const all = damagedWorks(s, world);
    if (all.length === 0)
      return [h('p', { class: 'sv-ok' }, 'Le cœur et les ouvrages sont en bon état.')];
    const kinds = [...new Set(all.map((c) => c.structure))];
    const row = (
      name: string,
      list: typeof all,
      intent: Extract<Intent, { type: 'mendWork' }>,
    ): HTMLElement => {
      const heart = list[0]?.structure === 'heart';
      const cost = heart ? 1 : list.reduce((n, c) => n + mendCost(s, world, c), 0);
      const down = list.filter((c) => c.dead).length;
      const only = list.length === 1 && !down ? list[0] : undefined;
      const state = only
        ? `${only.hp}/${maxHpOf(world, only)} PV`
        : [
            list.length > down ? `${list.length - down} à réparer` : '',
            down ? `${down} à refaire` : '',
          ]
            .filter(Boolean)
            .join(', ');
      return h(
        'div',
        { class: 'sv-care' },
        h('b', {}, name),
        h('span', { class: 'state' }, state),
        heart
          ? this.holdButton('+1 PV · 1 pièce', intent, points < 1)
          : button(
              heart ? '+1 PV · 1 pièce' : `Réparer · ${cost} pièce${cost > 1 ? 's' : ''}`,
              () => this.host.act(intent),
              {
                disabled: points < 1 ? 'Pas assez de pièces de construction.' : false,
                ...(points < cost
                  ? { title: 'Pas assez de pièces pour tout : on répare ce qu’on peut.' }
                  : {}),
              },
            ),
      );
    };
    const rows = kinds.map((kind) => {
      const list = all.filter((c) => c.structure === kind);
      const names = WORK_NAMES[kind ?? ''] ?? ['Ouvrage', 'Ouvrages'];
      return row(names[list.length > 1 ? 1 : 0], list, {
        type: 'mendWork',
        ...(kind ? { kind } : {}),
      });
    });
    const works = all.filter((c) => c.structure !== 'heart');
    if (new Set(works.map((c) => c.structure)).size > 1) {
      const total = row('Tous les ouvrages', works, { type: 'mendWork' });
      total.classList.add('all');
      rows.push(total);
    }
    const tool = this.host.tool();
    return [
      h('h3', {}, 'À réparer'),
      h(
        'p',
        { class: 'gp-hint' },
        'Cœur : 1 PV par pièce (gardez le bouton enfoncé). Ouvrages : 20 PV par pièce.',
      ),
      ...rows,
      h(
        'div',
        { class: 'sv-traps' },
        h('span', {}, 'Choisir un par un'),
        tool === 'mend'
          ? button('Terminer', () => this.host.setTool(null), { primary: true })
          : button('Réparer sur la carte', () => this.host.setTool('mend'), {
              disabled: points < 1 ? 'Pas assez de pièces de construction.' : false,
            }),
      ),
      h('h3', {}, 'Construire'),
    ];
  }

  /** Construction : ouvrages à poser sur la carte, pièges, et vente des pièces en trop. */
  private worksTab(
    s: GameState,
    run: SurvivalState,
    works: NonNullable<SurvivalState['works']>,
  ): HTMLElement[] {
    const tool = this.host.tool();
    const gates = s.creatures.some((c) => c.structure === 'gate');
    const cards = Object.values(WORKS)
      .filter((w) => (w.kind !== 'portcullis' || gates) && usefulWork(s, w.kind))
      .map((w) => {
        const count = workCount(s, w.kind);
        const cost = workCost(s, w.kind);
        const gift = w.kind === 'caltrops' ? (run.stock?.caltrops ?? 0) : 0;
        const full = !!count && count.have >= count.most;
        return h(
          'button',
          {
            type: 'button',
            class: `sv-work${tool === w.kind ? ' on' : ''}`,
            title: w.text,
            disabled: works.points < cost || full,
            onclick: () => this.host.setTool(tool === w.kind ? null : w.kind),
          },
          paint(WORK_ICONS[w.kind]),
          h('b', {}, w.name),
          h(
            'span',
            { class: 'cost' },
            gift > 0 ? `${gift} offerte${gift > 1 ? 's' : ''}` : priceTag(cost),
            count
              ? h('i', { class: full ? 'full' : '' }, `${count.have}/${count.most} posés`)
              : null,
          ),
        );
      });
    const chosen =
      tool && tool !== 'remove' && tool !== 'mend' && tool !== 'plate' && tool !== 'guard'
        ? WORKS[tool]
        : null;
    const sell = Math.min(this.sell, works.points);
    const more = (n: number): void => {
      this.sell = Math.max(1, Math.min(works.points, sell + n));
      this.redraw();
    };
    return [
      h('h3', {}, `${works.points} pièce${works.points > 1 ? 's' : ''} de construction`),
      ...this.mendRows(s, works.points),
      h('div', { class: 'sv-works' }, ...cards),
      h(
        'p',
        { class: 'gp-hint' },
        tool === 'remove'
          ? 'Cliquez sur un ouvrage que vous avez construit (Échap : terminer).'
          : tool === 'mend'
            ? 'Cliquez sur un ouvrage abîmé ou détruit (Échap : terminer).'
            : tool === 'plate'
              ? 'Cliquez sur une porte, une palissade, une barricade ou un engin (Échap : terminer).'
              : tool === 'guard'
                ? 'Cliquez sur un garde, puis sur la case de son poste (Échap : terminer).'
                : chosen
                  ? `${chosen.text} ${tool === 'portcullis' ? 'Cliquez sur une porte.' : 'Cliquez sur des cases libres.'} Échap : terminer.`
                  : isChallenger(s)
                    ? 'Pendant une vague, 2 actions : 2 pièces rendent 15 PV à un ouvrage voisin ; pour le cœur, 1 pièce par PV.'
                    : 'Pendant une vague, 2 pièces et 2 actions rendent 15 PV au cœur ou à un ouvrage voisin.',
      ),
      h(
        'div',
        { class: 'sv-traps' },
        h(
          'span',
          {},
          `Construits : ${works.placed.length + (works.herses?.length ?? 0)}/${MAX_WORKS}`,
        ),
        tool === 'remove'
          ? button('Terminer', () => this.host.setTool(null), { primary: true })
          : button('Reprendre', () => this.host.setTool('remove'), {
              title: 'Démonter ce que vous avez construit : les pièces reviennent',
              disabled:
                works.placed.length + (works.herses?.length ?? 0) > 0 ||
                (s.traps ?? []).some((t) => t.id.startsWith('bati-'))
                  ? false
                  : 'Rien à reprendre.',
            }),
      ),
      ...this.upgradeRows(s, works.points),
      ...(works.points > 0
        ? [
            h(
              'div',
              { class: 'sv-traps' },
              h('span', {}, 'Changer des pièces en or'),
              h(
                'span',
                { class: 'sv-qty' },
                button('−', () => more(-1), { disabled: sell <= 1 ? 'Une au moins' : false }),
                h('b', {}, String(sell)),
                button('+', () => more(1), {
                  disabled: sell >= works.points ? 'Pas plus de pièces' : false,
                }),
              ),
              button(
                `Vendre (${formatMoney(sell * PIECE_PRICE)})`,
                () => this.host.act({ type: 'sellPieces', qty: sell }),
                { title: 'Deux pièces de construction rapportent 1 po' },
              ),
            ),
          ]
        : []),
    ];
  }
}
