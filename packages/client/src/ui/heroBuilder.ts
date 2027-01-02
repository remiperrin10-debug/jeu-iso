/**
 * Lot 7, étape 3 : écrans de création du magicien (avant la run) et de montée de niveau (après
 * les vagues 3 et 7). Tout est vérifié par le moteur commun (heroSpecProblem, configureHero,
 * levelUp) ; l'écran ne fait que proposer les choix permis et montrer le profil obtenu.
 */
import { paintedHead, paintPanel } from './menuFrame.ts';
import { FULL_MENU } from '../vitrine.ts';
import { pactById } from '@jeu-iso/shared';
import type { DailyChallenge } from '@jeu-iso/shared';
import type { SurvivalMapId, SurvivalSettings } from '@jeu-iso/shared';
import { CHALLENGER_TIERS, SURVIVAL_MAPS, SURVIVAL_MAP_IDS } from '@jeu-iso/shared';
import type { CreatureTemplate, HeroSpec, SpellcastingProfile } from '@jeu-iso/shared';
import {
  ANCESTRIES,
  ARCANE_CANTRIPS,
  DAMAGE_TYPE_LABELS,
  isSurvivalMap,
  weaponById,
  weaponTraitsText,
  FEATS,
  HERO_WEAPONS,
  SCHOOLS,
  buildHeroTemplate,
  cantripCount,
  defaultHeroSpec,
  featChoices,
  pathChoices,
  pathFeat,
  heroSpecProblem,
  kitById,
  kitSpec,
  traitById,
  preparableSpells,
  slotLayout,
  spellById,
} from '@jeu-iso/shared';
import type { AncestryId, FeatKind, SchoolId } from '@jeu-iso/shared';
import { fetchTier, openTier } from './tiers.ts';
import {
  captainOpen,
  customIsOpen,
  degreeOpen,
  fetchRecord,
  kitOpen,
  roadOnly,
  variantOpen,
} from './unlocks.ts';
import { paint } from './goods.ts';
import { heroRow, heroSheet, traitChip } from './heroPick.ts';
import { lastRoadStart, roadStartPicker, startProblem } from './roadStart.ts';
import type { RoadStart } from './roadStart.ts';
import { fourStats } from './statCard.ts';
import { grimoire, spellImage } from './grimoire.ts';
import { button, h, portraitImg } from './gamePanels.ts';

const signed = (n: number): string => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

function tryTemplate(spec: HeroSpec, level: number): CreatureTemplate | null {
  try {
    return buildHeroTemplate(spec, level);
  } catch {
    return null;
  }
}

/** Fiche résumée du profil obtenu ; `before` : le niveau d'avant, pour montrer ce qui change. */
function statBlock(
  t: CreatureTemplate | null,
  before?: CreatureTemplate | null,
  striking = 0,
): HTMLElement {
  if (!t) return h('p', { class: 'gp-hint' }, 'Profil incomplet.');
  const sc = t.spellcasting;
  const old = before?.spellcasting;
  const cell = (label: string, now: string, was?: string): HTMLElement => {
    const up = was !== undefined && was !== now;
    return h(
      'div',
      { class: up ? 'up' : '' },
      h('i', {}, label),
      h('b', {}, up ? `${was} → ${now}` : now),
    );
  };
  const slots = (x: SpellcastingProfile): string =>
    x.slotsByRank.map((n) => (x.curriculum ? `${n}+1` : `${n}`)).join(' · ');
  return h(
    'div',
    { class: 'hb-stats' },
    cell('PV', `${t.hpMax}`, before ? `${before.hpMax}` : undefined),
    cell('CA', `${t.ac}`, before ? `${before.ac}` : undefined),
    cell('Vitesse', `${t.speedFeet} ft`, before ? `${before.speedFeet} ft` : undefined),
    cell('Perception', signed(t.perception), before ? signed(before.perception) : undefined),
    cell('Vigueur', signed(t.fortitude), before ? signed(before.fortitude) : undefined),
    cell('Réflexes', signed(t.reflex), before ? signed(before.reflex) : undefined),
    cell('Volonté', signed(t.will), before ? signed(before.will) : undefined),
    ...(sc
      ? []
      : [
          cell('Attaque', fourStats(t).hit, before ? fourStats(before).hit : undefined),
          cell(
            'Dégâts',
            fourStats(t, striking).damage,
            before ? fourStats(before, striking).damage : undefined,
          ),
        ]),
    sc
      ? cell(
          'Attaque de sort / DD',
          `${signed(sc.attack)} / ${sc.dc}`,
          old ? `${signed(old.attack)} / ${old.dc}` : undefined,
        )
      : null,
    sc
      ? cell(
          sc.curriculum ? 'Emplacements par rang (+1 : école)' : 'Emplacements par rang',
          slots(sc),
          old ? slots(old) : undefined,
        )
      : null,
  );
}

interface PickOption {
  value: string;
  label: string;
  text?: string;
}

/** Choix en cartes : le nom et l'effet de chacun, sans liste déroulante. */
function pickCards(
  options: readonly PickOption[],
  value: string,
  onPick: (v: string) => void,
): HTMLElement {
  return h(
    'div',
    { class: 'hb-picks' },
    ...options.map((o) =>
      h(
        'button',
        {
          type: 'button',
          class: `hb-pick${o.value === value ? ' on' : ''}`,
          onclick: () => (o.value === value ? undefined : onPick(o.value)),
        },
        h('b', {}, o.label),
        o.text ? h('span', {}, o.text) : null,
      ),
    ),
  );
}

/** Tours de magie au format du grimoire : image, nom, effet. */
function spellPicks(
  ids: readonly string[],
  on: (id: string) => boolean,
  onPick: (id: string) => void,
): HTMLElement {
  return h(
    'div',
    { class: 'hb-spells' },
    ...ids.map((id) => {
      const sp = spellById(id);
      return h(
        'button',
        {
          type: 'button',
          class: `hb-spell${on(id) ? ' on' : ''}`,
          title: sp.summary,
          onclick: () => onPick(id),
        },
        spellImage(id),
        h('span', {}, h('b', {}, sp.name), h('small', {}, sp.summary)),
      );
    }),
  );
}

/** Redessine un écran sans perdre l'endroit où l'on était : défilement et champ actif. */
function redraw(el: HTMLElement, ...all: (HTMLElement | null)[]): void {
  const children = all.filter((x) => x !== null);
  const scrollers = (): Element[] => [...el.querySelectorAll('.hb-body, .gp-body')];
  const fields = (): HTMLElement[] => [
    ...el.querySelectorAll<HTMLElement>('button, input, select'),
  ];
  const tops = scrollers().map((x) => x.scrollTop);
  const active = fields().indexOf(document.activeElement as HTMLElement);
  el.replaceChildren(...children);
  scrollers().forEach((x, i) => (x.scrollTop = tops[i] ?? 0));
  if (active >= 0) fields()[active]?.focus({ preventScroll: true });
}

/** Don proposé d'office : pas une arme que le magicien ne maniera pas, s'il y a mieux. */
const usefulFirst = (ids: readonly string[]): string | undefined =>
  ids.find((id) => !id.includes('weapon-familiarity')) ?? ids[0];

const featOption = (id: string): PickOption => {
  const f = FEATS[id];
  return { value: id, label: f ? f.name : id, ...(f ? { text: f.summary } : {}) };
};

/** Préparation valide pour ce profil : les choix gardés quand c'est possible. */
export function fitPrepared(sc: SpellcastingProfile | undefined, prepared: string[]): string[] {
  if (!sc) return [];
  return slotLayout(sc).map((slot, i) => {
    const options = preparableSpells(sc, slot);
    const want = prepared[i];
    return want && options.includes(want) ? want : (sc.defaultPrepared[i] ?? options[0] ?? '');
  });
}

/** Tours de magie préparés, à cocher. */
function cantripPicker(spec: HeroSpec, onChange: (list: string[]) => void): HTMLElement {
  const need = cantripCount(spec);
  const reserved = [spec.curriculumCantrip, spec.innateCantrip].filter(Boolean);
  return field(
    `Tours de magie préparés : ${spec.cantrips.length}/${need} (plus celui du programme)`,
    spec.cantrips.length === need
      ? null
      : h(
          'div',
          { class: 'hb-count bad' },
          spec.cantrips.length > need
            ? `Retirez-en ${spec.cantrips.length - need}.`
            : `Il en manque ${need - spec.cantrips.length}.`,
        ),
    spellPicks(
      ARCANE_CANTRIPS.filter((id) => !reserved.includes(id)),
      (id) => spec.cantrips.includes(id),
      (id) =>
        onChange(
          spec.cantrips.includes(id)
            ? spec.cantrips.filter((x) => x !== id)
            : [...spec.cantrips, id],
        ),
    ),
  );
}

function field(label: string, ...content: (HTMLElement | string | null)[]): HTMLElement {
  return h('div', { class: 'hb-field' }, h('label', { class: 'hb-label' }, label), ...content);
}

/** Corrige une fiche après un changement (dons, tours de magie, arme permis). */
function normalize(spec: HeroSpec, level: number, firstFeats: Record<FeatKind, number>): HeroSpec {
  const s: HeroSpec = { ...spec };
  const anc = ANCESTRIES[s.ancestry];
  const school = SCHOOLS[s.school];
  // Dons d'ascendance du niveau 1 : de cette ascendance.
  s.ancestryFeats = s.ancestryFeats.map((id, i) =>
    FEATS[id]?.ancestry === s.ancestry ? id : i === 0 ? (usefulFirst(anc.feats) ?? '') : id,
  );
  if (!school.cantrips.includes(s.curriculumCantrip))
    s.curriculumCantrip = school.cantrips[0] ?? '';
  const otherworldly = s.ancestryFeats.includes('otherworldly-magic');
  if (!otherworldly) delete s.innateCantrip;
  else if (!s.innateCantrip || s.innateCantrip === s.curriculumCantrip)
    s.innateCantrip = ARCANE_CANTRIPS.find((id) => id !== s.curriculumCantrip) ?? '';
  // Dons accordés par l'ascendance : ajouter ou retirer les choix qui en dépendent.
  const na = s.ancestryFeats.filter((f) => f === 'natural-ambition').length;
  const gt = s.ancestryFeats.filter((f) => f === 'general-training').length;
  const classWanted = firstFeats.class + na;
  while (s.classFeats.length > classWanted) s.classFeats = s.classFeats.slice(0, -1);
  while (s.classFeats.length < classWanted) {
    const free = ['reach-spell', 'widen-spell'].find((x) => !s.classFeats.includes(x));
    s.classFeats = [...s.classFeats, free ?? 'reach-spell'];
  }
  const generalWanted = firstFeats.general + gt;
  while (s.generalFeats.length > generalWanted) s.generalFeats = s.generalFeats.slice(0, -1);
  while (s.generalFeats.length < generalWanted) {
    const free = ['toughness', 'fleet', 'incredible-initiative'].find(
      (x) => !s.generalFeats.includes(x),
    );
    s.generalFeats = [...s.generalFeats, free ?? 'toughness'];
  }
  const w = HERO_WEAPONS[s.weapon];
  if (!w || (w.feat && !s.ancestryFeats.includes(w.feat))) s.weapon = 'staff';
  // Tours de magie : sans ceux réservés, au bon nombre.
  const reserved = [s.curriculumCantrip, s.innateCantrip];
  let list = s.cantrips.filter((id, i, a) => !reserved.includes(id) && a.indexOf(id) === i);
  const need = cantripCount(s);
  for (const id of ARCANE_CANTRIPS) {
    if (list.length >= need) break;
    if (!reserved.includes(id) && !list.includes(id)) list.push(id);
  }
  list = list.slice(0, need);
  s.cantrips = list;
  void level;
  return s;
}

/** Réglages d'une run : la survie sans Challenger ne se propose plus (vitrine.ts). */
const rulesOf = (x: SurvivalSettings): SurvivalSettings =>
  FULL_MENU || x.challenger ? x : { ...x, challenger: true };

/** Règles du mode Challenger, telles que le joueur les lit (lancement, aide). */
export const CHALLENGER_RULES: readonly string[] = [
  'Soins : seulement les potions, les élixirs de vie, l’infirmerie (1 po par PV, ou pour 3 PV d’un garde) et les PV gagnés avec un niveau.',
  'Une vague repoussée ne rend aucun PV. Votre héros tombé qui survit repart à 1 PV.',
  'Gardes et renforts meurent à 0 PV. Pas de prêtre ; Lyra et Elio ne soignent plus.',
  'Un cinquième d’ennemis de plus. Rusés, ils visent le plus fragile, prennent en tenaille et s’écartent les uns des autres. Plus de danger faible au choix.',
  'La moitié d’entre eux, les briseurs, vont au cœur ; les autres, les chasseurs, traquent vos héros, le plus blessé d’abord. Une icône dit qui est quoi. Le cœur a un quart de PV en plus.',
  'Un boss agit une fois de plus par round, à la fin du tour d’un de vos héros. Il a moitié plus de PV par renfort, et annonce sa zone rouge dès le premier round.',
  'Un renfort arrive au niveau 3. Il ne monte que si vous payez son entraînement, ou en récompense, sans dépasser votre héros.',
  'Le cœur et les ouvrages ne se réparent qu’avec des pièces de construction : 1 PV par pièce pour le cœur, 20 PV pour un ouvrage.',
];

/** Carte et réglages de la run. */
export interface FieldChoice {
  mapId: SurvivalMapId;
  settings: SurvivalSettings;
}

/** Le dernier départ : personnage, sorts préparés, carte et réglages (gardés dans ce navigateur). */
export interface LastStart {
  spec: HeroSpec;
  prepared: string[];
  field: FieldChoice;
}

const LAST_KEY = 'jeu-iso.dernier-depart';

export function lastStart(): LastStart | null {
  try {
    const x = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as LastStart | null;
    if (!x?.spec || !Array.isArray(x.prepared) || !isSurvivalMap(x.field?.mapId)) return null;
    return heroSpecProblem(x.spec, 3) ? null : x;
  } catch {
    return null;
  }
}

function keepStart(x: LastStart): void {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify(x));
  } catch {
    /* stockage plein ou indisponible : on recommencera de zéro */
  }
}

export interface SetupFormHandlers {
  /** Défi du jour : carte, réglages et pacte imposés. */
  daily?: DailyChallenge;
  /** Rogue Riders : pas de carte à choisir. */
  road?: boolean;
  /** Rogue Riders : quitter sans partir. */
  home?: () => void;
  submit: (spec: HeroSpec, prepared: string[], field: FieldChoice) => string | null;
  /** La carte choisie, pour le titre de l'écran. */
  onMap?: (mapId: SurvivalMapId) => void;
}

/** Le dernier personnage joué s'il est toujours ouvert, sinon Vesper. */
function playable(spec: HeroSpec | undefined, road: boolean): HeroSpec {
  const ok = !spec
    ? false
    : spec.kit
      ? (road ? captainOpen(spec.kit) : kitOpen(spec.kit)) &&
        (!spec.variant || variantOpen(spec.kit, spec.variant))
      : road
        ? captainOpen('custom')
        : customIsOpen();
  // Un héros prétiré est toujours repris de sa fiche : elle peut avoir changé depuis.
  if (spec && ok) return spec.kit ? kitSpec(spec.kit, spec.variant) : spec;
  return kitSpec(road ? 'tropiqueur' : 'vesper');
}

/** Écran de départ : le héros, la carte et les réglages (niveau 3). */
export class HeroSetupForm {
  readonly el: HTMLElement;
  private spec: HeroSpec;
  private prepared: string[];
  private readonly handlers: SetupFormHandlers;
  private readonly foot = h('div', { class: 'gp-foot hb-foot' });
  private error = '';
  private field: FieldChoice = {
    mapId: 'escalier',
    settings: { light: 'night', fog: false, ruined: false },
  };

  constructor(handlers: SetupFormHandlers) {
    this.handlers = handlers;
    const last = lastStart();
    if (last) this.field = last.field;
    this.field = { ...this.field, settings: rulesOf(this.field.settings) };
    if (handlers.daily)
      this.field = { mapId: handlers.daily.mapId, settings: handlers.daily.settings };
    this.spec = playable(last?.spec, !!handlers.road);
    // Les héros du convoi ne quittent pas la Route.
    if (!handlers.road && this.spec.kit && roadOnly(this.spec.kit))
      this.spec = playable(undefined, false);
    this.prepared = fitPrepared(buildHeroTemplate(this.spec, 3).spellcasting, last?.prepared ?? []);
    this.el = h('div', { class: 'gp-panel hb-panel' });
    paintPanel(this.el, handlers.road ? 'capitaine' : null);
    this.render();
    // Les victoires enregistrées sur le compte ouvrent aussi des paliers.
    void Promise.all([fetchTier(), fetchRecord()]).then(() => this.render());
  }

  /** Choix de la carte et réglages (jour ou nuit, brume, fortifications). */
  private mapSection(): HTMLElement {
    if (this.handlers.road)
      return h(
        'div',
        { class: 'hb-field rm-wagons' },
        roadStartPicker(this.roadStart, (x) => {
          this.roadStart = x;
          this.render();
        }),
      );
    const daily = this.handlers.daily;
    if (daily) {
      const m = SURVIVAL_MAPS[daily.mapId];
      const pact = pactById(daily.pactId);
      const words = [
        m.outdoor ? (daily.settings.light === 'day' ? 'Jour' : 'Nuit') : '',
        daily.settings.fog ? 'Brume' : '',
        daily.settings.ruined ? 'Défenses en ruine' : '',
      ].filter(Boolean);
      return h(
        'div',
        { class: 'hb-field' },
        h('label', { class: 'hb-label' }, `Défi du ${daily.date.split('-').reverse().join('/')}`),
        h(
          'div',
          { class: 'hb-daily' },
          h('img', { src: `/images/cartes/${daily.mapId}.webp`, alt: '' }),
          h(
            'div',
            {},
            h('b', {}, m.name),
            h('p', {}, words.join(' · ') || m.summary),
            pact ? h('p', {}, `Pacte imposé, « ${pact.name} » : ${pact.curse}`) : null,
          ),
        ),
      );
    }
    const { mapId, settings } = this.field;
    const outdoor = SURVIVAL_MAPS[mapId].outdoor;
    const set = (patch: Partial<SurvivalSettings>): void => {
      this.field = { mapId, settings: { ...settings, ...patch } };
      this.render();
    };
    const cards = SURVIVAL_MAP_IDS.map((id) => {
      const m = SURVIVAL_MAPS[id];
      return h(
        'button',
        {
          type: 'button',
          class: `hb-card hb-map${mapId === id ? ' on' : ''}`,
          onclick: () => {
            this.field = { mapId: id, settings };
            this.render();
          },
        },
        h('img', { src: `/images/cartes/${id}.webp`, alt: '', loading: 'lazy' }),
        h('b', {}, m.name, m.gentle ? h('i', { class: 'hb-gentle' }, 'Pour débuter') : null),
        h('span', {}, m.summary),
      );
    });
    const choice = (label: string, on: boolean, pick: () => void, off = false): HTMLElement =>
      h(
        'button',
        {
          type: 'button',
          class: `hb-toggle${on ? ' on' : ''}`,
          disabled: off,
          title: off ? 'Seulement à ciel ouvert' : '',
          onclick: pick,
        },
        label,
      );
    const day = outdoor && settings.light === 'day';
    const fog = outdoor && settings.fog;
    return h(
      'div',
      { class: 'hb-field hb-where' },
      h('label', { class: 'hb-label' }, 'Carte'),
      h('div', { class: 'hb-maps' }, ...cards),
      h(
        'div',
        { class: 'hb-toggles' },
        h(
          'span',
          {},
          choice('Nuit', !day, () => set({ light: 'night' })),
          choice('Jour', day, () => set({ light: 'day' }), !outdoor),
        ),
        h(
          'span',
          {},
          choice('Temps clair', !fog, () => set({ fog: false })),
          choice('Brume (vue à 30 ft)', fog, () => set({ fog: true }), !outdoor),
        ),
        h(
          'span',
          {},
          choice('Défenses intactes', !settings.ruined, () => set({ ruined: false })),
          choice('Défenses en ruine', settings.ruined, () => set({ ruined: true })),
        ),
      ),
      h(
        'p',
        { class: 'hb-road' },
        'Dix vagues à repousser. Entre deux, une carte de route : un lieu à visiter, un événement en chemin, et l’ennemi que ce lieu attire.',
      ),
      h(
        'div',
        { class: `hb-challenger${settings.challenger ? ' on' : ''}` },
        FULL_MENU
          ? h(
              'label',
              {},
              h('input', {
                type: 'checkbox',
                checked: !!settings.challenger,
                onchange: () => set({ challenger: !settings.challenger }),
              }),
              h('b', {}, 'Mode Challenger'),
              h('span', {}, 'Presque rien ne soigne, et la mort est définitive.'),
            )
          : h('span', {}, 'Presque rien ne soigne, et la mort est définitive.'),
        button(this.rulesOpen ? 'Masquer les règles' : 'Lire les règles', () => {
          this.rulesOpen = !this.rulesOpen;
          this.render();
        }),
        this.tierPicker(settings, set),
        this.rulesOpen
          ? h('ul', { class: 'hb-rules' }, ...CHALLENGER_RULES.map((r) => h('li', {}, r)))
          : null,
      ),
    );
  }
  private rulesOpen = false;

  /** Paliers : ceux que les victoires ont ouverts, et la règle que chacun ajoute. */
  private tierPicker(
    settings: SurvivalSettings,
    set: (patch: Partial<SurvivalSettings>) => void,
  ): HTMLElement {
    const open = openTier();
    const tier = Math.min(open, settings.tier ?? open);
    const on = !!settings.challenger;
    return h(
      'div',
      { class: `hb-tiers${on ? '' : ' off'}` },
      h(
        'div',
        { class: 'row' },
        h('span', {}, 'Palier'),
        ...CHALLENGER_TIERS.map((t, i) =>
          h(
            'button',
            {
              type: 'button',
              class: `hb-toggle${on && tier === i + 1 ? ' on' : ''}`,
              disabled: !on || i + 1 > open,
              title: i + 1 > open ? `Gagnez au palier ${i} pour l’ouvrir. ${t.rule}` : t.rule,
              onclick: () => set({ tier: i + 1 }),
            },
            String(i + 1),
          ),
        ),
        h('b', {}, CHALLENGER_TIERS[tier - 1]?.name ?? ''),
      ),
      tier > 1
        ? h(
            'span',
            {},
            CHALLENGER_TIERS.slice(1, tier)
              .map((t) => t.rule)
              .join(' '),
          )
        : null,
    );
  }

  /** Dons et arme : les groupes se partagent les lignes selon leur nombre de choix. */
  private feats(...groups: (HTMLElement | null)[]): HTMLElement {
    for (const g of groups) {
      const n = g?.querySelectorAll('.hb-pick').length ?? 0;
      g?.style.setProperty('--n', String(n));
    }
    return h('div', { class: 'hb-feats' }, ...groups);
  }

  /** Nom et couleur : sans redessiner la page (le clic suivant tomberait à côté). */
  private retouch(patch: Partial<HeroSpec>): void {
    this.spec = { ...this.spec, ...patch };
    this.error = '';
    this.fillFoot();
  }

  /** Ce qui empêche de partir avec ce personnage. */
  private problem(): string | null {
    return (
      (this.handlers.road ? startProblem(this.roadStart) : null) ?? heroSpecProblem(this.spec, 3)
    );
  }

  private fillFoot(): void {
    const problem = this.problem();
    this.foot.replaceChildren(
      ...(this.handlers.home ? [button('Retour à l’accueil', this.handlers.home)] : []),
      ...(this.handlers.road
        ? [
            button(this.tab === 'capitaine' ? this.convoyTab() : 'Le Capitaine', () =>
              this.turn(this.tab === 'capitaine' ? 'convoi' : 'capitaine'),
            ),
          ]
        : []),
      h('span', { class: 'hb-error' }, this.error || problem || ''),
      button(
        this.handlers.road ? 'Prendre la route' : `Défendre ${SURVIVAL_MAPS[this.field.mapId].the}`,
        () => this.submit(),
        {
          primary: true,
          disabled: problem ?? false,
        },
      ),
    );
  }

  private update(patch: Partial<HeroSpec>): void {
    this.spec = normalize({ ...this.spec, ...patch }, 3, { ancestry: 1, class: 1, general: 1 });
    this.prepared = fitPrepared(tryTemplate(this.spec, 3)?.spellcasting, this.prepared);
    this.error = '';
    this.render();
  }

  /** Un héros de la rangée, ou le magicien personnalisé. */
  private pick(spec: HeroSpec | 'custom'): void {
    this.spec = spec === 'custom' ? (this.custom ?? defaultHeroSpec()) : spec;
    this.prepared = fitPrepared(tryTemplate(this.spec, 3)?.spellcasting, []);
    this.error = '';
    this.render();
  }
  /** Rogue Riders : deux onglets, le Capitaine, puis ses wagons et le degré. */
  private tab: 'capitaine' | 'convoi' = 'capitaine';
  private readonly convoyTab = (): string => (degreeOpen(1) ? 'Wagons et degré' : 'Wagons');
  private turn(tab: typeof this.tab): void {
    this.tab = tab;
    this.render();
    this.el.querySelector('.hb-body')?.scrollTo(0, 0);
  }
  private tabs(): HTMLElement | null {
    if (!this.handlers.road) return null;
    const one = (id: typeof this.tab, label: string): HTMLElement =>
      h(
        'button',
        {
          type: 'button',
          class: `rr-tab${this.tab === id ? ' on' : ''}`,
          onclick: () => this.turn(id),
        },
        label,
      );
    return h(
      'div',
      { class: 'rr-tabs hb-tabs' },
      one('capitaine', 'Le Capitaine'),
      one('convoi', this.convoyTab()),
    );
  }
  /** L'onglet des wagons et du degré, le même quel que soit le Capitaine. */
  private renderConvoy(): void {
    this.fillFoot();
    redraw(
      this.el,
      paintedHead('convoi', this.convoyTab()),
      this.tabs() ?? h('span', {}),
      h('div', { class: 'gp-body hb-body hb-wide' }, this.mapSection()),
      this.foot,
    );
  }

  /** Rogue Riders : le convoi de départ et le degré. */
  roadStart: RoadStart = lastRoadStart();

  /** Le magicien personnalisé en cours, gardé quand on regarde un héros. */
  private custom: HeroSpec | null = null;

  /** Héros prétiré : sa fiche, puis la carte et les réglages. */
  private renderKit(): void {
    const on = { pick: (x: HeroSpec | 'custom') => this.pick(x) };
    this.fillFoot();
    this.handlers.onMap?.(this.field.mapId);
    redraw(
      this.el,
      this.handlers.road
        ? paintedHead('capitaine', 'Choisissez votre Capitaine')
        : h(
            'div',
            { class: 'gp-head' },
            h('span', { class: 'gp-title' }, 'Qui défend ?'),
            h('span', { class: 'gp-sub' }, 'Une victoire en ouvre un autre'),
          ),
      this.tabs(),
      h(
        'div',
        { class: 'gp-body hb-body hb-wide' },
        heroRow(this.spec.kit, on, !!this.handlers.road),
        heroSheet(this.spec, (t) => statBlock(t), on, !!this.handlers.road),
        this.handlers.road ? null : this.mapSection(),
      ),
      this.foot,
    );
  }

  private render(): void {
    if (this.tab === 'convoi') return this.renderConvoy();
    if (this.spec.kit) return this.renderKit();
    this.custom = this.spec;
    const s = this.spec;
    const t = tryTemplate(s, 3);
    const school = SCHOOLS[s.school];
    const ancestryCards = (Object.keys(ANCESTRIES) as AncestryId[]).map((id) => {
      const a = ANCESTRIES[id];
      return h(
        'button',
        {
          type: 'button',
          class: `hb-card${s.ancestry === id ? ' on' : ''}`,
          onclick: () => this.update({ ancestry: id, ancestryFeats: [usefulFirst(a.feats) ?? ''] }),
        },
        portraitImg(id === 'elf' ? 'fenn' : `magicien-${id}`),
        h('b', {}, a.name),
        h('span', {}, a.summary),
      );
    });
    const schoolCards = (Object.keys(SCHOOLS) as SchoolId[]).map((id) => {
      const sc = SCHOOLS[id];
      return h(
        'button',
        {
          type: 'button',
          class: `hb-card${s.school === id ? ' on' : ''}`,
          onclick: () => this.update({ school: id }),
        },
        h('b', {}, sc.name),
        h('span', {}, sc.summary),
      );
    });
    const curriculum = [
      ...school.cantrips.map((id) => spellById(id).name),
      ...Object.values(school.spells)
        .flat()
        .map((id) => `${spellById(id).name} (rang ${spellById(id).rank})`),
    ];
    const na = s.ancestryFeats.includes('natural-ambition');
    const gt = s.ancestryFeats.includes('general-training');
    const classL2 = featChoices('class', 2, s.ancestry).map((f) => f.id);
    const classL1 = featChoices('class', 1, s.ancestry).map((f) => f.id);
    const general = featChoices('general', 3, s.ancestry).map((f) => f.id);
    const setClass = (i: number, v: string): void => {
      const list = [...s.classFeats];
      list[i] = v;
      this.update({ classFeats: list });
    };
    const setGeneral = (i: number, v: string): void => {
      const list = [...s.generalFeats];
      list[i] = v;
      this.update({ generalFeats: list });
    };
    const weapons = Object.entries(HERO_WEAPONS)
      .filter(([, w]) => !w.feat || s.ancestryFeats.includes(w.feat))
      .map(([id, w]) => {
        const x = weaponById(id);
        return {
          value: id,
          label: w.name,
          text: `1d${x.die} ${DAMAGE_TYPE_LABELS[x.damageType] ?? x.damageType}${weaponTraitsText(x).length ? `, ${weaponTraitsText(x).join(', ')}` : ''}`,
        };
      });

    this.fillFoot();
    this.handlers.onMap?.(this.field.mapId);
    redraw(
      this.el,
      this.handlers.road
        ? paintedHead('capitaine', 'Votre magicien')
        : h(
            'div',
            { class: 'gp-head' },
            h('span', { class: 'gp-title' }, 'Mode survie — votre magicien'),
            h('span', { class: 'gp-sub' }, 'Niveau 3 · Player Core (Remaster)'),
          ),
      this.tabs(),
      h(
        'div',
        { class: 'gp-body hb-body hb-wide' },
        heroRow(undefined, { pick: (x) => this.pick(x) }, !!this.handlers.road),
        this.handlers.road ? null : this.mapSection(),
        h(
          'div',
          { class: 'hb-who' },
          h(
            'div',
            { class: 'hb-field' },
            h('label', { class: 'hb-label' }, 'Magicien'),
            h(
              'div',
              { class: 'hb-row' },
              h('input', {
                class: 'hb-name',
                type: 'text',
                maxlength: '24',
                title: 'Nom',
                value: s.name,
                oninput: (e: Event) => this.retouch({ name: (e.target as HTMLInputElement).value }),
              }),
              h('input', {
                type: 'color',
                title: 'Couleur',
                value: s.color,
                oninput: (e: Event) =>
                  this.retouch({ color: (e.target as HTMLInputElement).value }),
              }),
            ),
            statBlock(t),
          ),
          field('Ascendance', h('div', { class: 'hb-cards four' }, ...ancestryCards)),
          field(
            'École de magie',
            h('div', { class: 'hb-cards three' }, ...schoolCards),
            h(
              'div',
              { class: 'hb-help' },
              `Programme : ${curriculum.join(', ')}. Sort d’école : ${spellById(school.focusSpell).name}.`,
            ),
          ),
        ),
        this.feats(
          field(
            'Don d’ascendance',
            pickCards(
              ANCESTRIES[s.ancestry].feats
                .filter((id) => (FEATS[id]?.level ?? 1) <= 1)
                .map(featOption),
              s.ancestryFeats[0] ?? '',
              (v) => this.update({ ancestryFeats: [v, ...s.ancestryFeats.slice(1)] }),
            ),
          ),
          field(
            'Arme',
            pickCards(weapons, s.weapon, (v) => this.update({ weapon: v })),
          ),
          na
            ? field(
                'Ambition naturelle : don de magicien de niveau 1',
                pickCards(
                  classL1.filter((id) => id !== s.classFeats[0]).map(featOption),
                  s.classFeats[1] ?? '',
                  (v) => setClass(1, v),
                ),
              )
            : null,
          field(
            'Don de magicien',
            pickCards(classL2.map(featOption), s.classFeats[0] ?? '', (v) => setClass(0, v)),
          ),
          field(
            'Don général',
            pickCards(general.map(featOption), s.generalFeats[0] ?? '', (v) => setGeneral(0, v)),
          ),
          gt
            ? field(
                'Formation générale : don général',
                pickCards(
                  general.filter((id) => id !== s.generalFeats[0]).map(featOption),
                  s.generalFeats[1] ?? '',
                  (v) => setGeneral(1, v),
                ),
              )
            : null,
        ),
        s.innateCantrip !== undefined
          ? field(
              'Magie d’un autre monde : tour de magie inné',
              spellPicks(
                ARCANE_CANTRIPS.filter((id) => id !== s.curriculumCantrip),
                (id) => id === s.innateCantrip,
                (v) =>
                  this.update({
                    innateCantrip: v,
                    cantrips: s.cantrips.filter((x) => x !== v),
                  }),
              ),
            )
          : null,
        school.cantrips.length > 1
          ? field(
              'Tour de magie du programme',
              spellPicks(
                school.cantrips,
                (id) => id === s.curriculumCantrip,
                (v) =>
                  this.update({
                    curriculumCantrip: v,
                    cantrips: s.cantrips.filter((x) => x !== v),
                  }),
              ),
            )
          : null,
        cantripPicker(s, (list) => {
          this.spec = { ...s, cantrips: list };
          this.error = '';
          this.render();
        }),
        t?.spellcasting
          ? field(
              'Grimoire (sorts préparés, repris à chaque repos entre deux vagues)',
              grimoire(t.spellcasting, this.prepared, (list) => {
                this.prepared = list;
                this.render();
              }),
            )
          : null,
      ),
      this.foot,
    );
  }

  private submit(): void {
    const { settings } = this.field;
    const field = settings.challenger
      ? { ...this.field, settings: { ...settings, tier: settings.tier ?? openTier() } }
      : this.field;
    const err = this.handlers.submit(this.spec, this.prepared, field);
    if (!err && !this.handlers.daily && !this.handlers.road)
      keepStart({ spec: this.spec, prepared: this.prepared, field });
    if (err) {
      this.error = err;
      this.render();
    }
  }
}

export interface LevelUpHandlers {
  /** Rogue Riders : le cadre peint. */
  road?: boolean;
  /** Dés de plus de l'arme portée (rune de frappe). */
  striking?: number;
  submit: (choices: {
    classFeat?: string;
    ancestryFeat?: string;
    generalFeat?: string;
    cantrips?: string[];
    innateCantrip?: string;
    trait?: string;
    skillFeat?: string;
    pathFeat?: string;
    prepared: string[];
  }) => string | null;
  cancel: () => void;
}

/** Sorts préparés repris d'un niveau à l'autre, emplacement par emplacement (rang et nature). */
export function carryPrepared(
  sc: SpellcastingProfile | undefined,
  slots: readonly { spellId: string; rank: number; kind: string }[],
): string[] {
  if (!sc) return [];
  const queues = new Map<string, string[]>();
  for (const x of slots) {
    const k = `${x.rank}${x.kind}`;
    queues.set(k, [...(queues.get(k) ?? []), x.spellId]);
  }
  return slotLayout(sc).map((slot, i) => {
    const options = preparableSpells(sc, slot);
    const q = queues.get(`${slot.rank}${slot.kind}`) ?? [];
    const want = q.shift();
    return want && options.includes(want) ? want : (sc.defaultPrepared[i] ?? options[0] ?? '');
  });
}

/** Sorts qu'un lanceur spontané connaît en plus à ce niveau. */
function newSpells(
  t: NonNullable<ReturnType<typeof tryTemplate>>,
  before: ReturnType<typeof tryTemplate>,
): string {
  const known = before?.spellcasting?.repertoire ?? [];
  const news = (t.spellcasting?.repertoire ?? []).filter((id) => !known.includes(id));
  return news.length
    ? `Nouveaux sorts : ${news.map((id) => spellById(id).name).join(', ')}.`
    : 'Un emplacement de sort de plus.';
}

/** Ce que chaque niveau apporte (Player Core, magicien). */
const LEVEL_GAINS: Readonly<Record<number, string>> = {
  4: 'Niveau 4 : un emplacement de rang 2 de plus et un don de magicien.',
  5: 'Niveau 5 : sorts de rang 3 (2 emplacements + programme), primes de caractéristiques (Dextérité, Constitution, Sagesse), Réflexes expert et un don d’ascendance.',
  6: 'Niveau 6 : un emplacement de rang 3 de plus et un don de magicien.',
  7: 'Niveau 7 : sorts de rang 4 (2 emplacements + programme), incantation experte (+2 à l’attaque et au DD des sorts) et un don général.',
  8: 'Niveau 8 : un emplacement de rang 4 de plus et un don de magicien.',
  9: 'Niveau 9 : sorts de rang 5 (2 emplacements + programme), Vigueur experte et un don d’ascendance.',
  10: 'Niveau 10 : un emplacement de rang 5 de plus, primes de caractéristiques (Intelligence +5) et un don de magicien.',
};

/** Écran de montée de niveau (4 à 10). */
export class LevelUpForm {
  readonly el: HTMLElement;
  private readonly base: HeroSpec;
  private readonly level: number;
  private readonly handlers: LevelUpHandlers;
  private classFeat: string | undefined;
  private ancestryFeat: string | undefined;
  private generalFeat: string | undefined;
  private innate: string | undefined;
  private cantrips: string[];
  private prepared: string[];
  private error = '';
  /** Combattant (Grisk, Ost) : ses cartes proposées, et celle choisie. */
  private readonly own: readonly string[];
  private trait: string | undefined;
  /** Capitaines à dons (survival/paths.ts) : un de compétence, un d'archétype, aux niveaux pairs. */
  private readonly feats: { skill: string | undefined; path: string | undefined } = {
    skill: undefined,
    path: undefined,
  };

  constructor(
    base: HeroSpec,
    level: number,
    current: readonly { spellId: string; rank: number; kind: string }[],
    handlers: LevelUpHandlers,
    own: readonly string[] = [],
  ) {
    this.base = base;
    this.own = own;
    this.level = level;
    this.handlers = handlers;
    this.cantrips = [...base.cantrips];
    if (!this.fighter) this.fixChoices();
    this.prepared = carryPrepared(tryTemplate(this.spec(), level)?.spellcasting, current);
    this.el = h('div', { class: 'gp-panel hb-panel hb-level' });
    paintPanel(this.el, handlers.road ? 'cote' : null);
    this.render();
  }

  private get fighter(): boolean {
    return !!kitById(this.base.kit)?.fighter;
  }

  private head(): HTMLElement {
    const title = `${this.base.name} passe au niveau ${this.level}`;
    return this.handlers.road
      ? paintedHead('capitaine', title)
      : h('div', { class: 'gp-head' }, h('span', { class: 'gp-title' }, title));
  }

  /** Un combattant n'a pas de sorts à préparer : il garde une de ses cartes. */
  private renderFighter(): void {
    this.el.classList.add('hp-narrow');
    const picks = [this.feats.skill, this.feats.path].filter((x): x is string => !!x);
    const t = tryTemplate(
      { ...this.base, paths: [...(this.base.paths ?? []), ...picks] },
      this.level,
    );
    const before = tryTemplate(this.base, this.level - 1);
    const missing = this.missingFighter();
    redraw(
      this.el,
      this.head(),
      h(
        'div',
        { class: 'gp-body hb-body hb-wide' },
        field(
          `Niveau ${this.level - 1} → ${this.level}`,
          statBlock(t, before, this.handlers.striking),
        ),
        this.own.length > 0
          ? field(
              'Gardez une de ses cartes',
              h(
                'div',
                { class: 'hp-choose' },
                ...this.own.flatMap((id) => {
                  const d = traitById(id);
                  if (!d) return [];
                  const chip = traitChip(d);
                  chip.classList.add('pickable');
                  chip.classList.toggle('on', this.trait === id);
                  chip.addEventListener('click', () => {
                    this.trait = id;
                    this.render();
                  });
                  return [chip];
                }),
              ),
            )
          : null,
        this.featField('skill', 'Un don de compétence'),
        this.featField(
          'path',
          (this.base.paths ?? []).some((id) => pathFeat(id)?.path)
            ? 'La suite de son archétype'
            : 'Un archétype',
        ),
        t?.spellcasting
          ? h(
              'p',
              { class: 'gp-hint' },
              t.spellcasting.spontaneous
                ? newSpells(t, before)
                : 'Ses nouveaux emplacements sont déjà remplis. Le Grimoire permet d’en changer les sorts.',
            )
          : null,
      ),
      h(
        'div',
        { class: 'gp-foot hb-foot' },
        h('span', { class: 'hb-error' }, this.error),
        button('Plus tard', () => this.handlers.cancel()),
        button(`Passer au niveau ${this.level}`, () => this.submit(), {
          primary: true,
          disabled: missing ?? false,
        }),
      ),
    );
  }

  private missingFighter(): string | null {
    if (this.own.length > 0 && !this.trait) return 'Choisissez une carte.';
    if (!this.feats.skill && pathChoices(this.base, this.level, 'skill').length > 0)
      return 'Choisissez un don de compétence.';
    if (!this.feats.path && pathChoices(this.base, this.level, 'path').length > 0)
      return 'Choisissez un don d’archétype.';
    return null;
  }

  /** Les dons proposés à ce niveau, en cartes : image, nom, archétype, effet. */
  private featField(kind: 'skill' | 'path', title: string): HTMLElement | null {
    const options = pathChoices(this.base, this.level, kind);
    if (options.length === 0) return null;
    return field(
      title,
      h(
        'div',
        { class: 'hp-choose' },
        ...options.map((f) => {
          const chip = h(
            'span',
            { class: 'hp-trait r1 pickable', title: `${f.en} · ${f.source}` },
            paint(f.icon),
            h('b', {}, f.name),
            h('small', {}, f.effect),
          );
          chip.classList.toggle('on', this.feats[kind] === f.id);
          chip.addEventListener('click', () => {
            this.feats[kind] = f.id;
            this.render();
          });
          return chip;
        }),
      ),
    );
  }

  private taken(id: string): boolean {
    const b = this.base;
    return (
      [...b.ancestryFeats, ...b.classFeats, ...b.generalFeats].includes(id) &&
      !FEATS[id]?.repeatable
    );
  }

  /** Ce que ce niveau donne : ascendance (5, 9), magicien (niveaux pairs), général (7). */
  private get gives(): { ancestry: boolean; class: boolean; general: boolean } {
    return {
      ancestry: this.level % 4 === 1,
      class: this.level % 2 === 0,
      general: this.level % 4 === 3,
    };
  }

  private classOptions(): string[] {
    const lvl = this.gives.class ? this.level : 1;
    return featChoices('class', lvl, this.base.ancestry)
      .filter((f) => !this.taken(f.id))
      .map((f) => f.id);
  }

  private ancestryOptions(): string[] {
    return featChoices('ancestry', this.level, this.base.ancestry)
      .filter(
        (f) => !this.taken(f.id) && (!f.requires || this.base.ancestryFeats.includes(f.requires)),
      )
      .map((f) => f.id);
  }

  private generalOptions(): string[] {
    return featChoices('general', this.level, this.base.ancestry)
      .filter((f) => !this.taken(f.id))
      .map((f) => f.id);
  }

  /** Choix par défaut, et ceux qu'un don d'ascendance fait apparaître ou disparaître. */
  private fixChoices(): void {
    if (this.gives.ancestry) {
      const anc = this.ancestryOptions();
      if (!this.ancestryFeat || !anc.includes(this.ancestryFeat))
        this.ancestryFeat = usefulFirst(anc);
    }
    const wantsClass =
      this.gives.class || (this.gives.ancestry && this.ancestryFeat === 'natural-ambition');
    if (wantsClass) {
      const opts = this.classOptions();
      if (!this.classFeat || !opts.includes(this.classFeat)) this.classFeat = opts[0];
    } else this.classFeat = undefined;
    if (this.gives.general || (this.gives.ancestry && this.ancestryFeat === 'general-training')) {
      const opts = this.generalOptions();
      if (!this.generalFeat || !opts.includes(this.generalFeat)) this.generalFeat = opts[0];
    } else this.generalFeat = undefined;
    const spec = this.spec();
    const newInnate = spec.ancestryFeats.includes('otherworldly-magic') && !this.base.innateCantrip;
    if (newInnate) {
      const opts = ARCANE_CANTRIPS.filter((id) => id !== spec.curriculumCantrip);
      if (!this.innate || !opts.includes(this.innate as (typeof opts)[number]))
        this.innate = opts.find((id) => !this.cantrips.includes(id)) ?? opts[0];
    } else this.innate = undefined;
    // Tours de magie : sans le tour inné, au bon nombre (Extension de tours de magie).
    const innate = this.innate ?? this.base.innateCantrip;
    const need = cantripCount(this.spec());
    let list = this.cantrips.filter((id) => id !== innate && id !== spec.curriculumCantrip);
    for (const id of ARCANE_CANTRIPS) {
      if (list.length >= need) break;
      if (id !== innate && id !== spec.curriculumCantrip && !list.includes(id)) list.push(id);
    }
    list = list.slice(0, need);
    this.cantrips = list;
  }

  /** Fiche avec les choix en cours. */
  private spec(): HeroSpec {
    const b = this.base;
    const ancestryFeats = this.ancestryFeat
      ? [...b.ancestryFeats, this.ancestryFeat]
      : b.ancestryFeats;
    const innate = b.innateCantrip ?? this.innate;
    return {
      ...b,
      ancestryFeats,
      classFeats: this.classFeat ? [...b.classFeats, this.classFeat] : b.classFeats,
      generalFeats: this.generalFeat ? [...b.generalFeats, this.generalFeat] : b.generalFeats,
      cantrips: this.cantrips,
      ...(innate ? { innateCantrip: innate } : {}),
    };
  }

  private render(): void {
    if (this.fighter) return this.renderFighter();
    const spec = this.spec();
    const t = tryTemplate(spec, this.level);
    const problem = heroSpecProblem(spec, this.level);
    const before = tryTemplate(this.base, this.level - 1);
    const rows: (HTMLElement | null)[] = [];
    if (this.gives.ancestry)
      rows.push(
        field(
          `Don d’ascendance (niveau ${this.level})`,
          pickCards(this.ancestryOptions().map(featOption), this.ancestryFeat ?? '', (v) => {
            this.ancestryFeat = v;
            this.refit();
          }),
        ),
      );
    if (this.classFeat !== undefined)
      rows.push(
        field(
          this.gives.class
            ? `Don de magicien (niveau ${this.level})`
            : 'Ambition naturelle : don de magicien de niveau 1',
          pickCards(this.classOptions().map(featOption), this.classFeat, (v) => {
            this.classFeat = v;
            this.refit();
          }),
        ),
      );
    if (this.generalFeat !== undefined)
      rows.push(
        field(
          this.gives.general
            ? `Don général (niveau ${this.level})`
            : 'Formation générale : don général',
          pickCards(this.generalOptions().map(featOption), this.generalFeat, (v) => {
            this.generalFeat = v;
            this.refit();
          }),
        ),
      );
    if (this.innate !== undefined)
      rows.push(
        field(
          'Magie d’un autre monde : tour de magie inné',
          spellPicks(
            ARCANE_CANTRIPS.filter((id) => id !== spec.curriculumCantrip),
            (id) => id === this.innate,
            (v) => {
              this.innate = v;
              this.cantrips = this.cantrips.filter((x) => x !== v);
              this.refit();
            },
          ),
        ),
      );
    if (cantripCount(spec) !== cantripCount(this.base) || this.innate !== undefined)
      rows.push(
        cantripPicker(spec, (list) => {
          this.cantrips = list;
          this.error = '';
          this.render();
        }),
      );
    const gains = LEVEL_GAINS[this.level] ?? `Niveau ${this.level}.`;
    redraw(
      this.el,
      this.head(),
      h(
        'div',
        { class: 'gp-body hb-body hb-wide' },
        field(
          `Niveau ${this.level - 1} → ${this.level}`,
          h('p', { class: 'hb-help' }, gains),
          statBlock(t, before),
        ),
        ...rows,
        t?.spellcasting
          ? field(
              'Grimoire (sorts préparés)',
              grimoire(t.spellcasting, this.prepared, (list) => {
                this.prepared = list;
                this.render();
              }),
            )
          : null,
      ),
      h(
        'div',
        { class: 'gp-foot hb-foot' },
        h('span', { class: 'hb-error' }, this.error || problem || ''),
        button('Plus tard', () => this.handlers.cancel()),
        button(`Passer au niveau ${this.level}`, () => this.submit(), {
          primary: true,
          disabled: problem ?? false,
        }),
      ),
    );
  }

  private refit(): void {
    this.fixChoices();
    const t = tryTemplate(this.spec(), this.level);
    this.prepared = fitPrepared(t?.spellcasting, this.prepared);
    this.error = '';
    this.render();
  }

  private submit(): void {
    const spec = this.spec();
    const err = this.handlers.submit({
      ...(this.classFeat ? { classFeat: this.classFeat } : {}),
      ...(this.ancestryFeat ? { ancestryFeat: this.ancestryFeat } : {}),
      ...(this.generalFeat ? { generalFeat: this.generalFeat } : {}),
      ...(spec.cantrips.join() !== this.base.cantrips.join() ? { cantrips: spec.cantrips } : {}),
      ...(this.innate ? { innateCantrip: this.innate } : {}),
      ...(this.trait ? { trait: this.trait } : {}),
      ...(this.feats.skill ? { skillFeat: this.feats.skill } : {}),
      ...(this.feats.path ? { pathFeat: this.feats.path } : {}),
      prepared: this.prepared,
    });
    if (err) {
      this.error = err;
      this.render();
    }
  }
}
