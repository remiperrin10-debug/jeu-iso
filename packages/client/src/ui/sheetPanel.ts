/**
 * Fiche d'une créature (touche C, ou clic droit sur un portrait) : l'essentiel en haut, le reste
 * dans des onglets. Elle se ferme avec sa croix, Échap, C, ou un clic sur la carte.
 */
import type Phaser from 'phaser';
import type {
  Creature,
  CreatureTemplate,
  Intent,
  ReactionSettings,
  SpellcastingProfile,
} from '@jeu-iso/shared';
import {
  HERO_POINTS_MAX,
  LORE_LABELS,
  SHIELDS,
  TRADITION_LABELS,
  WEAPONS,
  WEAPON_GROUP_LABELS,
  armorRunesLabel,
  armorRunesOf,
  attacksOf,
  defenseLines,
  defensesKnown,
  heroPointsEligible,
  heroPointsOf,
  loreSkillsOf,
  maxHpOf,
  preparableSpells,
  recallDc,
  slotLayout,
  spellById,
  spellSummaryAt,
  templateOf,
  weaponById,
  weaponRunesLabel,
  weaponRunesOf,
  wornOf,
} from '@jeu-iso/shared';
import { artId } from '../render/art.ts';
import { statusText } from '../render/characterView.ts';
import { sound } from '../audio/engine.ts';
import type { Session } from '../session.ts';
import { ESCAPE, onEscape } from './escape.ts';
import type { Child } from './gamePanels.ts';
import { button, h, portraitImg } from './gamePanels.ts';
import { sign, weaponFigures } from './weaponText.ts';

const TABS = { attacks: 'Attaques', feats: 'Dons', spells: 'Sorts', options: 'Réglages' } as const;
type TabId = keyof typeof TABS;

const SKILL_LABELS: Readonly<Record<string, string>> = {
  acrobatics: 'Acrobaties',
  stealth: 'Discrétion',
  medicine: 'Médecine',
  diplomacy: 'Diplomatie',
  deception: 'Duperie',
  performance: 'Représentation',
  ...LORE_LABELS,
};

/** Une ligne « nom : valeur » ; rien si la valeur est vide. */
const fact = (label: string, value: string): Child =>
  value ? h('p', { class: 'fs-fact' }, h('b', {}, `${label} `), value) : null;

export class SheetPanel {
  private readonly el = h('div', { class: 'gp-panel fs hidden', role: 'dialog' });
  private readonly session: Session;
  private readonly game: Phaser.Game;
  private id: string | null = null;
  private tab: TabId = 'attacks';

  constructor(session: Session, game: Phaser.Game) {
    this.session = session;
    this.game = game;
    document.body.append(this.el);
    onEscape(ESCAPE.sheet, () => this.close());
    // Un clic gauche sur la carte ferme la fiche, sans déclencher l'action qui est dessous.
    document.addEventListener(
      'mousedown',
      (e) => {
        if (!this.open || e.button !== 0 || !(e.target instanceof Element)) return;
        if (this.el.contains(e.target) || e.target.tagName !== 'CANVAS') return;
        this.close();
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
  }

  get open(): boolean {
    return !this.el.classList.contains('hidden');
  }

  show(id: string): void {
    this.id = id;
    this.el.classList.remove('hidden');
    this.render();
  }

  close(): boolean {
    if (!this.open) return false;
    this.el.classList.add('hidden');
    return true;
  }

  /** Touche C : la fiche de ce personnage, ou on la ferme. */
  toggle(id: string | undefined): void {
    if (this.open || id) sound.play('ui-page');
    if (!this.close() && id) this.show(id);
  }

  /** Place laissée entre la barre d'initiative et la barre d'actions ; contenu à jour. */
  layout(top: number, bottom: number): void {
    this.el.style.top = `${top}px`;
    this.el.style.maxHeight = `calc(100vh - ${top + bottom}px)`;
    if (this.open) this.render();
  }

  private act(intent: Intent): void {
    const err = this.session.act(intent);
    if (err) this.game.events.emit('toast', err);
    this.render();
  }

  private render(): void {
    const c = this.session.state.creatures.find((x) => x.id === this.id);
    if (!c) {
      this.close();
      return;
    }
    const world = this.session.world;
    const t = templateOf(world, c);
    const a = t.attributes;
    const party = c.side === 'party' && !c.npcAlly && !c.structure;
    const has: Record<TabId, boolean> = {
      attacks: true,
      feats: !!t.feats?.length || !!t.abilities.goblinScuttle,
      spells: !!t.spellcasting && !!c.spellcasting,
      options: party,
    };
    if (!has[this.tab]) this.tab = 'attacks';
    const stars = heroPointsEligible(c)
      ? `${'★'.repeat(heroPointsOf(c))}${'☆'.repeat(HERO_POINTS_MAX - heroPointsOf(c))}`
      : '';
    const ac = t.ac + Math.max(0, armorRunesOf(c).potency - (t.acItemBonus ?? 0));
    const body = this.el.querySelector('.gp-body');
    const scroll = body?.scrollTop ?? 0;
    this.el.replaceChildren(
      h(
        'div',
        { class: 'gp-head' },
        portraitImg(artId(c, this.session.state.survival?.hero?.ancestry)),
        h(
          'div',
          { class: 'fs-name' },
          h('div', { class: 'gp-title' }, c.name),
          h('div', { class: 'gp-sub' }, t.summary),
          h(
            'div',
            { class: 'fs-main' },
            h('span', {}, h('b', {}, `${c.hp}/${maxHpOf(world, c)}`), ' PV'),
            c.tempHp ? h('span', {}, h('b', {}, `+${c.tempHp}`), ' temp.') : null,
            h('span', {}, h('b', {}, String(ac)), ' CA'),
            h('span', {}, h('b', {}, String(c.speedFeet)), ' ft'),
            stars ? h('span', { title: 'Points d’héroïsme' }, h('b', {}, stars)) : null,
          ),
        ),
        button('✕', () => this.close(), { title: 'Fermer (Échap)' }),
      ),
      h(
        'div',
        { class: 'fs-stats' },
        h(
          'p',
          {},
          `For ${sign(a.str)} · Dex ${sign(a.dex)} · Con ${sign(a.con)} · Int ${sign(a.int)} · Sag ${sign(a.wis)} · Cha ${sign(a.cha)}`,
        ),
        h(
          'p',
          {},
          `Perception ${sign(t.perception)} · Vigueur ${sign(t.fortitude)} · Réflexes ${sign(t.reflex)} · Volonté ${sign(t.will)}`,
        ),
        ...this.defenses(c, t),
        fact('États :', statusText(c) || 'aucun'),
      ),
      h(
        'div',
        { class: 'fs-tabs', role: 'tablist' },
        ...(Object.keys(TABS) as TabId[])
          .filter((k) => has[k])
          .map((k) =>
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                class: `gp-btn${this.tab === k ? ' on' : ''}`,
                onclick: () => {
                  this.tab = k;
                  this.render();
                },
              },
              TABS[k],
            ),
          ),
      ),
      h('div', { class: 'gp-body' }, ...this.content(c, t, party)),
    );
    const now = this.el.querySelector('.gp-body');
    if (now) now.scrollTop = scroll;
  }

  /** Résistances, faiblesses et immunités : ce que le groupe en sait (Se souvenir). */
  private defenses(c: Creature, t: CreatureTemplate): HTMLElement[] {
    const lines = defenseLines(t);
    if (!defensesKnown(this.session.state, c)) {
      const skills = loreSkillsOf(t).map((k) => LORE_LABELS[k]);
      return [
        h(
          'p',
          { class: 'fs-unknown' },
          `Résistances, faiblesses, immunités : inconnues. Action Se souvenir (${skills.join(' ou ')}, DD ${recallDc(this.session.world, c)}).`,
        ),
      ];
    }
    if (lines.length === 0 && c.side === 'enemy')
      lines.push('Aucune résistance, faiblesse ni immunité.');
    return lines.map((l) => h('p', { class: 'fs-known' }, l));
  }

  private content(c: Creature, t: CreatureTemplate, party: boolean): Child[] {
    switch (this.tab) {
      case 'attacks':
        return this.attacks(c, t);
      case 'feats':
        return this.feats(t);
      case 'spells':
        return this.spells(c, t, party);
      case 'options':
        return this.options(c, t);
    }
  }

  private attacks(c: Creature, t: CreatureTemplate): Child[] {
    const world = this.session.world;
    const ready = new Set(attacksOf(world, c).map((x) => x.weaponId));
    const ids = [
      ...new Set([...c.inventory.map((i) => i.itemId).filter((id) => !!WEAPONS[id]), ...ready]),
    ];
    const rows = ids.flatMap((id) => {
      const f = weaponFigures(world, c, id);
      if (!f) return [];
      const runes = weaponRunesLabel(weaponRunesOf(c, id));
      return h(
        'div',
        { class: `fs-row${ready.has(id) ? '' : ' off'}` },
        h('b', {}, weaponById(id).name),
        runes ? h('span', { class: 'fs-rune' }, runes) : null,
        h('span', { class: 'fs-num' }, `${f.bonus} · ${[f.dice, ...f.extra].join(' ')}`),
        h(
          'small',
          {},
          [ready.has(id) ? '' : 'pas en main', ...f.traits].filter(Boolean).join(', '),
        ),
      );
    });
    const cs = t.abilities.critSpec;
    const crit = cs
      ? [
          cs.groups?.length
            ? `groupe ${cs.groups.map((g) => WEAPON_GROUP_LABELS[g]).join(', ')}`
            : '',
          cs.raging ? 'en rage, au corps à corps' : '',
          cs.prey ? 'contre sa proie' : '',
          cs.offGuardAgile ? 'cible au dépourvu, arme agile ou de finesse' : '',
        ]
          .filter(Boolean)
          .join(' ; ')
      : '';
    const skills = [
      `Intimidation ${sign(t.intimidation)}`,
      t.athletics !== undefined ? `Athlétisme ${sign(t.athletics)}` : '',
      ...Object.entries(t.skills ?? {}).map(
        ([k, v]) => `${SKILL_LABELS[k] ?? k} ${sign(v as number)}`,
      ),
    ].filter(Boolean);
    return [
      ...rows,
      fact('Effets critiques :', crit),
      fact(
        'Bouclier :',
        t.shieldId
          ? `${c.shieldHp}/${SHIELDS[t.shieldId]?.hp ?? 0} PV${c.shieldBroken ? ', brisé' : ''}`
          : '',
      ),
      fact('Armure :', armorRunesLabel(armorRunesOf(c))),
      fact(
        'Objets portés :',
        wornOf(c)
          .map((w) => w.name)
          .join(', '),
      ),
      fact('Compétences :', skills.join(' · ')),
    ];
  }

  private feats(t: CreatureTemplate): Child[] {
    if (!t.feats?.length)
      return t.abilities.goblinScuttle ? [h('p', {}, 'Pas de côté gobelin')] : [];
    const row = (f: NonNullable<CreatureTemplate['feats']>[number]): HTMLElement =>
      h(
        'div',
        { class: `fs-row${f.coded ? '' : ' off'}` },
        h('b', {}, f.name),
        h('small', {}, f.source),
      );
    const idle = t.feats.filter((f) => !f.coded);
    return [
      ...t.feats.filter((f) => f.coded).map(row),
      idle.length > 0 ? h('h3', {}, 'Sans effet en combat ici') : null,
      ...idle.map(row),
    ];
  }

  private spells(c: Creature, t: CreatureTemplate, party: boolean): Child[] {
    const sc = t.spellcasting;
    const own = c.spellcasting;
    if (!sc || !own) return [];
    const free = !this.session.state.combat && party && this.session.canControl(c.id);
    const focus = sc.focus
      ? [
          ...sc.focus.spells.map((x) => spellById(x).name),
          ...(t.abilities.counterPerformance ? ['Contre-représentation (réaction)'] : []),
          ...(t.abilities.lingeringComposition ? ['Composition persistante'] : []),
        ].join(', ')
      : '';
    const font = own.slots.filter((x) => x.kind === 'font');
    return [
      fact(`Magie ${TRADITION_LABELS[sc.tradition]} :`, `attaque ${sign(sc.attack)}, DD ${sc.dc}`),
      fact('Tours de magie :', sc.cantrips.map((x) => spellById(x).name).join(', ')),
      fact(`Focalisation ${own.focusPoints}/${sc.focus?.points ?? 0} :`, focus),
      fact(
        'Source divine :',
        font.length > 0
          ? `Guérison, ${font.filter((x) => !x.used).length}/${font.length} libres`
          : '',
      ),
      fact(
        'Objet lié :',
        sc.bondedItem ? (own.bondUsed ? 'déjà drainé aujourd’hui' : 'disponible') : '',
      ),
      ...(sc.spontaneous ? this.spontaneous(c, sc) : this.prepared(c, sc, free)),
      // Lot 8 : Lumière se lance aussi hors combat ; ici, l'orbe suit le personnage.
      free && sc.cantrips.includes('light')
        ? button('Lancer Lumière sur soi', () =>
            this.act({
              type: 'castSpell',
              creatureId: c.id,
              spellId: 'light',
              actions: 2,
              point: { ...c.pos },
            }),
          )
        : null,
    ];
  }

  /** Lanceur spontané : emplacements libres par rang et répertoire. */
  private spontaneous(c: Creature, sc: SpellcastingProfile): Child[] {
    const slots = c.spellcasting?.slots ?? [];
    const signature = sc.spontaneous?.signature ?? [];
    return [
      h('h3', {}, 'Répertoire'),
      ...sc.slotsByRank.map((_, i) => {
        const all = slots.filter((x) => x.kind === 'normal' && x.rank === i + 1);
        return h(
          'div',
          { class: 'fs-row' },
          h('b', {}, `Rang ${i + 1}`),
          h('span', { class: 'fs-num' }, `${all.filter((x) => !x.used).length}/${all.length}`),
          h(
            'small',
            {},
            sc.repertoire
              .filter((id) => spellById(id).rank === i + 1)
              .map((id) => `${spellById(id).name}${signature.includes(id) ? ' ★' : ''}`)
              .join(', '),
          ),
        );
      }),
      signature.length > 0
        ? h('small', {}, '★ Sort emblématique : se lance aussi à un rang supérieur.')
        : null,
    ];
  }

  /** Sorts préparés ; hors combat, chaque emplacement se change. */
  private prepared(c: Creature, sc: SpellcastingProfile, free: boolean): Child[] {
    const prepared = (c.spellcasting?.slots ?? []).filter((x) => x.kind !== 'font');
    const layout = slotLayout(sc);
    return [
      h('h3', {}, free ? 'Sorts préparés (modifiables avant la vague)' : 'Sorts préparés'),
      ...prepared.map((slot, i) => {
        const spec = layout[i] ?? {
          rank: slot.rank,
          kind: slot.kind === 'curriculum' ? 'curriculum' : 'normal',
        };
        const options = preparableSpells(sc, spec as Parameters<typeof preparableSpells>[1]);
        const nameOf = (id: string): string => {
          const sp = spellById(id);
          return `${sp.name}${sp.rank < slot.rank ? ' (intensifié)' : ''}`;
        };
        const choice = h('select', {
          title: spellSummaryAt(spellById(slot.spellId), slot.rank),
          onchange: (e: Event) => {
            const next = (e.target as HTMLSelectElement).value;
            this.act({
              type: 'setPrepared',
              creatureId: c.id,
              prepared: prepared.map((x, j) => (j === i ? next : x.spellId)),
            });
          },
        }) as HTMLSelectElement;
        for (const id of options) {
          const o = h(
            'option',
            { value: id, title: spellSummaryAt(spellById(id), slot.rank) },
            nameOf(id),
          );
          (o as HTMLOptionElement).selected = id === slot.spellId;
          choice.append(o);
        }
        return h(
          'div',
          { class: `fs-row${slot.used ? ' off' : ''}` },
          h('b', {}, `Rang ${slot.rank}${slot.kind === 'curriculum' ? ' · école' : ''}`),
          free && options.length > 1
            ? choice
            : h(
                'span',
                { title: spellSummaryAt(spellById(slot.spellId), slot.rank) },
                nameOf(slot.spellId),
              ),
          slot.used ? h('small', {}, 'dépensé') : null,
        );
      }),
    ];
  }

  /** Réactions automatiques, point d'héroïsme, activité hors combat. */
  private options(c: Creature, t: CreatureTemplate): Child[] {
    const toggles: { key: keyof ReactionSettings; label: string; has: boolean }[] = [
      { key: 'reactiveStrike', label: 'Frappe réactive', has: !!t.abilities.reactiveStrike },
      {
        key: 'shieldBlock',
        label: 'Blocage (bouclier ou sort Bouclier)',
        has: !!t.abilities.shieldBlock || !!t.spellcasting?.cantrips.includes('shield'),
      },
      { key: 'reactiveShield', label: 'Bouclier réactif', has: !!t.abilities.reactiveShield },
      { key: 'nimbleDodge', label: 'Esquive agile', has: !!t.abilities.nimbleDodge },
      {
        key: 'heroPoint',
        label: 'Proposer un point d’héroïsme après un jet raté',
        has: heroPointsEligible(c),
      },
      { key: 'counterspell', label: 'Contresort', has: !!t.abilities.counterspell },
      {
        key: 'counterPerformance',
        label: 'Contre-représentation',
        has: !!t.abilities.counterPerformance,
      },
      {
        key: 'energyAbsorption',
        label: 'Absorption d’énergie (1 point de focalisation)',
        has: !!t.spellcasting?.focus?.spells.includes('energyAbsorption'),
      },
      { key: 'cleave', label: 'Tranchant', has: !!t.abilities.cleave },
      {
        key: 'opportuneBackstab',
        label: 'Coup de poignard opportun',
        has: !!t.abilities.opportuneBackstab,
      },
      {
        key: 'missileDeflection',
        label: 'Bracelets de déviation',
        has: wornOf(c).some((w) => w.reaction === 'missileDeflection'),
      },
    ];
    const check = (label: string, on: boolean, set: (on: boolean) => void): HTMLElement => {
      const box = h('input', {
        type: 'checkbox',
        onchange: (e: Event) => set((e.target as HTMLInputElement).checked),
      }) as HTMLInputElement;
      box.checked = on;
      box.disabled = !this.session.canControl(c.id);
      return h('label', { class: 'fs-check' }, box, label);
    };
    const avoid = c.exploration === 'avoidNotice';
    return [
      h('h3', {}, 'Réactions : réponse par défaut'),
      ...toggles
        .filter((x) => x.has)
        .map((x) =>
          // Absent vaut « oui ».
          check(x.label, c.reactions[x.key] ?? true, (on) =>
            this.act({ type: 'setReactions', creatureId: c.id, reactions: { [x.key]: on } }),
          ),
        ),
      t.skills?.stealth !== undefined && !this.session.state.combat
        ? check('Éviter d’être remarqué : initiative en Discrétion', avoid, (on) =>
            this.act({
              type: 'setExploration',
              creatureId: c.id,
              activity: on ? 'avoidNotice' : 'search',
            }),
          )
        : null,
    ];
  }
}
