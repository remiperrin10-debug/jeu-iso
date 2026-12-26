/**
 * La boutique de l'intendant, en grand : une grille d'icônes comme le sac. À gauche, les soins et
 * les renforts (toujours là) et l'étal du jour (tiré à chaque vague, un article en promotion) ; à
 * droite, l'article choisi, à qui il sert, et le bouton pour l'acheter.
 */
import type { CreatureTemplate, GameState, Intent, Prize, ShopEntry } from '@jeu-iso/shared';
import {
  SHOP,
  aliveCompanions,
  alwaysSold,
  companionCap,
  companionOfEntry,
  companionTemplateId,
  formatMoney,
  isChallenger,
  itemById,
  levelOfCompanion,
  maxQty,
  offered,
  onSale,
  priceOf,
  prizePrice,
  prizeSwaps,
  prizeText,
  relicById,
  rerollPrice,
  runeProblem,
  runeUsers,
  servesWhom,
  shopProblem,
  traineesOf,
  trainingPrice,
} from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { sound } from '../audio/engine.ts';
import { PERK_ICONS } from './campIcons.ts';
import { goodsIcon, paint } from './goods.ts';
import { button, h, portraitImg } from './dom.ts';
import { statCard } from './statCard.ts';

export interface ShopHost {
  act: (intent: Intent) => string | null;
  closed: () => void;
}

/** Ce que l'on regarde : un article, ou l'entraînement d'un renfort. */
type Pick = { kind: 'entry' | 'train' | 'prize'; id: string };

export class ShopPanel {
  readonly el: HTMLElement;
  private readonly session: Session;
  private readonly host: ShopHost;
  private readonly panel = h('div', { class: 'gp-panel sh-panel', role: 'dialog' });
  private pick: Pick | null = null;
  private qty = 1;
  private buyer: string | null = null;
  private key = '';
  /** Pièce de maître : on choisit la relique à rendre. */
  private swapping = false;

  constructor(session: Session, host: ShopHost) {
    this.session = session;
    this.host = host;
    this.panel.setAttribute('aria-label', 'Boutique de l’intendant');
    this.el = h('div', { class: 'hb-backdrop sh-backdrop hidden' }, this.panel);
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
    this.el.classList.remove('hidden');
    sound.play('ui-page');
    this.refresh(this.session.state, true);
  }

  close(): boolean {
    if (!this.isOpen) return false;
    this.el.classList.add('hidden');
    this.host.closed();
    return true;
  }

  refresh(s: GameState, prep: boolean): void {
    if (!this.isOpen) return;
    if (!prep || !s.survival) {
      this.el.classList.add('hidden');
      return;
    }
    const key = `${s.rev}|${this.pick?.kind ?? ''}${this.pick?.id ?? ''}|${this.qty}|${this.buyer ?? ''}`;
    if (key === this.key) return;
    this.key = key;
    this.draw(s);
  }

  private redraw(): void {
    this.key = '';
    this.refresh(this.session.state, true);
  }

  private draw(s: GameState): void {
    const run = s.survival;
    if (!run) return;
    const sold = SHOP.filter((e) => offered(s, e.id) && onSale(s, e) && run.wave >= e.minWave);
    const byPrice = (a: ShopEntry, b: ShopEntry): number => a.price - b.price;
    const care = sold
      .filter((e) => alwaysSold(e) && e.kind === 'item' && e.category !== 'weapon')
      .sort(byPrice);
    const arms = sold.filter((e) => e.category === 'weapon').sort(byPrice);
    const crew = sold.filter((e) => e.kind === 'companion');
    const stall = sold.filter((e) => !alwaysSold(e)).sort(byPrice);
    const trainees = traineesOf(s);
    if (!this.pick) this.pick = stall[0] ? { kind: 'entry', id: stall[0].id } : null;
    const rolls = run.market?.rolls ?? 0;
    const price = rerollPrice(s, rolls);
    const scroll = this.panel.querySelector('.sh-goods')?.scrollTop ?? 0;
    this.panel.replaceChildren(
      h(
        'div',
        { class: 'gp-head sv-keeper' },
        portraitImg('intendant'),
        h('span', { class: 'gp-title' }, 'Boutique'),
        h('span', { class: 'gp-money' }, formatMoney(s.money)),
        button('Fermer', () => this.close()),
      ),
      h(
        'div',
        { class: 'sh-body' },
        h(
          'div',
          { class: 'sh-goods' },
          this.prizeRow(s),
          h(
            'div',
            { class: 'sh-row' },
            h('h3', {}, 'L’étal du jour'),
            run.market
              ? button(
                  `Renouveler · ${formatMoney(price)}`,
                  () => {
                    this.pick = null;
                    this.host.act({ type: 'rerollMarket' });
                  },
                  {
                    title: 'Six autres articles. Chaque relance de la vague coûte le double.',
                    disabled: s.money < price ? 'Pas assez d’or.' : false,
                  },
                )
              : null,
          ),
          h('div', { class: 'sh-grid big' }, ...stall.map((e) => this.tile(s, e))),
          h('h3', {}, 'Soins, toujours en réserve'),
          h('div', { class: 'sh-grid' }, ...care.map((e) => this.tile(s, e))),
          h('h3', {}, 'Armes, toujours au râtelier'),
          h('div', { class: 'sh-grid' }, ...arms.map((e) => this.tile(s, e))),
          h('h3', {}, 'Renforts'),
          h(
            'div',
            { class: 'sh-grid' },
            ...trainees.map((c) => this.trainTile(s, c.companion ?? '')),
            ...crew
              .filter(
                (e) => !aliveCompanions(s).some((c) => c.companion === companionOfEntry(e.id)),
              )
              .map((e) => this.tile(s, e)),
          ),
        ),
        h('div', { class: 'sh-side' }, ...this.detail(s)),
      ),
    );
    const goods = this.panel.querySelector('.sh-goods');
    if (goods) goods.scrollTop = scroll;
  }

  private choose(pick: Pick): void {
    if (this.pick?.id !== pick.id) sound.play('ui-clic');
    this.pick = pick;
    this.qty = 1;
    // Dans le sac de quelqu'un à qui l'article sert, d'office.
    const s = this.session.state;
    const item = pick.kind === 'entry' && SHOP.find((e) => e.id === pick.id)?.kind === 'item';
    const serves = item ? servesWhom(s, this.session.world, pick.id) : null;
    const now = s.creatures.find((c) => c.id === this.buyerOf(s));
    if (serves?.length && !serves.includes(now?.name ?? ''))
      this.buyer = s.creatures.find((c) => !c.dead && serves.includes(c.name))?.id ?? this.buyer;
    this.swapping = false;
    this.redraw();
  }

  private tile(s: GameState, e: ShopEntry): HTMLElement {
    const why = shopProblem(s, e);
    const promo = s.survival?.market?.promo === e.id;
    const on = this.pick?.kind === 'entry' && this.pick.id === e.id;
    return h(
      'button',
      {
        type: 'button',
        class: `sh-tile${on ? ' on' : ''}${why ? ' off' : ''}${promo ? ' promo' : ''}`,
        onclick: () => this.choose({ kind: 'entry', id: e.id }),
      },
      promo ? h('i', { class: 'sh-promo' }, '−40 %') : null,
      goodsIcon(e.id),
      h('b', {}, e.name.replace(/^Parchemin (de |d’|du )/, '')),
      h('span', { class: 'cost' }, formatMoney(priceOf(s, e))),
    );
  }

  /** La pièce de maître de la vague : un seul article, cher, en tête de la boutique. */
  private prizeRow(s: GameState): HTMLElement | null {
    const p = s.survival?.prize;
    if (!p) return null;
    const { name, text } = prizeText(p);
    const price = prizePrice(s, p);
    const on = this.pick?.kind === 'prize';
    return h(
      'button',
      {
        type: 'button',
        class: `sh-prize${on ? ' on' : ''}${s.money < price ? ' off' : ''}`,
        onclick: () => this.choose({ kind: 'prize', id: p.id }),
      },
      prizeIcon(p),
      h(
        'span',
        {},
        h('i', {}, p.kept ? 'Pièce de maître, mise de côté' : 'Pièce de maître'),
        h('b', {}, name),
        h('span', { class: 'desc' }, text),
      ),
      h('span', { class: 'cost' }, formatMoney(price)),
    );
  }

  private prizeDetail(s: GameState): (HTMLElement | null)[] {
    const run = s.survival;
    const p = run?.prize;
    if (!run || !p) return [h('p', { class: 'gp-hint' }, 'Choisissez un article.')];
    const { name, text } = prizeText(p);
    const price = prizePrice(s, p);
    const poor = s.money < price ? 'Pas assez d’or.' : false;
    const item = p.kind === 'item';
    const buy = (drop?: string): void => {
      this.swapping = false;
      this.pick = null;
      this.host.act({
        type: 'buyPrize',
        ...(item ? { forId: this.buyerOf(s) } : {}),
        ...(drop ? { drop } : {}),
      });
    };
    if (this.swapping && prizeSwaps(s, p) && !poor)
      return [
        h('h3', {}, `${name}, contre quelle relique ?`),
        h(
          'div',
          { class: 'sh-swap' },
          ...(run.relics ?? []).map((id) =>
            h(
              'button',
              { type: 'button', class: 'sv-reward relic', onclick: () => buy(id) },
              goodsIcon(id),
              h('b', {}, relicById(id)?.name ?? id),
              h('span', { class: 'desc' }, relicById(id)?.effect ?? ''),
            ),
          ),
        ),
        button('Garder les miennes', () => {
          this.swapping = false;
          this.redraw();
        }),
      ];
    const serves = item ? servesWhom(s, this.session.world, p.id) : null;
    return [
      h('div', { class: 'sh-pic' }, prizeIcon(p)),
      h('h3', {}, name),
      h('p', { class: 'desc' }, text),
      serves
        ? h(
            'p',
            { class: serves.length ? 'serves' : 'note' },
            serves.length ? `Sert à ${serves.join(', ')}` : 'Ne sert à aucun de vos héros',
          )
        : null,
      ...(item ? this.buyers(s) : []),
      button(
        `${prizeSwaps(s, p) ? 'Échanger une relique' : 'Acheter'} · ${formatMoney(price)}`,
        () => {
          if (!prizeSwaps(s, p)) return buy();
          this.swapping = true;
          this.redraw();
        },
        { primary: true, disabled: poor },
      ),
      button(
        p.kept ? 'Ne plus la mettre de côté' : 'Mettre de côté',
        () => void this.host.act({ type: 'keepPrize', keep: !p.kept }),
        {
          title:
            'Une seule pièce de maître par vague. Mise de côté, elle sera encore là après la prochaine.',
        },
      ),
      poor ? h('p', { class: 'note' }, poor) : null,
    ];
  }

  private trainTile(s: GameState, id: string): HTMLElement {
    const c = traineesOf(s).find((x) => x.companion === id);
    if (!c) return h('span', {});
    const level = levelOfCompanion(c) + 1;
    const price = trainingPrice(s, level);
    const on = this.pick?.kind === 'train' && this.pick.id === id;
    return h(
      'button',
      {
        type: 'button',
        class: `sh-tile${on ? ' on' : ''}${s.money < price ? ' off' : ''}`,
        onclick: () => this.choose({ kind: 'train', id }),
      },
      goodsIcon(`entrainement-${id}`),
      h('b', {}, `Entraîner ${c.name}`),
      h('span', { class: 'cost' }, `niv. ${level} · ${formatMoney(price)}`),
    );
  }

  /** L'article choisi, en entier. */
  private detail(s: GameState): (HTMLElement | null)[] {
    const hint = h(
      'p',
      { class: 'gp-hint' },
      isChallenger(s)
        ? `Un renfort est joué par vous. Il arrive au niveau 3 et reste un niveau sous votre héros (${companionCap(s)} au plus pour l’instant). Il meurt à 0 PV.`
        : 'Un renfort est joué par vous, au niveau de votre héros.',
    );
    if (this.pick?.kind === 'prize') return this.prizeDetail(s);
    if (this.pick?.kind === 'train') return [...this.trainDetail(s, this.pick.id), hint];
    const e = SHOP.find((x) => x.id === this.pick?.id);
    if (!e || !onSale(s, e)) return [h('p', { class: 'gp-hint' }, 'Choisissez un article.')];
    const recruit = companionOfEntry(e.id);
    const profile = recruit ? this.profile(s, recruit) : undefined;
    const most = maxQty(s, e);
    const qty = Math.min(this.qty, most);
    const why = shopProblem(s, e, qty);
    const users = e.id.startsWith('rune-') && !why ? runeUsers(s, e.id) : [];
    const note =
      users.length === 1 && users[0]?.id === s.survival?.heroId ? runeProblem(s, e.id) : null;
    const serves = e.kind === 'item' && !why ? servesWhom(s, this.session.world, e.id) : null;
    const set = (n: number): void => {
      this.qty = Math.max(1, Math.min(most, n));
      this.redraw();
    };
    return [
      h('div', { class: 'sh-pic' }, goodsIcon(e.id)),
      h('h3', {}, e.name),
      profile && recruit ? statCard(recruit, profile) : h('p', { class: 'desc' }, e.description),
      serves
        ? h(
            'p',
            { class: serves.length ? 'serves' : 'note' },
            serves.length ? `Sert à ${serves.join(', ')}` : 'Ne sert à aucun de vos héros',
          )
        : null,
      note ? h('p', { class: 'note' }, `Pas encore utilisable. ${note}`) : null,
      ...(e.kind === 'item' && !itemById(e.id).permanent ? this.buyers(s) : []),
      most > 1
        ? h(
            'span',
            { class: 'sv-qty' },
            button('−', () => set(qty - 1), { disabled: qty <= 1 ? 'Un au moins' : false }),
            h('b', {}, String(qty)),
            button('+', () => set(qty + 1), { disabled: qty >= most ? `${most} au plus` : false }),
          )
        : null,
      button(
        `Acheter · ${formatMoney(priceOf(s, e) * qty)}`,
        () => {
          this.qty = 1;
          this.host.act({
            type: 'survivalBuy',
            itemId: e.id,
            ...(qty > 1 ? { qty } : {}),
            ...(e.kind === 'item' ? { forId: this.buyerOf(s) } : {}),
          });
        },
        { primary: true, disabled: why ?? false },
      ),
      why ? h('p', { class: 'note' }, why) : null,
      recruit ? hint : null,
    ];
  }

  private trainDetail(s: GameState, id: string): (HTMLElement | null)[] {
    const c = traineesOf(s).find((x) => x.companion === id);
    if (!c) return [h('p', { class: 'gp-hint' }, 'Choisissez un article.')];
    const level = levelOfCompanion(c);
    const templates = this.session.world.templates;
    const now = templates[c.templateId];
    const then = templates[companionTemplateId(id, level + 1)];
    const price = trainingPrice(s, level + 1);
    return [
      h('div', { class: 'sh-pic' }, goodsIcon(`entrainement-${id}`)),
      h('h3', {}, `Entraîner ${c.name}`),
      h('p', { class: 'gp-sub' }, `Niveau ${level} → ${level + 1}`),
      now && then ? statCard(id, withRunes(now, c.runes), withRunes(then, c.runes)) : null,
      button(
        `Payer · ${formatMoney(price)}`,
        () => void this.host.act({ type: 'trainCompanion', companionId: id }),
        { primary: true, disabled: s.money < price ? 'Pas assez d’or.' : false },
      ),
    ];
  }

  private profile(s: GameState, id: string): CreatureTemplate | undefined {
    const level = isChallenger(s) ? 3 : (s.survival?.level ?? 3);
    return this.session.world.templates[companionTemplateId(id, level)];
  }

  /** Pour qui l'on achète : le héros choisi ici, le magicien au départ. */
  private buyerOf(s: GameState): string {
    const team = [s.survival?.heroId ?? '', ...aliveCompanions(s).map((c) => c.id)];
    return this.buyer && team.includes(this.buyer) ? this.buyer : (team[0] ?? '');
  }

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
}

function prizeIcon(p: Prize): HTMLElement | null {
  if (p.kind === 'crew') return paint('relique-banniere');
  if (p.kind === 'work') return paint(PERK_ICONS[`ouvrage-${p.id}`] ?? '');
  return goodsIcon(p.id);
}

/** Le profil avec les runes que ce renfort porte déjà : puissance, frappe, armure. */
function withRunes(
  t: CreatureTemplate,
  runes: GameState['creatures'][number]['runes'],
): CreatureTemplate {
  if (!runes) return t;
  return {
    ...t,
    ac: t.ac + (runes.armor?.potency ?? 0),
    attacks: t.attacks.map((a) => {
      const w = runes.weapons?.[a.weaponId];
      return w
        ? {
            ...a,
            bonus: a.bonus + (w.potency ?? 0),
            striking: Math.max(a.striking ?? 0, w.striking ?? 0),
          }
        : a;
    }),
  };
}
