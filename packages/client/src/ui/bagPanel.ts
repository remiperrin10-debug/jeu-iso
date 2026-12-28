/**
 * Sac d'un héros, à la façon de Baldur's Gate 2 : sa figurine entourée de ce qu'il porte, la grille
 * du sac, et le détail de l'objet choisi. Un objet se glisse : sur une main pour le prendre, sur la
 * grille pour le ranger, sur le portrait d'un allié pour le donner, une rune sur une arme ou sur
 * l'armure pour la graver, une potion sur la figurine pour la boire. Les boutons du détail font la
 * même chose. En combat, les actions coûtent ce que disent les règles.
 */
import './bag.css';
import type { Creature, GameState, Intent, World } from '@jeu-iso/shared';
import {
  RUNES,
  SHIELDS,
  WEAPONS,
  armorEnergyResistances,
  armorRunesLabel,
  armorRunesOf,
  canAct,
  etchProblem,
  formatMoney,
  handsToHold,
  inMeleeReach,
  isHero,
  itemById,
  maxHpOf,
  resistEnergyChoices,
  runeById,
  templateOf,
  weaponRunesLabel,
  potionShares,
  unhealable,
  weaponRunesOf,
  wieldBlocker,
  wornById,
} from '@jeu-iso/shared';
import { artId, figureUrl, heroLook } from '../render/art.ts';
import { RUNE_COLORS, itemIconUrl, itemSpellUrl } from '../render/itemArt.ts';
import type { Session } from '../session.ts';
import type { Child } from './dom.ts';
import { paintedHead, paintPanel } from './menuFrame.ts';
import { button, h, portraitImg } from './dom.ts';
import { weaponFigures } from './weaponText.ts';

/** Emplacements d'objets portés, autour de la figurine. */
const WORN_SLOTS: readonly {
  item: string;
  /** D'autres objets pour le même emplacement : le premier possédé s'y montre. */
  or?: readonly string[];
  label: string;
  side: 'left' | 'right';
}[] = [
  { item: 'masque-demon', label: 'Visage', side: 'left' },
  { item: 'ceinture-levage', label: 'Taille', side: 'left' },
  {
    item: 'bottes-bond',
    or: ['sandales-ailees', 'bottes-bond-superieures'],
    label: 'Pieds',
    side: 'left',
  },
  { item: 'bracelets-deviation', label: 'Bras', side: 'right' },
  { item: 'bracelet-vitesse', label: 'Poignet', side: 'right' },
  { item: 'gants-guerisseur', label: 'Gants', side: 'right' },
];

/** Cases de la grille : deux rangées au moins. */
const GRID = 22;
const COLUMNS = 11;

/** Ce qu'on peut faire d'un objet, et où le glisser pour cela. */
interface BagAction {
  label: string;
  /** Emplacements (data-drop) qui déclenchent l'action. */
  drop: readonly string[];
  why: string | null;
  /** `all` : toute la pile (touche Maj), quand cela a un sens. */
  run: (all?: boolean) => void;
  /** Allié qui reçoit l'objet : un portrait au lieu d'un bouton. */
  mate?: Creature;
  /** Un choix à faire d'abord (énergie d'une rune de résistance). */
  options?: readonly { id: string; name: string }[];
  pick?: (id: string) => void;
}

interface Drag {
  itemId: string;
  x: number;
  y: number;
  ghost: HTMLElement | null;
  actions: BagAction[];
}

/** Nom d'un objet, avec les runes gravées sur l'arme ou l'armure. */
export function itemTitle(c: Creature, itemId: string): { name: string; runes: string } {
  const item = itemById(itemId);
  const runes = WEAPONS[itemId]
    ? weaponRunesLabel(weaponRunesOf(c, itemId))
    : item.kind === 'armor'
      ? armorRunesLabel(armorRunesOf(c))
      : '';
  return { name: item.name, runes };
}

/** Icône d'un objet ; le sort d'un parchemin ou d'une baguette en médaillon. */
export function itemIcon(itemId: string): HTMLElement {
  const spell = itemSpellUrl(itemId);
  return h(
    'span',
    { class: 'it-icon' },
    h('img', { src: itemIconUrl(itemId), alt: '', draggable: 'false' }),
    spell ? h('img', { class: 'spell', src: spell, alt: '', draggable: 'false' }) : null,
  );
}

/** Exemplaires que l'on peut donner d'un coup : toute la pile, sauf celui qu'on a en main. */
function spare(c: Creature, itemId: string): number {
  const n = c.inventory.find((i) => i.itemId === itemId)?.qty ?? 1;
  return Math.max(1, n - (c.held.includes(itemId) ? 1 : 0));
}

export class BagPanel {
  readonly el: HTMLElement;
  /** Prévenir la barre d'outils quand le sac s'ouvre ou se ferme de lui-même. */
  onToggle: () => void = () => {};
  private readonly session: Session;
  private readonly toast: (message: string) => void;
  private heroId: string | null = null;
  private picked: string | null = null;
  private drag: Drag | null = null;

  constructor(session: Session, toast: (message: string) => void) {
    this.session = session;
    this.toast = toast;
    this.el = h('div', { class: 'gp-panel bag hidden' });
    if (session.state.road) paintPanel(this.el, 'cote');
    this.el.addEventListener('pointerdown', (e) => this.startDrag(e));
    window.addEventListener('pointermove', (e) => this.moveDrag(e));
    window.addEventListener('pointerup', (e) => this.endDrag(e));
    window.addEventListener('pointercancel', () => this.cancelDrag());
    this.el.addEventListener('dblclick', (e) => {
      const id = this.itemAt(e.target);
      const hero = this.hero();
      if (!id || !hero) return;
      const act = this.actionsFor(hero, id).find((a) => !a.why && !a.mate && !a.options);
      act?.run();
    });
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  /** Ouvre le sac (de ce héros), ou le ferme ; dit s'il est ouvert. */
  toggle(heroId?: string): boolean {
    const open = !this.open || (!!heroId && heroId !== this.heroId);
    if (heroId && heroId !== this.heroId) {
      this.heroId = heroId;
      this.picked = null;
    }
    this.el.classList.toggle('hidden', !open);
    this.refresh();
    return open;
  }

  close(): void {
    this.cancelDrag();
    this.el.classList.add('hidden');
  }

  refresh(): void {
    if (this.open && !this.drag?.ghost) this.render();
  }

  private get state(): GameState {
    return this.session.state;
  }

  private get world(): World {
    return this.session.world;
  }

  private act(intent: Intent): void {
    const err = this.session.act(intent);
    if (err) this.toast(err);
    this.refresh();
  }

  private heroes(): Creature[] {
    return this.state.creatures.filter((c) => isHero(c));
  }

  private hero(): Creature | undefined {
    const heroes = this.heroes();
    if (!this.heroId || !heroes.some((c) => c.id === this.heroId)) {
      const active = this.state.combat?.activeId;
      this.heroId =
        heroes.find((c) => c.id === active)?.id ??
        heroes.find((c) => c.id === this.state.selectedIds[0])?.id ??
        heroes[0]?.id ??
        null;
    }
    return heroes.find((c) => c.id === this.heroId);
  }

  private inCombat(c: Creature): boolean {
    return !!this.state.combat?.order.includes(c.id);
  }

  /** Pourquoi ce héros ne peut pas utiliser ses objets maintenant (null : il peut). */
  blocker(c: Creature): string | null {
    if (c.dead) return `${c.name} est mort.`;
    if (!this.session.canControl(c.id)) return this.session.refusal(c.id);
    if (this.inCombat(c)) {
      if (this.state.combat?.activeId !== c.id) return `Ce n’est pas le tour de ${c.name}.`;
      if (!canAct(c)) return `${c.name} ne peut pas agir.`;
    }
    return null;
  }

  // ------------------------------------------------------------------------------------------
  // Ce qu'on peut faire d'un objet
  // ------------------------------------------------------------------------------------------

  private actionsFor(hero: Creature, itemId: string): BagAction[] {
    const item = itemById(itemId);
    const combat = this.inCombat(hero);
    const blocked = this.blocker(hero);
    const cost = (n: number): string => (combat ? ` ${'◆'.repeat(n)}` : '');
    const mates = this.heroes().filter(
      (c) => c.id !== hero.id && !c.dead && c.mapId === hero.mapId,
    );
    const near = (m: Creature): string | null =>
      !combat || inMeleeReach(this.world, hero, m) ? null : `${m.name} n’est pas au contact.`;
    const out: BagAction[] = [];
    if (WEAPONS[itemId] || item.light) {
      out.push(
        hero.held.includes(itemId)
          ? {
              label: `Ranger${cost(1)}`,
              drop: ['bag'],
              why: blocked,
              run: () => this.act({ type: 'stow', creatureId: hero.id, itemId }),
            }
          : {
              label: `Prendre en main${cost(1)}`,
              drop: ['hands'],
              why: blocked ?? wieldBlocker(this.world, hero, itemId),
              run: () => this.act({ type: 'wield', creatureId: hero.id, itemId }),
            },
      );
    }
    const rune = item.rune ? runeById(item.rune) : undefined;
    if (rune) {
      const when = combat ? 'Une rune se grave hors combat.' : blocked;
      if (rune.slot === 'weapon') {
        const weapons = hero.inventory
          .map((x) => x.itemId)
          .filter((id) => !!WEAPONS[id] && !WEAPONS[id]?.natural);
        for (const weaponId of weapons)
          out.push({
            label: `Graver sur ${WEAPONS[weaponId]?.name ?? weaponId}`,
            drop: [`item:${weaponId}`],
            why: when ?? etchProblem(hero, rune, weaponId),
            run: () => this.act({ type: 'etchRune', creatureId: hero.id, itemId, weaponId }),
          });
      } else {
        const energies = rune.energyChoice
          ? resistEnergyChoices().filter((e) => !armorEnergyResistances(hero).includes(e.id))
          : null;
        out.push({
          label: energies ? 'Graver : résister à…' : 'Graver sur l’armure',
          drop: ['armor'],
          why: when ?? etchProblem(hero, rune),
          run: () =>
            energies
              ? this.choose(itemId, 'Choisissez l’énergie à droite.')
              : this.act({ type: 'etchRune', creatureId: hero.id, itemId }),
          ...(energies
            ? {
                options: energies,
                pick: (energy: string) =>
                  this.act({ type: 'etchRune', creatureId: hero.id, itemId, energy }),
              }
            : {}),
        });
      }
    }
    if (item.heal || item.drink) {
      // Un effet sans soins (invisibilité…) ne se boit qu'en combat.
      const when = blocked ?? (!combat && !item.heal ? 'En combat seulement.' : null);
      const drink = (targetId: string): void =>
        this.act({ type: 'useItem', creatureId: hero.id, itemId, targetId });
      out.push({
        label: `Boire${cost(2)}`,
        drop: ['doll'],
        why: when,
        run: () => drink(hero.id),
      });
      for (const m of mates)
        if (!near(m))
          out.push({
            label: `Faire boire à ${m.name}${cost(2)}`,
            drop: [],
            why: when,
            run: () => drink(m.id),
          });
    }
    if (!item.fixed)
      for (const m of mates)
        out.push({
          label: `Donner à ${m.name}${cost(1)}`,
          drop: [`hero:${m.id}`],
          why:
            blocked ?? near(m) ?? (combat && !canAct(m) ? `${m.name} ne peut rien prendre.` : null),
          // Maj : toute la pile (hors combat ; en combat, un objet par action).
          run: (all) =>
            this.act({
              type: 'giveItem',
              creatureId: hero.id,
              itemId,
              qty: all && !combat ? spare(hero, itemId) : 1,
              targetId: m.id,
            }),
          mate: m,
        });
    return out;
  }

  private choose(itemId: string, message?: string): void {
    this.picked = itemId;
    if (message) this.toast(message);
    this.refresh();
  }

  // ------------------------------------------------------------------------------------------
  // Glisser
  // ------------------------------------------------------------------------------------------

  private itemAt(target: EventTarget | null): string | null {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-item]') : null;
    return el?.dataset['item'] ?? null;
  }

  private startDrag(e: PointerEvent): void {
    if (e.button !== 0) return;
    const itemId = this.itemAt(e.target);
    const hero = this.hero();
    if (!itemId || !hero) return;
    this.drag = { itemId, x: e.clientX, y: e.clientY, ghost: null, actions: [] };
  }

  private moveDrag(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      const hero = this.hero();
      if (!hero) return;
      d.actions = this.actionsFor(hero, d.itemId);
      d.ghost = h('div', { class: 'bag-ghost' }, itemIcon(d.itemId));
      document.body.append(d.ghost);
      this.el.classList.add('dragging');
      // Où l'objet peut aller, et où il ne peut pas.
      for (const a of d.actions)
        for (const key of a.drop)
          for (const el of this.el.querySelectorAll(`[data-drop="${key}"]`))
            el.classList.add(a.why ? 'drop-no' : 'drop-ok');
    }
    d.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    for (const el of this.el.querySelectorAll('.drop-here')) el.classList.remove('drop-here');
    this.target(e)?.el.classList.add('drop-here');
  }

  /** Emplacement sous la souris qui accepte (ou refuse) l'objet glissé, du plus précis au plus large. */
  private target(e: PointerEvent): { el: Element; action: BagAction } | null {
    let el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-drop]') ?? null;
    while (el) {
      const key = (el as HTMLElement).dataset['drop'] ?? '';
      const action = this.drag?.actions.find((a) => a.drop.includes(key));
      if (action) return { el, action };
      el = el.parentElement?.closest('[data-drop]') ?? null;
    }
    return null;
  }

  private endDrag(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    if (!d.ghost) {
      this.drag = null;
      // Simple clic : montrer l'objet.
      if (this.picked !== d.itemId) this.choose(d.itemId);
      return;
    }
    const t = this.target(e);
    this.cancelDrag();
    if (t?.action.why) this.toast(t.action.why);
    else t?.action.run(e.shiftKey);
    this.refresh();
  }

  private cancelDrag(): void {
    this.drag?.ghost?.remove();
    this.drag = null;
    this.el.classList.remove('dragging');
  }

  // ------------------------------------------------------------------------------------------
  // Dessin
  // ------------------------------------------------------------------------------------------

  private render(): void {
    const hero = this.hero();
    if (!hero) return;
    const t = templateOf(this.world, hero);
    const has = new Map(hero.inventory.map((x) => [x.itemId, x.qty]));
    const armor = hero.inventory.find((x) => itemById(x.itemId).kind === 'armor')?.itemId;
    const shield = t.shieldId;
    const worn = (x: (typeof WORN_SLOTS)[number]): string =>
      [x.item, ...(x.or ?? [])].find((id) => has.has(id)) ?? x.item;
    // Ce qui est autour de la figurine n'est plus dans la grille (sauf un deuxième exemplaire).
    const shown = [
      ...hero.held,
      ...(armor ? [armor] : []),
      ...(shield ? [shield] : []),
      ...WORN_SLOTS.map(worn).filter((id) => has.has(id)),
    ];
    const grid = hero.inventory
      .map((x) => ({ id: x.itemId, qty: x.qty - (shown.includes(x.itemId) ? 1 : 0) }))
      .filter((x) => x.qty > 0);
    if (this.picked && !has.has(this.picked)) this.picked = null;
    const picked = this.picked ?? hero.held[0] ?? grid[0]?.id ?? armor ?? null;
    const two = hero.held.find((id) => handsToHold(id) === 2 && !hero.oneHanded?.includes(id));
    const hands = [hero.held[0], shield ?? two ?? hero.held[1]];
    const cells: Child[] = grid.map((x) => this.item(hero, x.id, x.qty, picked));
    const size = Math.max(GRID, Math.ceil(grid.length / COLUMNS) * COLUMNS);
    while (cells.length < size) cells.push(h('span', { class: 'bag-cell' }));
    const side = (which: 'left' | 'right'): HTMLElement[] =>
      WORN_SLOTS.filter((x) => x.side === which).map((x) =>
        this.slot(
          x.label,
          `worn:${worn(x)}`,
          has.has(worn(x)) ? this.item(hero, worn(x), 1, picked) : null,
        ),
      );
    const figure = figureUrl(this.art(hero));
    const fighting = this.inCombat(hero);
    const road = !!this.session.state.road;
    this.el.replaceChildren(
      ...(road ? [paintedHead('riders', `Sac de ${hero.name}`)] : []),
      h(
        'div',
        { class: road ? 'bag-bar' : 'gp-head' },
        road ? null : h('span', { class: 'gp-title' }, `Sac de ${hero.name}`),
        this.party(hero),
        this.shareButton(),
        button('✕', () => this.shut(), { title: 'Fermer (Échap)' }),
      ),
      h(
        'div',
        { class: 'gp-body bag-body' },
        h(
          'div',
          { class: 'bag-doll' },
          h(
            'div',
            { class: 'bag-side' },
            this.slot('Armure', 'armor', armor ? this.item(hero, armor, 1, picked) : null),
            ...side('left'),
          ),
          h(
            'div',
            { class: 'bag-figure', 'data-drop': 'doll' },
            figure ? h('img', { src: figure, alt: '', draggable: 'false' }) : null,
            h(
              'div',
              { class: 'bag-hands' },
              ...hands.map((id, i) =>
                this.slot(
                  i === 0 ? 'Main' : shield ? 'Bouclier' : 'Autre main',
                  'hands',
                  id ? this.item(hero, id, 1, picked, i === 1 && id === hands[0]) : null,
                ),
              ),
            ),
          ),
          h('div', { class: 'bag-side' }, ...side('right')),
        ),
        h(
          'div',
          { class: 'bag-info' },
          this.stats(hero),
          picked ? this.detail(hero, picked) : h('p', { class: 'gp-hint' }, 'Sac vide.'),
        ),
        h('div', { class: 'bag-grid', 'data-drop': 'bag' }, ...cells),
      ),
      h(
        'div',
        { class: 'gp-foot' },
        h('span', {}, 'Bourse : ', h('span', { class: 'gp-money' }, formatMoney(this.state.money))),
        h(
          'span',
          { class: 'gp-hint' },
          this.blocker(hero) ??
            (fighting
              ? 'En combat : prendre, ranger ou donner ◆, boire ◆◆.'
              : 'Glissez un objet sur une main, un portrait (Maj : toute la pile), une arme (rune) ou la figurine (potion).'),
        ),
      ),
    );
  }

  /** Hors combat : partager les potions de soins entre les héros. */
  private shareButton(): HTMLElement | null {
    const team = this.heroes().filter((c) => !c.dead);
    if (this.state.combat || team.length < 2) return null;
    const gifts = potionShares(this.world, team, (id) => unhealable(this.state, id));
    return button(
      'Répartir les potions',
      () => {
        for (const g of gifts) {
          const err = this.session.act(g);
          if (err) {
            this.toast(err);
            break;
          }
        }
        this.refresh();
      },
      {
        title: 'Chacun sa part de potions et d’élixirs, le plus blessé servi d’abord.',
        disabled: gifts.length ? false : 'Rien à répartir.',
      },
    );
  }

  private shut(): void {
    this.close();
    this.onToggle();
  }

  private art(c: Creature): string {
    return artId(c, heroLook(this.state));
  }

  /** Portraits du groupe : changer de sac, ou recevoir un objet. */
  private party(hero: Creature): HTMLElement {
    return h(
      'div',
      { class: 'bag-party' },
      ...this.heroes().map((c) =>
        h(
          'button',
          {
            type: 'button',
            class: `bag-face${c.id === hero.id ? ' on' : ''}${c.dead ? ' dead' : ''}`,
            title: c.name,
            'data-drop': `hero:${c.id}`,
            onclick: () => {
              this.heroId = c.id;
              this.picked = null;
              this.render();
            },
          },
          portraitImg(this.art(c)) ?? c.name.charAt(0),
          h('span', {}, c.name),
        ),
      ),
    );
  }

  private slot(label: string, drop: string, content: HTMLElement | null): HTMLElement {
    return h(
      'div',
      { class: 'bag-slot', 'data-drop': drop },
      content ?? h('span', { class: 'bag-cell' }),
      h('span', { class: 'bag-label' }, label),
    );
  }

  private item(
    hero: Creature,
    id: string,
    qty: number,
    picked: string | null,
    again = false,
  ): HTMLElement {
    const { name, runes } = itemTitle(hero, id);
    const cut = WEAPONS[id] ? weaponRunesOf(hero, id) : null;
    const worn = itemById(id).kind === 'armor' ? armorRunesOf(hero) : null;
    const property = (cut ?? worn)?.property ?? [];
    const potency = (cut ?? worn)?.potency ?? 0;
    return h(
      'button',
      {
        type: 'button',
        class: `bag-cell bag-item${id === picked ? ' on' : ''}${again ? ' again' : ''}`,
        'data-item': id,
        'data-drop': `item:${id}`,
        title: runes ? `${name} ${runes}` : name,
        // Entrée au clavier ; la souris passe par le glisser.
        onclick: (e) => {
          if ((e as MouseEvent).detail === 0) this.choose(id);
        },
      },
      itemIcon(id),
      potency > 0 ? h('b', { class: 'plus' }, `+${potency}`) : null,
      property.length > 0
        ? h(
            'span',
            { class: 'gems' },
            ...property.map((p) =>
              h('i', { style: `background:${RUNE_COLORS[p.split(':')[0] ?? ''] ?? '#ffffff'}` }),
            ),
          )
        : null,
      qty > 1 ? h('b', { class: 'qty' }, String(qty)) : null,
    );
  }

  private stats(c: Creature): HTMLElement {
    const t = templateOf(this.world, c);
    const ac = t.ac + Math.max(0, armorRunesOf(c).potency - (t.acItemBonus ?? 0));
    const cell = (value: string, label: string): HTMLElement =>
      h('span', {}, h('b', {}, value), label);
    return h(
      'div',
      { class: 'bag-stats' },
      cell(String(ac), 'CA'),
      cell(`${c.hp}/${maxHpOf(this.world, c)}`, 'PV'),
      cell(String(c.speedFeet), 'ft'),
      t.shieldId ? cell(`${c.shieldHp}/${SHIELDS[t.shieldId]?.hp ?? 0}`, 'bouclier') : null,
    );
  }

  /** L'objet choisi : ce qu'il fait, ses runes, et ce qu'on peut en faire. */
  private detail(hero: Creature, id: string): HTMLElement {
    const item = itemById(id);
    const { name, runes } = itemTitle(hero, id);
    const w = WEAPONS[id] ? weaponFigures(this.world, hero, id) : null;
    const property = WEAPONS[id]
      ? weaponRunesOf(hero, id).property
      : item.kind === 'armor'
        ? armorRunesOf(hero).property
        : [];
    const actions = this.actionsFor(hero, id);
    const mates = actions.filter((a) => a.mate);
    const others = actions.filter((a) => !a.mate);
    const where = hero.held.includes(id)
      ? 'En main'
      : item.kind === 'armor' || item.kind === 'shield' || wornById(id)
        ? 'Porté'
        : item.kind === 'quest'
          ? 'Objet de quête'
          : 'Dans le sac';
    return h(
      'div',
      { class: 'bag-detail' },
      h(
        'div',
        { class: 'bag-name' },
        itemIcon(id),
        h(
          'div',
          {},
          h('b', {}, name),
          runes ? h('span', { class: 'fs-rune' }, runes) : null,
          h('small', {}, where),
        ),
      ),
      w
        ? h(
            'p',
            { class: 'bag-damage' },
            h('b', {}, w.dice),
            ` ${w.type}`,
            ...w.extra.map((x) => h('span', { class: 'fs-rune' }, ` ${x}`)),
            h('span', { class: 'hit' }, ` · attaque ${w.bonus}`),
          )
        : null,
      ...property.map((p) => {
        const r = RUNES[p.split(':')[0] ?? ''];
        return r ? h('p', { class: 'bag-rune' }, h('b', {}, r.name), ` : ${r.summary}`) : null;
      }),
      h('p', { class: 'desc' }, item.description),
      h(
        'div',
        { class: 'bag-acts' },
        ...others.map((a) =>
          a.options ? this.select(a) : button(a.label, () => a.run(), { disabled: a.why ?? false }),
        ),
      ),
      mates.length > 0
        ? h(
            'div',
            { class: 'bag-give' },
            h('span', {}, `Donner${this.inCombat(hero) ? ' ◆' : ''} à`),
            ...mates.map((a) =>
              h(
                'button',
                {
                  type: 'button',
                  class: 'bag-face small',
                  title: a.why ?? `${a.label} (Maj : toute la pile)`,
                  disabled: !!a.why,
                  onclick: (e: Event) => a.run((e as MouseEvent).shiftKey),
                },
                a.mate ? (portraitImg(this.art(a.mate)) ?? a.mate.name.charAt(0)) : null,
              ),
            ),
          )
        : null,
    );
  }

  private select(a: BagAction): HTMLElement {
    const el = h(
      'select',
      { disabled: !!a.why, title: a.why ?? '' },
      h('option', { value: '' }, a.label),
      ...(a.options ?? []).map((o) => h('option', { value: o.id }, o.name)),
    ) as HTMLSelectElement;
    el.addEventListener('change', () => {
      if (el.value) a.pick?.(el.value);
    });
    return el;
  }
}
