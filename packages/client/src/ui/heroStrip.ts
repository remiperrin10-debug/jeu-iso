/**
 * Pendant la vague, ce que le héros a en cours, au-dessus de la barre d'actions : la main de dés de
 * Décompte, la prédiction d'Ismérie, les fils de la Couturière.
 */
import type Phaser from 'phaser';
import type { GameState } from '@jeu-iso/shared';
import {
  SOUL_GIFTS,
  SOUL_IDS,
  beatCost,
  beatDice,
  beatProblem,
  beatRange,
  beatTargets,
  nextSoul,
  soulName,
  soulOf,
  dieAt,
  distanceFeet,
  hasKit,
  omenById,
  omenStatus,
  sewCost,
  threadLength,
  throwsLeft,
} from '@jeu-iso/shared';
import type { Session } from '../session.ts';
import { SOUL_ICONS } from './campIcons.ts';
import { button, h } from './dom.ts';
import { paint } from './goods.ts';

const STATUS = { open: 'Tient encore', kept: 'Réalisée', broken: 'C’est faux' } as const;

export class HeroStrip {
  private readonly el = h('div', { class: 'hs hidden' });
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private busy = false;
  /** Un petit menu de la barre est ouvert au même endroit. */
  private covered = false;

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.game = game;
    document.body.append(this.el);
    session.subscribe(() => this.refresh());
    // La suite est connue dès que l'action part : on attend la fin des animations pour la montrer.
    game.events.on('combat-busy', (b: boolean) => {
      this.busy = b;
      this.refresh();
    });
    game.events.on('hud-popover', (open: boolean) => {
      if (open === this.covered) return;
      this.covered = open;
      this.refresh();
    });
    this.refresh();
  }

  private refresh(): void {
    this.el.classList.toggle('covered', this.covered);
    if (this.busy) return;
    const s = this.session.state;
    const body = s.combat && !s.combat.outcome ? this.lines(s) : [];
    this.el.classList.toggle('hidden', body.length === 0);
    this.el.replaceChildren(...body);
  }

  private lines(s: GameState): HTMLElement[] {
    if (hasKit(s, 'decompte')) return this.hand(s);
    if (hasKit(s, 'ismerie')) return this.omen(s);
    if (hasKit(s, 'couturiere')) return this.threads(s);
    if (hasKit(s, 'cendre')) return this.beat(s);
    if (hasKit(s, 'locataire')) return this.souls(s);
    return [];
  }

  private act(intent: Parameters<Session['act']>[0]): void {
    const error = this.session.act(intent);
    if (error) this.game.events.emit('toast', error, 'warn');
  }

  private hand(s: GameState): HTMLElement[] {
    const id = s.survival?.heroId ?? '';
    const mine = s.combat?.activeId === id;
    const next = dieAt(s, 'act');
    const worst = dieAt(s, 'save');
    const left = throwsLeft(s);
    return [
      h('span', { class: 'hs-label' }, 'Sa main'),
      ...(s.survival?.hand ?? []).map((n, i) =>
        h(
          'button',
          {
            type: 'button',
            class: `hs-die${i === next ? ' next' : ''}${i === worst ? ' worst' : ''}`,
            disabled: !mine,
            title: [
              i === next
                ? 'Ce dé sort à sa prochaine Frappe ou action.'
                : 'Cliquez pour jouer ce dé à sa prochaine Frappe ou action.',
              i === worst ? 'Et si on lui demande une sauvegarde, c’est lui qui sort.' : '',
            ]
              .filter(Boolean)
              .join(' '),
            onclick: () => this.act({ type: 'hand', creatureId: id, pick: i }),
          },
          String(n),
        ),
      ),
      button(`Rejeter (${left})`, () => this.act({ type: 'hand', creatureId: id, anew: true }), {
        title: 'Boulier du juge : toute sa main repart, une autre arrive. Sans action.',
        disabled: left < 1 ? 'Déjà servi cette vague.' : mine ? false : 'Pendant son tour.',
      }),
    ];
  }

  /** Cendre : ce que ferait un battement maintenant. */
  private beat(s: GameState): HTMLElement[] {
    const problem = beatProblem(s);
    const n = beatTargets(s, this.session.world).length;
    const cost = beatCost(s);
    return [
      h('span', { class: 'hs-label' }, 'Battement'),
      h(
        'span',
        {
          class: 'hs-omen',
          title: 'Le cœur prend en entier chaque coup qu’elle reçoit.',
        },
        `${beatDice(s)}d6 de feu à ${beatRange(s)} ft${cost ? `, ${cost} PV du cœur` : ''}`,
      ),
      h(
        'b',
        { class: `hs-status ${problem ? 'broken' : n > 0 ? 'kept' : 'open'}` },
        problem ?? (n === 0 ? 'Personne à portée' : `${n} ennemi${n > 1 ? 's' : ''} à portée`),
      ),
    ];
  }

  /** Le Locataire : qui tient le corps, et qui vient ensuite. */
  private souls(s: GameState): HTMLElement[] {
    const now = soulOf(s);
    const next = nextSoul(s);
    const started = s.survival?.soulRound !== undefined;
    return [
      ...SOUL_IDS.map((id) =>
        h(
          'span',
          {
            class: `hs-soul${started && id === now ? ' now' : ''}${id === next ? ' next' : ''}`,
            title: `${soulName(id)}. Cadeau d’arrivée : ${SOUL_GIFTS[id] ?? ''}`,
          },
          paint(SOUL_ICONS[id] ?? 'niveau'),
          h('b', {}, soulName(id)),
          h(
            'small',
            {},
            started && id === now
              ? id === next
                ? 'reste au prochain round'
                : 'tient le corps'
              : id === next
                ? started
                  ? 'prochain round'
                  : 'premier round'
                : '',
          ),
        ),
      ),
      ...(next === null ? [h('span', { class: 'hs-label' }, 'Suite au hasard')] : []),
    ];
  }

  private omen(s: GameState): HTMLElement[] {
    const o = omenById(s.survival?.omen?.chosen);
    const status = omenStatus(s);
    if (!o || !status) return [h('span', { class: 'hs-label' }, 'Elle n’a rien prédit.')];
    return [
      h('span', { class: 'hs-omen', title: o.fact }, h('i', {}, `« ${o.text} »`), ` ${o.fact}`),
      h('b', { class: `hs-status ${status}` }, STATUS[status]),
    ];
  }

  private threads(s: GameState): HTMLElement[] {
    const threads = s.combat?.threads ?? [];
    if (threads.length === 0)
      return [
        h(
          'span',
          { class: 'hs-label' },
          sewCost(s) === 0 ? 'Aucun fil. Le premier ne coûte pas d’action.' : 'Aucun fil.',
        ),
      ];
    return threads.map((ids) => {
      const ends = ids.flatMap((id) => s.creatures.find((c) => c.id === id) ?? []);
      const span = Math.max(...ends.flatMap((a) => ends.map((b) => distanceFeet(a.pos, b.pos))), 0);
      const most = threadLength(s);
      return h(
        'span',
        { class: 'hs-omen', title: `Le fil casse au-delà de ${most} ft.` },
        h('b', {}, ends.map((c) => c.name).join(' – ')),
        ` ${span} ft sur ${most}`,
      );
    });
  }
}
