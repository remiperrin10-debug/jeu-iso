/**
 * Survie : la carte de route. Une grande fenêtre : la région peinte, sa brume, ses lieux et leurs
 * chemins à gauche ; ce que l'on sait du lieu survolé à droite, et le bouton pour y aller.
 */
import {
  DANGER_NAMES,
  ENGINES,
  EXTRAS,
  LANDS,
  LEGENDS,
  PLACES,
  PROVISIONS_MAX,
  RUMORS,
  bossById,
  cursedDef,
  destinations,
  isOpen,
  landBoss,
  placeGain,
  themeById,
  threatDef,
  SECOND_LEG,
  travelCosts,
  guardWarning,
  guardsIn,
} from '@jeu-iso/shared';
import type { GameState, PlaceKind, Region, RegionPlace, SurvivalState } from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { sound } from '../audio/engine.ts';
import { THREAT_FACES } from './campIcons.ts';
import { button, h, portraitImg, warned } from './dom.ts';

/** Icône peinte de chaque sorte de lieu (public/images/icones). */
const PLACE_ICONS: Readonly<Record<PlaceKind, string>> = {
  autel: 'pacte-dette',
  marchand: 'or',
  campement: 'ouvrage-brasero',
  forge: 'relique-enclume',
  carriere: 'pieces',
  hameau: 'porte',
  repaire: 'relique-crane',
  tour: 'relique-lanterne',
  bibliotheque: 'relique-grimoire',
  caveau: 'ouvrage-herse',
  inconnu: 'pacte-brume',
};

const NS = 'http://www.w3.org/2000/svg';
const W = 1000;
const H = 620;

function svg(
  tag: string,
  attrs: Record<string, string | number> = {},
  ...children: (SVGElement | string)[]
): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

const KEY_PATH =
  'M -7 0 a 4.5 4.5 0 1 1 0.01 0 M -2.6 -1.2 H 8 V 4 M 4.6 -1.2 V 2.6 M -7 -4.4 h 0.01';
const FLAME_PATH = 'M 0 -9 C 5 -4 6 0 5 4 C 4 8 -4 8 -5 4 C -6 0 -3 -1 -2 -4 C -1 -2 0 -2 0 -9 Z';

export interface RegionHost {
  /** Partir ; renvoie ce qui l'empêche, ou null. */
  travel: (place: number) => string | null;
  /** Fermée à la main : le reste de l'écran revient. */
  closed: () => void;
}

export class RegionPanel {
  readonly el: HTMLElement;
  private readonly session: Session;
  private readonly host: RegionHost;
  private readonly info = h('div', { class: 'rg-info' });
  /** Le bouton pour partir : toujours au même endroit, en bas. */
  private readonly foot = h('div', { class: 'rg-foot' });
  private readonly side = h('div', { class: 'rg-side' }, this.info, this.foot);
  /** « Vague 5 : boss », une fois pour toute la carte. */
  private readonly banner = h('div', { class: 'rg-banner hidden' });
  private readonly map = h('div', { class: 'rg-map' });
  /** Lieu choisi d'un clic ; le survol en montre un autre sans le perdre. */
  private picked: number | null = null;
  private key = '';
  private leaving = false;

  constructor(session: Session, host: RegionHost) {
    this.session = session;
    this.host = host;
    this.el = h(
      'div',
      { class: 'hb-backdrop rg-backdrop hidden' },
      h(
        'div',
        { class: 'gp-panel rg-panel', role: 'dialog', 'aria-label': 'Carte de route' },
        h(
          'div',
          { class: 'gp-head' },
          h('span', { class: 'gp-title' }, 'Carte de route'),
          button('Fermer', () => this.close()),
        ),
        h(
          'div',
          { class: 'rg-body' },
          h('div', { class: 'rg-left' }, this.banner, this.map),
          this.side,
        ),
      ),
    );
    this.el.addEventListener('pointerdown', (e) => {
      if (e.target === this.el) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  open(): void {
    if (this.isOpen) return;
    this.key = '';
    this.picked = null;
    this.el.classList.remove('hidden');
    sound.play('ui-page');
    this.refresh();
  }

  /** Vrai si elle était ouverte. */
  close(): boolean {
    if (!this.isOpen || this.leaving) return false;
    this.el.classList.add('hidden');
    this.host.closed();
    return true;
  }

  refresh(): void {
    if (!this.isOpen || this.leaving) return;
    const s = this.session.state;
    const run = s.survival;
    if (!run?.region || run.phase !== 'prep') {
      this.el.classList.add('hidden');
      return;
    }
    const key = `${s.rev}|${run.wave}|${run.region.at}`;
    if (key === this.key) return;
    this.key = key;
    this.draw(run.region, run);
    const wave = run.wave + 1;
    const boss = !!landBoss(run.region, 0, wave);
    this.banner.classList.toggle('hidden', !boss);
    this.banner.textContent = boss
      ? `Vague ${wave} : boss. La contrée d’où vous revenez décide duquel.`
      : '';
    this.show(this.picked);
  }

  // ------------------------------------------------------------------------------------------
  // La carte
  // ------------------------------------------------------------------------------------------

  private draw(r: Region, run: SurvivalState): void {
    const costs = travelCosts(r);
    const go = new Set(destinations(r));
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}` });
    const holes = svg('g', { filter: 'url(#rg-soft)' });
    for (const p of r.places) {
      if (p.seen === 2) holes.append(svg('circle', { cx: p.x, cy: p.y, r: 74 }));
      else if (p.seen === 1)
        holes.append(svg('circle', { cx: p.x, cy: p.y, r: 34, opacity: 0.45 }));
    }
    root.append(
      svg(
        'defs',
        {},
        svg(
          'filter',
          { id: 'rg-soft', x: '-20%', y: '-20%', width: '140%', height: '140%' },
          svg('feGaussianBlur', { stdDeviation: 17 }),
        ),
        svg(
          'mask',
          { id: 'rg-fog', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H },
          svg('rect', { width: W, height: H, fill: '#fff' }),
          holes,
        ),
        svg('clipPath', { id: 'rg-disc' }, svg('circle', { r: 19 })),
        svg('clipPath', { id: 'rg-mini' }, svg('circle', { r: 9 })),
      ),
      svg('image', {
        href: 'images/cartes/region.webp',
        width: W,
        height: H,
        preserveAspectRatio: 'xMidYMid slice',
      }),
      svg('rect', { class: 'fog', width: W, height: H, mask: 'url(#rg-fog)' }),
    );
    LANDS.forEach((land, i) => {
      const [x, y] = [
        [500, 22],
        [868, 602],
        [132, 602],
      ][i] as [number, number];
      root.append(svg('text', { class: 'land', x, y }, land.name));
    });
    for (const p of r.places)
      for (const id of p.links) {
        const q = r.places[id];
        if (!q || q.id < p.id) continue;
        if (p.seen === 0 || q.seen === 0 || (p.seen === 1 && q.seen === 1)) continue;
        const walked = !!p.state && !!q.state;
        root.append(
          svg('path', {
            class: `road${walked ? ' walked' : ''}`,
            // Un léger arc : des sentiers, pas des traits de règle.
            d: `M ${p.x} ${p.y} Q ${(p.x + q.x) / 2 + (q.y - p.y) * 0.08} ${(p.y + q.y) / 2 - (q.x - p.x) * 0.08} ${q.x} ${q.y}`,
          }),
        );
      }
    for (const p of r.places) root.append(this.spot(p, r, run, costs, go));
    const here = r.places[r.at];
    const token = svg(
      'g',
      { class: 'token' },
      svg('path', { d: 'M 0 -21 l -8 -13 a 9.5 9.5 0 1 1 16 0 Z' }),
      svg('circle', { cy: -39, r: 3.6 }),
    );
    if (here) token.style.transform = `translate(${here.x}px, ${here.y}px)`;
    root.append(token);
    // Les noms par-dessus tout : le pion ne les cache pas.
    for (const p of r.places)
      if (go.has(p.id) && p.seen === 2) {
        const y = p.y + (landBoss(r, p.land, run.wave + 1) ? 36 : 43);
        root.append(svg('text', { class: 'name', x: p.x, y }, PLACES[p.kind].name));
      }
    this.map.replaceChildren(root);
  }

  private spot(
    p: RegionPlace,
    r: Region,
    run: SurvivalState,
    costs: Map<number, number>,
    go: Set<number>,
  ): SVGElement {
    const open = isOpen(p);
    const known = p.seen === 2;
    const danger = p.threat?.danger ?? p.danger;
    const boss = known && open && landBoss(r, p.land, run.wave + 1);
    const g = svg('g', {
      class: [
        'spot',
        p.id === 0
          ? 'home'
          : p.state === 'burnt'
            ? 'burnt'
            : p.state
              ? 'been'
              : known
                ? `d${boss ? 3 : danger}`
                : 'dim',
        go.has(p.id) ? 'go' : '',
        this.picked === p.id ? 'on' : '',
      ].join(' '),
      transform: `translate(${p.x} ${p.y})`,
    });
    if (known || p.id === 0) {
      g.append(
        svg('circle', { class: 'ring', r: 22 }),
        svg('image', {
          href: `images/icones/${p.id === 0 ? 'abri' : PLACE_ICONS[p.kind]}.webp`,
          x: -19,
          y: -19,
          width: 38,
          height: 38,
          'clip-path': 'url(#rg-disc)',
        }),
      );
      if (p.state === 'burnt')
        g.append(svg('path', { class: 'cross', d: 'M -12 -12 L 12 12 M 12 -12 L -12 12' }));
      if (open && !boss)
        for (let i = 0; i < danger; i++)
          g.append(svg('circle', { class: 'pip', cx: (i - (danger - 1) / 2) * 9, cy: 27, r: 3.4 }));
    } else if (p.seen === 1)
      g.append(svg('circle', { class: 'ring', r: 13 }), svg('text', { class: 'ask', y: 1 }, '?'));
    else g.append(svg('circle', { class: 'far', r: 4 }));
    // Un fragment se voit toujours ; le reste, en vue seulement.
    if (p.extra && open && (known || p.extra === 'fragment')) {
      const at = known ? 'translate(19 -17)' : 'translate(0 -20)';
      const badge = svg('g', { class: `extra ${p.extra}`, transform: at });
      badge.append(svg('circle', { r: 10 }));
      if (p.extra === 'cle') badge.append(svg('path', { d: KEY_PATH, transform: 'scale(0.8)' }));
      else
        badge.append(
          svg('image', {
            href: `images/icones/${p.extra === 'fragment' ? 'relique-gemme' : 'sac'}.webp`,
            x: -9,
            y: -9,
            width: 18,
            height: 18,
            'clip-path': 'url(#rg-mini)',
          }),
        );
      g.append(badge);
    }
    // La fumée se voit de loin : un incendie annoncé se montre même dans la brume.
    if (p.doomed && open)
      g.append(
        svg(
          'g',
          { class: 'flame', transform: known ? 'translate(-19 -17)' : 'translate(-14 -10)' },
          svg('path', { d: FLAME_PATH }),
        ),
      );
    const cost = costs.get(p.id);
    if (cost) {
      g.append(
        svg(
          'g',
          { class: `cost${go.has(p.id) ? '' : ' dear'}`, transform: 'translate(20 16)' },
          svg('circle', { r: 9 }),
          svg('text', { y: 1 }, String(cost)),
        ),
      );
    }
    if (p.seen > 0 || p.extra === 'fragment' || p.doomed) {
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', known ? PLACES[p.kind].name : 'Lieu dans la brume');
      const pick = (): void => {
        this.picked = p.id;
        for (const x of this.map.querySelectorAll('.spot.on')) x.classList.remove('on');
        g.classList.add('on');
        this.show(p.id);
      };
      g.addEventListener('mouseenter', () => this.show(p.id));
      g.addEventListener('mouseleave', () => this.show(this.picked));
      g.addEventListener('focus', () => this.show(p.id));
      g.addEventListener('click', pick);
      g.addEventListener('dblclick', () => this.leave(p.id));
      g.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (this.picked === p.id) this.leave(p.id);
        else pick();
      });
    }
    return g;
  }

  // ------------------------------------------------------------------------------------------
  // Ce que l'on sait
  // ------------------------------------------------------------------------------------------

  private show(id: number | null): void {
    const s = this.session.state;
    const run = s.survival;
    const r = run?.region;
    if (!run || !r) return;
    const p = id === null ? undefined : r.places[id];
    const place = p && p.id !== 0 ? p : null;
    this.info.replaceChildren(
      this.stores(r, run),
      ...(place ? this.details(s, run, r, place) : this.legend(r, run)),
    );
    this.foot.replaceChildren(...this.leaveRow(r, place));
  }

  private stores(r: Region, run: SurvivalState): HTMLElement {
    const legend = LEGENDS[r.treasure];
    const won = run.legends?.includes(r.treasure) && r.fragments >= 3;
    const stat = (label: string, value: string, title: string): HTMLElement =>
      h('span', { class: 'stat', title }, label, h('b', {}, value));
    return h(
      'div',
      { class: 'rg-stores' },
      h(
        'div',
        { class: 'stats' },
        stat(
          'Provisions',
          `${r.provisions}/${PROVISIONS_MAX}`,
          'Une de plus par vague. Le premier pas d’une sortie est gratuit.',
        ),
        stat('Clés', String(r.keys), 'Pour les caveaux scellés.'),
        stat('Fragments', `${Math.min(3, r.fragments)}/3`, 'Un par contrée.'),
      ),
      h(
        'p',
        { class: 'treasure' },
        h('b', {}, legend.name),
        won ? ' (à vous) : ' : ', avec les trois fragments : ',
        legend.effect,
      ),
    );
  }

  /** Rien de choisi : les trois contrées, leurs ennemis et leur prochain boss. */
  private legend(r: Region, run: SurvivalState): HTMLElement[] {
    const next = r.bosses.find((b) => b.wave > run.wave);
    return [
      h(
        'p',
        { class: 'gp-hint' },
        r.legs === 0
          ? 'Choisissez un lieu : il décide de la prochaine vague. Un événement vous attend en chemin.'
          : r.legs === 1
            ? 'Vous pouvez pousser jusqu’à un second lieu : deux provisions par pas, et la vague devient la sienne.'
            : 'Sortie terminée : la vague vous attend.',
      ),
      ...LANDS.map((land, i) => {
        const boss = bossById(next?.ids[i]);
        return h(
          'div',
          { class: 'rg-land' },
          boss ? portraitImg(boss.templateId) : null,
          h(
            'span',
            {},
            h('b', {}, land.name),
            h('span', { class: 'desc' }, `Surtout ${land.foes}.`),
            boss
              ? h(
                  'span',
                  { class: 'desc' },
                  `Vague ${next?.wave ?? ''} si vous en revenez : `,
                  h('i', {}, boss.name),
                )
              : null,
          ),
        );
      }),
      h(
        'p',
        { class: 'gp-hint' },
        'Une flamme : l’ennemi y mettra le feu après la prochaine vague.',
      ),
    ];
  }

  private details(s: GameState, run: SurvivalState, r: Region, p: RegionPlace): HTMLElement[] {
    const known = p.seen === 2;
    const land = LANDS[p.land];
    const wave = run.wave + 1;
    const out: (HTMLElement | null)[] = [
      h('h3', {}, known ? PLACES[p.kind].name : 'Dans la brume'),
      h('p', { class: 'gp-sub' }, land.name),
    ];
    if (p.state)
      return [
        ...out.filter((x) => x !== null),
        h(
          'p',
          { class: 'gp-hint' },
          p.state === 'burnt'
            ? 'Il n’en reste que des cendres.'
            : 'Déjà visité. On peut y repasser, pour une provision.',
        ),
      ];
    out.push(
      h('p', { class: 'gain' }, known ? placeGain(s, p.kind) : RUMORS[PLACES[p.kind].rumor]),
    );
    if (p.extra && (known || p.extra === 'fragment'))
      out.push(h('p', { class: 'find' }, `Sur place : ${EXTRAS[p.extra].toLowerCase()}.`));
    if (p.doomed)
      out.push(h('p', { class: 'loss' }, 'L’ennemi y mettra le feu après la prochaine vague.'));
    if (known) out.push(this.menace(s, r, p, wave));
    return out.filter((x) => x !== null);
  }

  /** Le bas du panneau : partir, ou ce qui l'empêche ; et ce que coûterait un second lieu. */
  private leaveRow(r: Region, p: RegionPlace | null): HTMLElement[] {
    const cost = p ? travelCosts(r).get(p.id) : undefined;
    const why = !p
      ? 'Choisissez un lieu sur la carte.'
      : p.state
        ? 'Lieu déjà vu.'
        : cost === undefined
          ? r.legs >= 2
            ? 'Sortie terminée.'
            : 'Trop loin : il faut d’abord visiter un lieu voisin.'
          : cost > r.provisions
            ? `Il vous manque ${cost - r.provisions} provision${cost - r.provisions > 1 ? 's' : ''}.`
            : null;
    const second =
      r.legs === 0
        ? `Second lieu, le même jour : ${SECOND_LEG} provisions par pas (vous en avez ${r.provisions}).`
        : r.legs === 1
          ? 'Second lieu : la vague deviendra la sienne.'
          : '';
    return [
      button(
        cost ? `Y aller · ${cost} provision${cost > 1 ? 's' : ''}` : 'Y aller',
        () => (p ? this.leave(p.id) : undefined),
        { primary: true, disabled: why ?? false },
      ),
      h('p', { class: why && p ? 'loss' : 'gp-hint' }, why ?? second),
      ...(why && second ? [h('p', { class: 'gp-hint' }, second)] : []),
    ];
  }

  /** La vague qui suivrait cette visite. */
  private menace(s: GameState, r: Region, p: RegionPlace, wave: number): HTMLElement {
    const boss = bossById(landBoss(r, p.land, wave));
    if (boss)
      return h(
        'div',
        { class: 'rg-menace d3' },
        portraitImg(boss.templateId),
        h(
          'span',
          {},
          h('span', { class: 'kind' }, `Vague ${wave} : boss`),
          h('b', {}, boss.name),
          h('span', { class: 'desc' }, boss.summary),
        ),
      );
    const t = p.threat;
    if (!t) return h('span', {});
    const theme = themeById(t.themeId);
    const engines = cursedDef(s, wave, threatDef(wave, t)).engines ?? [];
    return h(
      'div',
      { class: `rg-menace d${t.danger}` },
      portraitImg(THREAT_FACES[t.themeId] ?? ''),
      h(
        'span',
        {},
        h('span', { class: 'kind' }, `Vague ${wave} : ${DANGER_NAMES[t.danger].toLowerCase()}`),
        h('b', {}, theme?.name ?? t.themeId),
        h('span', { class: 'desc' }, theme?.foes ?? ''),
        engines.length
          ? h(
              'span',
              { class: 'desc' },
              `Siège : ${engines.map((e) => ENGINES[e].name).join(', ')}`,
            )
          : null,
        h(
          'span',
          { class: 'gain' },
          t.bonus ? `Prime : ${t.bonus.label}` : 'Pas de prime, moitié moins d’or',
        ),
        t.bonus?.kind === 'relic' ? h('span', { class: 'desc' }, t.bonus.description) : null,
        warned(guardWarning(s, guardsIn(t.bonus))).note,
      ),
    );
  }

  /** Le pion marche jusqu'au lieu, puis la sortie commence. */
  private leave(id: number): void {
    const r = this.session.state.survival?.region;
    const p = r?.places[id];
    if (!r || !p || this.leaving || !destinations(r).includes(id)) return;
    this.leaving = true;
    sound.play('ui-page');
    const token = this.map.querySelector<SVGElement>('.token');
    if (token) token.style.transform = `translate(${p.x}px, ${p.y}px)`;
    window.setTimeout(() => {
      this.leaving = false;
      this.picked = null;
      if (this.host.travel(id) === null) this.el.classList.add('hidden');
      this.refresh();
    }, 750);
  }
}
