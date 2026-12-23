/**
 * Lot 5 : panneaux de jeu en HTML par-dessus la carte : conversation (et boutique), sac des
 * héros, fouille d'un coffre ou d'un tas de butin, journal des quêtes. Ils lisent l'état de la
 * session et n'agissent que par des intentions (comme le reste du client).
 * Raccourcis : I (sac), L (journal), 1 à 9 (répliques), Échap (fermer).
 */
import './panels.css';
import type Phaser from 'phaser';
import type { Creature, GameState, Intent, ItemStack } from '@jeu-iso/shared';
import {
  QUESTS,
  canAct,
  formatMoney,
  isHero,
  inMeleeReach,
  itemById,
  nextTo,
  npcDef,
  sellPrice,
  WEAPONS,
  armorEnergyResistances,
  etchProblem,
  resistEnergyChoices,
  runeById,
} from '@jeu-iso/shared';
import { portraitUrl } from '../render/art.ts';
import type { Session } from '../session.ts';
import { ESCAPE, onEscape } from './escape.ts';

export type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | boolean | ((e: Event) => void) | undefined>;

export function h(tag: string, attrs: Attrs = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

/** Habillage : portrait peint d'un personnage (rien si l'image n'existe pas). */
export function portraitImg(id: string): HTMLElement | null {
  const src = portraitUrl(id);
  return src ? h('img', { class: 'gp-portrait', src, alt: '' }) : null;
}

export function button(
  label: string,
  onClick: () => void,
  opts: { primary?: boolean; disabled?: string | false; title?: string } = {},
): HTMLElement {
  return h(
    'button',
    {
      type: 'button',
      class: opts.primary ? 'gp-btn primary' : 'gp-btn',
      disabled: !!opts.disabled,
      title: opts.disabled || opts.title,
      onclick: onClick,
    },
    label,
  );
}

const DIGITS: Record<string, number> = {};
for (let i = 1; i <= 9; i++) {
  DIGITS[`Digit${i}`] = i;
  DIGITS[`Numpad${i}`] = i;
}

export class GamePanels {
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private readonly dialogue: HTMLElement;
  private readonly inventory: HTMLElement;
  private readonly loot: HTMLElement;
  private readonly quests: HTMLElement;
  private readonly bagButton: HTMLElement;
  private readonly questButton: HTMLElement;
  private readonly toolbar: HTMLElement;
  private invHero: string | null = null;
  private lootBox: { containerId: string; heroId: string } | null = null;
  private shownLines = 0;
  private dialogueNpc = '';

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.game = game;
    this.bagButton = button('Sac (I)', () => this.toggleInventory(), {
      title: 'Objets, armes en main, potions, bourse du groupe',
    });
    this.questButton = button('Quêtes (L)', () => this.toggleQuests(), {
      title: 'Journal des quêtes',
    });
    // Pas de quêtes en survie.
    if (session.state.survival) this.questButton.classList.add('hidden');
    const toolbar = h('div', { class: 'gp-toolbar' }, this.bagButton, this.questButton);
    this.toolbar = toolbar;
    this.dialogue = h('div', { class: 'gp-panel gp-dialogue hidden' });
    this.inventory = h('div', { class: 'gp-panel gp-inventory hidden' });
    this.loot = h('div', { class: 'gp-panel gp-loot hidden' });
    this.quests = h('div', { class: 'gp-panel gp-quests hidden' });
    document.body.append(toolbar, this.dialogue, this.inventory, this.loot, this.quests);
    session.subscribe(() => this.refresh());
    session.onMembers(() => this.refresh());
    window.addEventListener('keydown', (e) => this.onKey(e));
    onEscape(ESCAPE.bag, () => this.closeAll());
    this.refresh();
  }

  /** Échap : sac, quêtes et fouille ; dit s'il y avait quelque chose à fermer. */
  private closeAll(): boolean {
    const open =
      !!this.lootBox || [this.inventory, this.quests].some((x) => !x.classList.contains('hidden'));
    this.inventory.classList.add('hidden');
    this.quests.classList.add('hidden');
    this.closeLoot();
    this.refreshButtons();
    return open;
  }

  private get state(): GameState {
    return this.session.state;
  }

  /** Lot 6 : bouton supplémentaire dans la barre d'outils (Sauvegardes). */
  addTool(el: HTMLElement): void {
    this.toolbar.append(el);
  }

  private creature(id: string): Creature | undefined {
    return this.state.creatures.find((c) => c.id === id);
  }

  private toast(message: string, kind: 'error' | 'info' = 'error'): void {
    this.game.events.emit('toast', message, kind);
  }

  private act(intents: Intent[]): void {
    const r = this.session.dispatch(intents);
    if (r.rejected[0]) this.toast(r.rejected[0]);
  }

  private onKey(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.code === 'KeyI') this.toggleInventory();
    else if (e.code === 'KeyL' && !this.state.survival) this.toggleQuests();
    else if (DIGITS[e.code] !== undefined && this.choosesReplies()) {
      const d = this.state.dialogue;
      const choice = d?.choices[(DIGITS[e.code] ?? 0) - 1];
      if (d && choice) {
        e.preventDefault();
        this.act([{ type: 'dialogueChoose', creatureId: d.speakerId, index: choice.index }]);
      }
    }
  }

  /** Ce joueur choisit-il les répliques de la conversation en cours ? */
  private choosesReplies(): boolean {
    return this.session.canChooseDialogue();
  }

  refresh(): void {
    this.renderDialogue();
    if (!this.inventory.classList.contains('hidden')) this.renderInventory();
    if (this.lootBox) this.renderLoot();
    if (!this.quests.classList.contains('hidden')) this.renderQuests();
    // Les chiffres servent aux répliques tant qu'on mène une conversation.
    this.game.registry.set(
      'dialogueKeys',
      !!this.state.dialogue && this.choosesReplies() && this.state.dialogue.choices.length > 0,
    );
    this.refreshButtons();
  }

  private refreshButtons(): void {
    this.bagButton.classList.toggle('on', !this.inventory.classList.contains('hidden'));
    this.questButton.classList.toggle('on', !this.quests.classList.contains('hidden'));
  }

  // ---------------------------------------------------------------- conversation

  private renderDialogue(): void {
    const d = this.state.dialogue;
    if (!d) {
      this.dialogue.classList.add('hidden');
      this.shownLines = 0;
      this.dialogueNpc = '';
      return;
    }
    const npc = npcDef(d.npcId);
    const speaker = this.creature(d.speakerId);
    const mine = this.choosesReplies();
    const who = this.session.online
      ? mine
        ? `${speaker?.name ?? ''} parle (tu choisis)`
        : `${speaker?.name ?? ''} parle — ${this.session.talkerName() ?? 'un autre joueur'} choisit`
      : `${speaker?.name ?? ''} parle`;
    const lines = h(
      'div',
      { class: 'gp-lines' },
      ...d.lines.map((l) => {
        if (l.kind === 'pnj')
          return h('div', { class: 'gp-line' }, h('b', {}, `${npc.name} : `), l.text);
        if (l.kind === 'heros')
          return h(
            'div',
            { class: 'gp-line heros' },
            h('b', {}, `${speaker?.name ?? ''} : `),
            l.text,
          );
        return h('div', { class: `gp-line ${l.kind}` }, l.text);
      }),
    );
    const body = h('div', { class: 'gp-body' }, lines);
    const choices = h(
      'div',
      { class: 'gp-choices' },
      ...d.choices.map((c, i) =>
        h(
          'button',
          {
            type: 'button',
            class: 'gp-choice',
            disabled: !mine,
            onclick: () =>
              this.act([{ type: 'dialogueChoose', creatureId: d.speakerId, index: c.index }]),
          },
          h('span', { class: 'num' }, `${i + 1}.`),
          c.text,
        ),
      ),
      d.ended ? h('div', { class: 'gp-hint' }, 'Fin de la conversation.') : null,
    );
    const leave = button(
      'Partir',
      () => this.act([{ type: 'dialogueEnd', creatureId: d.speakerId }]),
      {
        primary: d.ended,
        disabled: mine ? false : 'C’est un autre joueur qui mène la conversation',
      },
    );
    this.dialogue.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        portraitImg(npc.id),
        h('span', { class: 'gp-title' }, npc.name),
        h('span', { class: 'gp-sub' }, `${npc.summary} · ${who}`),
        leave,
      ),
      body,
      ...(d.shop ? [this.renderShop(d.speakerId, d.npcId, mine)] : []),
      choices,
    );
    this.dialogue.classList.remove('hidden');
    // Fait défiler jusqu'aux nouvelles lignes.
    if (this.dialogueNpc !== d.npcId || d.lines.length !== this.shownLines) {
      body.scrollTop = body.scrollHeight;
      this.dialogueNpc = d.npcId;
      this.shownLines = d.lines.length;
    } else body.scrollTop = body.scrollHeight;
  }

  private renderShop(speakerId: string, npcId: string, mine: boolean): HTMLElement {
    const npc = this.state.npcs.find((n) => n.id === npcId);
    const speaker = this.creature(speakerId);
    const money = this.state.money;
    const stockRows = (npc?.stock ?? []).map((s) => {
      const item = itemById(s.itemId);
      return h(
        'tr',
        {},
        h('td', {}, item.name, h('div', { class: 'desc' }, item.description)),
        h('td', { class: 'qty' }, `×${s.qty}`),
        h(
          'td',
          { class: 'acts' },
          button(
            `Acheter ${formatMoney(item.price)}`,
            () => this.act([{ type: 'buy', creatureId: speakerId, itemId: s.itemId, qty: 1 }]),
            {
              disabled: !mine
                ? 'C’est un autre joueur qui mène la conversation'
                : money < item.price
                  ? 'Pas assez d’argent'
                  : false,
            },
          ),
        ),
      );
    });
    const sellRows = (speaker?.inventory ?? [])
      .filter((s) => !itemById(s.itemId).fixed)
      .map((s) => {
        const item = itemById(s.itemId);
        const price = sellPrice(item);
        return h(
          'tr',
          {},
          h('td', {}, item.name),
          h('td', { class: 'qty' }, `×${s.qty}`),
          h(
            'td',
            { class: 'acts' },
            button(
              price > 0 ? `Vendre ${formatMoney(price)}` : 'Invendable',
              () => this.act([{ type: 'sell', creatureId: speakerId, itemId: s.itemId, qty: 1 }]),
              {
                disabled: !mine
                  ? 'C’est un autre joueur qui mène la conversation'
                  : price <= 0
                    ? `${npcDef(npcId).name} n’achète pas cet objet`
                    : false,
              },
            ),
          ),
        );
      });
    return h(
      'div',
      { class: 'gp-shop' },
      h(
        'div',
        {},
        h('h3', {}, `${npcDef(npcId).name} vend`),
        h('table', { class: 'gp-items' }, ...stockRows),
      ),
      h(
        'div',
        {},
        h(
          'h3',
          {},
          `Sac de ${speaker?.name ?? ''} · bourse `,
          h('span', { class: 'gp-money' }, formatMoney(money)),
        ),
        sellRows.length
          ? h('table', { class: 'gp-items' }, ...sellRows)
          : h(
              'div',
              { class: 'gp-hint' },
              'Rien à vendre. Donnez des objets à ce héros depuis le sac (I).',
            ),
      ),
    );
  }

  // ---------------------------------------------------------------- sac

  toggleInventory(heroId?: string): void {
    const open = this.inventory.classList.contains('hidden') || (heroId && heroId !== this.invHero);
    if (heroId) this.invHero = heroId;
    this.inventory.classList.toggle('hidden', !open);
    if (open) {
      this.quests.classList.add('hidden');
      this.renderInventory();
    }
    this.refreshButtons();
  }

  private heroes(): Creature[] {
    return this.state.creatures.filter((c) => isHero(c));
  }

  /** Pourquoi ce héros ne peut pas utiliser ses objets maintenant (null : il peut). */
  private bagBlocker(c: Creature): string | null {
    if (c.dead) return `${c.name} est mort.`;
    if (!this.session.canControl(c.id)) return this.session.refusal(c.id);
    const combat = this.state.combat;
    if (combat && combat.order.includes(c.id)) {
      if (combat.activeId !== c.id) return `Ce n’est pas le tour de ${c.name}.`;
      if (!canAct(c)) return `${c.name} ne peut pas agir.`;
    }
    return null;
  }

  private renderInventory(): void {
    const heroes = this.heroes();
    const selected = this.state.selectedIds[0];
    if (!this.invHero || !heroes.some((c) => c.id === this.invHero))
      this.invHero =
        this.state.combat?.activeId && heroes.some((c) => c.id === this.state.combat?.activeId)
          ? this.state.combat.activeId
          : (selected ?? heroes[0]?.id ?? null);
    const hero = heroes.find((c) => c.id === this.invHero);
    if (!hero) return;
    const combat = !!this.state.combat && this.state.combat.order.includes(hero.id);
    const blocker = this.bagBlocker(hero);
    const tabs = h(
      'div',
      { class: 'gp-heroes' },
      ...heroes.map((c) =>
        h(
          'button',
          {
            type: 'button',
            class: c.id === hero.id ? 'gp-btn on' : 'gp-btn',
            onclick: () => {
              this.invHero = c.id;
              this.renderInventory();
            },
          },
          c.name,
        ),
      ),
    );
    const mates = heroes.filter((c) => c.id !== hero.id && !c.dead && c.mapId === hero.mapId);
    const rows = hero.inventory.map((s) => this.itemRow(hero, s, mates, combat, blocker));
    this.inventory.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, `Sac de ${hero.name}`),
        h(
          'span',
          { class: 'gp-sub' },
          combat
            ? 'En combat : prendre une arme 1 action, donner 1 action (au contact), potion 2 actions'
            : 'Hors combat, tout est gratuit',
        ),
        button('Fermer', () => this.toggleInventory()),
      ),
      tabs,
      h(
        'div',
        { class: 'gp-body' },
        blocker ? h('div', { class: 'gp-hint' }, blocker) : null,
        rows.length
          ? h('table', { class: 'gp-items' }, ...rows)
          : h('div', { class: 'gp-hint' }, 'Sac vide.'),
      ),
      h(
        'div',
        { class: 'gp-foot' },
        h(
          'span',
          {},
          'Bourse du groupe : ',
          h('span', { class: 'gp-money' }, formatMoney(this.state.money)),
        ),
      ),
    );
  }

  private itemRow(
    hero: Creature,
    s: ItemStack,
    mates: Creature[],
    combat: boolean,
    blocker: string | null,
  ): HTMLElement {
    const item = itemById(s.itemId);
    const held = hero.held.includes(s.itemId);
    const acts: HTMLElement[] = [];
    const cost = (n: number): string => (combat ? ` ${'◆'.repeat(n)}` : '');
    if (item.kind === 'weapon' || item.light) {
      acts.push(
        held
          ? button(
              `Ranger${cost(1)}`,
              () => this.act([{ type: 'stow', creatureId: hero.id, itemId: s.itemId }]),
              {
                disabled: blocker ?? false,
              },
            )
          : button(
              `Prendre en main${cost(1)}`,
              () => this.act([{ type: 'wield', creatureId: hero.id, itemId: s.itemId }]),
              { disabled: blocker ?? false },
            ),
      );
    }
    // Lot 10, étape 3 : graver une rune (hors combat).
    const rune = item.rune ? runeById(item.rune) : undefined;
    if (rune) {
      const why = combat ? 'Hors combat seulement' : blocker;
      if (rune.slot === 'weapon') {
        const weapons = [
          ...new Set([...hero.held, ...hero.inventory.map((st) => st.itemId)]),
        ].filter((id) => !!WEAPONS[id] && !WEAPONS[id]?.natural);
        const ok = weapons.filter((id) => !etchProblem(hero, rune, id));
        acts.push(
          this.choice(
            'Graver sur…',
            ok.map((id) => ({ id, name: WEAPONS[id]?.name ?? id })),
            !!why || ok.length === 0,
            (id) =>
              this.act([{ type: 'etchRune', creatureId: hero.id, itemId: s.itemId, weaponId: id }]),
          ),
        );
      } else if (rune.energyChoice) {
        acts.push(
          this.choice(
            'Graver : résister à…',
            resistEnergyChoices().filter((e) => !armorEnergyResistances(hero).includes(e.id)),
            !!why || !!etchProblem(hero, rune),
            (energy) =>
              this.act([{ type: 'etchRune', creatureId: hero.id, itemId: s.itemId, energy }]),
          ),
        );
      } else {
        const problem = etchProblem(hero, rune);
        acts.push(
          button(
            'Graver sur l’armure',
            () => this.act([{ type: 'etchRune', creatureId: hero.id, itemId: s.itemId }]),
            { disabled: why ?? problem ?? false },
          ),
        );
      }
    }
    if (item.heal || item.drink) {
      // Lot 10, étape 3 : un effet sans soins (invisibilité…) ne se boit qu'en combat.
      const drinkBlocker = blocker ?? (!combat && !item.heal ? 'En combat seulement' : null);
      acts.push(
        button(
          `Boire${cost(2)}`,
          () =>
            this.act([
              { type: 'useItem', creatureId: hero.id, itemId: s.itemId, targetId: hero.id },
            ]),
          { disabled: drinkBlocker ?? false },
        ),
      );
      const targets = mates.filter((m) => !combat || inMeleeReach(this.session.world, hero, m));
      if (targets.length > 0)
        acts.push(
          this.picker(`Faire boire à…`, targets, !!drinkBlocker, (id) =>
            this.act([{ type: 'useItem', creatureId: hero.id, itemId: s.itemId, targetId: id }]),
          ),
        );
    }
    if (!item.fixed) {
      const targets = mates.filter(
        (m) => !combat || (inMeleeReach(this.session.world, hero, m) && canAct(m)),
      );
      if (targets.length > 0)
        acts.push(
          this.picker(`Donner${combat ? ' ◆' : ''} à…`, targets, !!blocker, (id) =>
            this.act([
              { type: 'giveItem', creatureId: hero.id, itemId: s.itemId, qty: 1, targetId: id },
            ]),
          ),
        );
    }
    const tags: HTMLElement[] = [];
    if (held) tags.push(h('span', { class: 'tag' }, 'en main'));
    if (item.fixed) tags.push(h('span', { class: 'tag worn' }, 'porté'));
    if (item.kind === 'quest') tags.push(h('span', { class: 'tag' }, 'quête'));
    return h(
      'tr',
      {},
      h('td', {}, item.name, ...tags, h('div', { class: 'desc' }, item.description)),
      h('td', { class: 'qty' }, s.qty > 1 ? `×${s.qty}` : ''),
      h('td', { class: 'acts' }, ...acts),
    );
  }

  /** Menu déroulant « Donner à… » : choisir un héros déclenche l'action. */
  /** Lot 10, étape 3 : liste déroulante de choix (arme à graver, énergie). */
  private choice(
    label: string,
    options: { id: string; name: string }[],
    disabled: boolean,
    pick: (id: string) => void,
  ): HTMLElement {
    const sel = h(
      'select',
      { disabled },
      h('option', { value: '' }, label),
      ...options.map((o) => h('option', { value: o.id }, o.name)),
    ) as HTMLSelectElement;
    sel.addEventListener('change', () => {
      const id = sel.value;
      sel.value = '';
      if (id) pick(id);
    });
    return sel;
  }

  private picker(
    label: string,
    targets: Creature[],
    disabled: boolean,
    pick: (id: string) => void,
  ): HTMLElement {
    const sel = h(
      'select',
      { disabled },
      h('option', { value: '' }, label),
      ...targets.map((t) => h('option', { value: t.id }, t.name)),
    ) as HTMLSelectElement;
    sel.addEventListener('change', () => {
      const id = sel.value;
      sel.value = '';
      if (id) pick(id);
    });
    return sel;
  }

  // ---------------------------------------------------------------- fouille

  openLoot(containerId: string, heroId: string): void {
    this.lootBox = { containerId, heroId };
    this.quests.classList.add('hidden');
    this.renderLoot();
    this.refreshButtons();
  }

  private closeLoot(): void {
    this.lootBox = null;
    this.loot.classList.add('hidden');
  }

  private renderLoot(): void {
    const sel = this.lootBox;
    const box = sel ? this.state.containers.find((c) => c.id === sel.containerId) : undefined;
    const hero = sel ? this.creature(sel.heroId) : undefined;
    if (!sel || !box || !hero || this.state.combat) {
      this.closeLoot();
      return;
    }
    const near = nextTo(hero, box);
    const blocker = !near ? `${hero.name} s’approche…` : this.bagBlocker(hero);
    const take = (itemIds: string[] | null, money: boolean): void =>
      this.act([{ type: 'takeItems', creatureId: hero.id, containerId: box.id, itemIds, money }]);
    const rows = box.items.map((s) => {
      const item = itemById(s.itemId);
      return h(
        'tr',
        {},
        h('td', {}, item.name, item.kind === 'quest' ? h('span', { class: 'tag' }, 'quête') : null),
        h('td', { class: 'qty' }, s.qty > 1 ? `×${s.qty}` : ''),
        h(
          'td',
          { class: 'acts' },
          button('Prendre', () => take([s.itemId], false), { disabled: blocker ?? false }),
        ),
      );
    });
    if (box.money > 0)
      rows.push(
        h(
          'tr',
          {},
          h('td', {}, h('span', { class: 'gp-money' }, formatMoney(box.money))),
          h('td', { class: 'qty' }, ''),
          h(
            'td',
            { class: 'acts' },
            button('Prendre', () => take([], true), { disabled: blocker ?? false }),
          ),
        ),
      );
    const empty = rows.length === 0;
    this.loot.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, box.name),
        h('span', { class: 'gp-sub' }, `Fouillé par ${hero.name}`),
        button('Fermer', () => {
          this.closeLoot();
          this.refreshButtons();
        }),
      ),
      h(
        'div',
        { class: 'gp-body' },
        blocker ? h('div', { class: 'gp-hint' }, blocker) : null,
        empty
          ? h('div', { class: 'gp-hint' }, 'Vide.')
          : h('table', { class: 'gp-items' }, ...rows),
      ),
      h(
        'div',
        { class: 'gp-foot' },
        button('Tout prendre', () => take(null, true), {
          primary: true,
          disabled: empty ? 'Rien à prendre' : (blocker ?? false),
        }),
        h('span', { class: 'gp-hint' }, 'L’or va dans la bourse commune du groupe.'),
      ),
    );
    this.loot.classList.remove('hidden');
  }

  // ---------------------------------------------------------------- journal

  toggleQuests(): void {
    const open = this.quests.classList.contains('hidden');
    this.quests.classList.toggle('hidden', !open);
    if (open) {
      this.closeLoot();
      this.renderQuests();
    }
    this.refreshButtons();
  }

  private renderQuests(): void {
    const order = { active: 0, reussie: 1, echouee: 2 } as const;
    const entries = Object.entries(this.state.quests)
      .map(([id, st]) => ({ def: QUESTS[id], st }))
      .filter((e): e is { def: NonNullable<typeof e.def>; st: typeof e.st } => !!e.def)
      .sort((a, b) => order[a.st.status] - order[b.st.status]);
    const label = { active: 'En cours', reussie: 'Réussie', echouee: 'Échouée' } as const;
    this.quests.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        h('span', { class: 'gp-title' }, 'Journal des quêtes'),
        h('span', { class: 'gp-sub' }, ''),
        button('Fermer', () => this.toggleQuests()),
      ),
      h(
        'div',
        { class: 'gp-body' },
        entries.length === 0
          ? h(
              'div',
              { class: 'gp-hint' },
              'Aucune quête pour l’instant. Parlez aux habitants : un « ! » au-dessus de la tête signale quelqu’un qui a besoin d’aide.',
            )
          : null,
        ...entries.map(({ def, st }) =>
          h(
            'div',
            { class: 'gp-quest' },
            h(
              'div',
              {},
              h('span', { class: 'name' }, def.title),
              h('span', { class: `status ${st.status}` }, label[st.status]),
            ),
            h('p', { class: 'now' }, def.stages[st.stage] ?? ''),
            ...st.history
              .filter((stage) => stage !== st.stage)
              .reverse()
              .map((stage) => h('p', { class: 'old' }, def.stages[stage] ?? '')),
          ),
        ),
      ),
    );
  }
}
