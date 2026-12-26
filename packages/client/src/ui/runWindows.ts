/**
 * Fenêtres de la run : le bilan d'une vague, les trois cartes de récompense, l'échange d'une
 * relique, l'annonce du trésor légendaire et le récit de fin de run. Elles ne font que montrer
 * l'état ; survivalPanel.ts décide laquelle s'ouvre.
 */
import type { GameState, LegendId, Reward, RunStats, SurvivalState } from '@jeu-iso/shared';
import {
  DANGER_NAMES,
  FAMILY_NAMES,
  LEGENDS,
  RARITY_NAMES,
  companionOfEntry,
  companionTemplateId,
  curseById,
  curseCount,
  factorText,
  formatMoney,
  guardWarning,
  guardsIn,
  isChallenger,
  itemById,
  pactById,
  relicById,
  rerollPrice,
} from '@jeu-iso/shared';
import type { Danger, World } from '@jeu-iso/shared';
import {
  countOath,
  hasVariant,
  kitOf,
  lawById,
  oathById,
  omenById,
  omenRedraw,
} from '@jeu-iso/shared';
import type { LawDef, LawId } from '@jeu-iso/shared';
import type { VariantId } from '@jeu-iso/shared';
import { kitArt } from '../render/art.ts';
import { PERK_ICONS } from './campIcons.ts';
import { portraitImg } from './dom.ts';
import { cardIcon, goodsIcon, paint } from './goods.ts';
import { button, h, warned } from './dom.ts';
import { statCard } from './statCard.ts';

const head = (title: string, sub?: string): HTMLElement =>
  h(
    'div',
    { class: 'gp-head' },
    h('span', { class: 'gp-title' }, title),
    sub ? h('span', { class: 'gp-sub' }, sub) : null,
  );

/** Tableau des dégâts : une barre par combattant, du plus fort au plus faible. */
function damageTable(by: RunStats['by']): HTMLElement | null {
  const rows = Object.values(by).sort((a, b) => b.damage - a.damage);
  const top = rows[0]?.damage ?? 0;
  if (top === 0) return null;
  return h(
    'div',
    { class: 'rw-dmg' },
    ...rows.map((x) =>
      h(
        'div',
        {},
        h('b', {}, x.name),
        h(
          'span',
          { class: 'bar' },
          h('i', { style: `width:${Math.max(2, Math.round((x.damage / top) * 100))}%` }),
        ),
        h('span', { class: 'n' }, `${x.damage}`),
        h('span', { class: 'k' }, x.kills ? `${x.kills} abattu${x.kills > 1 ? 's' : ''}` : ''),
      ),
    ),
  );
}

/** Le bilan d'une vague, seul à l'écran avant tout le reste. */
export function waveReport(run: SurvivalState, next: () => void): HTMLElement[] {
  const r = run.report;
  if (!r) return [];
  const chip = (icon: HTMLElement | null, text: string, title = ''): HTMLElement =>
    h('span', { class: 'rw-chip', title }, icon, text);
  const lost = [
    r.heartLost ? `Le cœur a perdu ${r.heartLost} PV.` : 'Le cœur n’a pas été touché.',
    r.guardsLost
      ? `${r.guardsLost} garde${r.guardsLost > 1 ? 's' : ''} perdu${r.guardsLost > 1 ? 's' : ''}.`
      : '',
    r.bags.length ? `Sac récupéré : ${r.bags.join(', ')}.` : '',
  ].filter(Boolean);
  return [
    head(`Vague ${r.wave} repoussée`),
    h(
      'div',
      { class: 'gp-body rw-report' },
      h('p', { class: 'story' }, lost.join(' ')),
      run.contractNote
        ? h('p', { class: /tenu/.test(run.contractNote) ? 'gain' : 'loss' }, run.contractNote)
        : null,
      run.omenNote
        ? h(
            'p',
            { class: run.omenNote.right ? 'gain' : 'loss' },
            `« ${run.omenNote.text} » ${run.omenNote.right ? 'C’était vrai.' : 'C’était faux.'} ${run.omenNote.lines.join(' ')}`,
          )
        : null,
      h('h3', {}, 'Butin'),
      h(
        'div',
        { class: 'rw-chips' },
        chip(goodsIcon('or'), `+${formatMoney(r.gold)}`, 'Or gagné'),
        r.pieces
          ? chip(goodsIcon('pieces'), `+${r.pieces} pièces`, 'Pièces de construction')
          : null,
        ...r.loot.map((x) =>
          chip(
            goodsIcon(x.id),
            `${itemById(x.id).name}${x.qty > 1 ? ` ×${x.qty}` : ''}`,
            itemById(x.id).description,
          ),
        ),
      ),
      ...(r.by && Object.keys(r.by).length
        ? [h('h3', {}, 'Dégâts de la vague'), damageTable(r.by)]
        : []),
      h('div', { class: 'rw-foot' }, button('Continuer', next, { primary: true })),
    ),
  ];
}

/** Une carte de vague : sa famille, sa rareté, ce qu'elle donne. */
function waveCard(s: GameState, world: World, r: Reward, take: () => void): HTMLElement {
  const w = warned(guardWarning(s, guardsIn(r)));
  const recruit = companionOfEntry(r.id);
  const level = isChallenger(s) ? 3 : (s.survival?.level ?? 3);
  const profile = recruit ? world.templates[companionTemplateId(recruit, level)] : undefined;
  return h(
    'button',
    { type: 'button', class: `rw-card r${r.rarity ?? 1}`, onclick: w.ask(take) },
    h(
      'span',
      { class: 'kind' },
      h('i', {}, r.family ? FAMILY_NAMES[r.family] : ''),
      h('em', {}, RARITY_NAMES[r.rarity ?? 1]),
    ),
    h('span', { class: 'pic' }, cardIcon(r)),
    h('b', {}, r.label),
    recruit && profile ? statCard(recruit, profile) : null,
    h('span', { class: 'desc' }, r.description),
    w.note,
  );
}

/** Trois cartes, une seule à garder ; ou payer pour en voir trois autres. */
export function rewardWindow(
  s: GameState,
  world: World,
  run: SurvivalState,
  act: { take: (index: number) => void; reroll: () => void; later: () => void },
): HTMLElement[] {
  const price = rerollPrice(s, run.offerRolls ?? 0);
  return [
    head('Gardez une carte', `Vague ${run.wave}`),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'div',
        { class: 'rw-cards' },
        ...(run.offer ?? []).map((r, i) => waveCard(s, world, r, () => act.take(i))),
      ),
      h(
        'div',
        { class: 'rw-foot' },
        button(`Trois autres cartes · ${formatMoney(price)}`, act.reroll, {
          title: 'Chaque relance de la vague coûte le double de la précédente.',
          disabled: s.money < price ? 'Pas assez d’or.' : false,
        }),
        h('span', { class: 'gp-money' }, formatMoney(s.money)),
        button('Plus tard', act.later, {
          title: 'La carte se choisit aussi depuis l’Intendance (étape Récompense).',
        }),
      ),
    ),
  ];
}

/** Ost : le serment que laisse un garde mort. */
export function oathWindow(run: SurvivalState, take: (index: number) => void): HTMLElement[] {
  const due = run.oathDue ?? 1;
  return [
    head('Un mort laisse un serment', due > 1 ? `Encore ${due}` : ''),
    h(
      'div',
      { class: 'gp-body' },
      h('p', { class: 'story' }, 'Il ne reste de lui que sa parole. Ost peut la tenir à sa place.'),
      h(
        'div',
        { class: 'rw-cards' },
        ...(run.oathOffer ?? []).map((id, i) => {
          const o = oathById(id);
          const have = countOath(run.hero, id);
          return h(
            'button',
            { type: 'button', class: 'rw-card oath', onclick: () => take(i) },
            h('span', { class: 'kind' }, h('i', {}, have ? `Déjà ${have} fois` : 'Serment')),
            h('span', { class: 'pic' }, paint(PERK_ICONS[`serment-${id}`] ?? 'bouclier')),
            h('b', {}, o?.name ?? id),
            h('span', { class: 'desc' }, o?.effect ?? ''),
          );
        }),
      ),
    ),
  ];
}

/** Ismérie : la prédiction de la prochaine vague, et ce qu'elle écrira. */
export function omenWindow(
  s: GameState,
  act: { take: (index: number) => void; silent: () => void; redraw: () => void; later: () => void },
): HTMLElement[] {
  const run = s.survival;
  const law = (id: LawId): { have: string; def: LawDef | undefined } => {
    const written = (run?.hero?.laws ?? []).filter((l) => l.id === id);
    const good = written.filter((l) => l.good).length;
    const bad = written.length - good;
    return {
      def: lawById(id),
      have: [good ? `loi ×${good}` : '', bad ? `revers ×${bad}` : ''].filter(Boolean).join(', '),
    };
  };
  return [
    head('Que prédit Ismérie ?', `Vague ${(run?.wave ?? 0) + 1}`),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'p',
        { class: 'story' },
        'Juste, la prédiction devient une loi jusqu’à la fin de la run. Fausse, c’est son revers qui s’écrit.',
      ),
      h(
        'div',
        { class: 'rw-cards omens' },
        ...(run?.omen?.offer ?? []).flatMap((id, i) => {
          const o = omenById(id);
          if (!o) return [];
          const { def, have } = law(o.law);
          return [
            h(
              'button',
              { type: 'button', class: 'rw-card omen', onclick: () => act.take(i) },
              h('span', { class: 'kind' }, h('i', {}, def?.name ?? ''), h('em', {}, have)),
              h('span', { class: 'pic' }, paint(PERK_ICONS[`loi-${o.law}`] ?? 'relique-verbe')),
              h('b', {}, `« ${o.text} »`),
              h('span', { class: 'desc' }, o.fact),
              h('span', { class: 'gain' }, `Juste : ${def?.good ?? ''}.`),
              h('span', { class: 'loss' }, `Fausse : ${def?.bad ?? ''}.`),
            ),
          ];
        }),
      ),
      h(
        'div',
        { class: 'rw-foot' },
        omenRedraw(s)
          ? button('Relire', act.redraw, {
              title: 'Relecture : trois autres prédictions, une fois par vague.',
            })
          : null,
        hasVariant(s, 'ismerie', 'b')
          ? button('Se taire', act.silent, { title: 'La muette : aucune loi, aucun revers.' })
          : null,
        button('Plus tard', act.later, {
          title: 'La vague ne part pas tant qu’elle n’a pas parlé.',
        }),
      ),
    ),
  ];
}

/** Victoire : la question du héros, et ce que chaque réponse ouvre. */
export function heroQuestion(
  s: GameState,
  known: (v: VariantId) => boolean,
  answer: (v: VariantId) => void,
): HTMLElement | null {
  const k = kitOf(s);
  const run = s.survival;
  if (!k || !run?.victory) return null;
  const said = k.variants.find((v) => v.id === run.heroAnswer);
  if (said)
    return h(
      'div',
      { class: 'hp-question' },
      portraitImg(kitArt(k.id)),
      h(
        'div',
        {},
        h('p', { class: 'story' }, `« ${said.answer} »`),
        h('p', { class: 'gain' }, `Variante ouverte : ${said.name}. ${said.effect}`),
      ),
    );
  const left = k.variants.filter((v) => !known(v.id));
  if (left.length === 0) return null;
  return h(
    'div',
    { class: 'hp-question' },
    portraitImg(kitArt(k.id)),
    h(
      'div',
      {},
      h('p', { class: 'story' }, k.question),
      ...left.map((v) =>
        h(
          'button',
          { type: 'button', class: 'hb-pick', onclick: () => answer(v.id) },
          h('b', {}, `« ${v.answer} »`),
          h('span', {}, `Ouvre une variante, « ${v.name} » : ${v.effect}`),
        ),
      ),
    ),
  );
}

/** Deuxième moitié : une malédiction à prendre parmi trois ; elle reste, et le score grimpe. */
export function curseWindow(
  s: GameState,
  run: SurvivalState,
  take: (index: number) => void,
): HTMLElement[] {
  return [
    head('Choisissez une malédiction', `Vague ${run.wave} · score ${factorText(run)}`),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'p',
        { class: 'gp-hint' },
        'Elle dure jusqu’à la fin de la run et se cumule avec les autres. Votre score grandit avec elle.',
      ),
      h(
        'div',
        { class: 'rw-cards' },
        ...(run.curseOffer ?? []).map((id, i) => {
          const c = curseById(id);
          const have = curseCount(s, id);
          return h(
            'button',
            { type: 'button', class: 'rw-card curse', onclick: () => take(i) },
            h(
              'span',
              { class: 'kind' },
              h('i', {}, have ? `Déjà ${have} fois` : 'Malédiction'),
              h('em', {}, `Score +${c?.score ?? 0} %`),
            ),
            h('span', { class: 'pic' }, paint(PERK_ICONS[`malediction-${id}`] ?? '')),
            h('b', {}, c?.name ?? id),
            h('span', { class: 'desc' }, c?.effect ?? ''),
          );
        }),
      ),
    ),
  ];
}

/** Au maximum de reliques : laquelle rendre pour prendre celle-ci. */
export function swapWindow(
  run: SurvivalState,
  wanted: Reward,
  act: { drop: (id: string) => void; back: () => void },
): HTMLElement[] {
  return [
    head('Laquelle rendez-vous ?'),
    h(
      'div',
      { class: 'gp-body' },
      h(
        'div',
        { class: 'rw-swap' },
        goodsIcon(wanted.id),
        h('span', {}, h('b', {}, wanted.label), h('span', { class: 'desc' }, wanted.description)),
      ),
      h(
        'p',
        { class: 'gp-hint' },
        'Vous portez le maximum de reliques. Choisissez celle qui part.',
      ),
      h(
        'div',
        { class: 'sv-relics' },
        ...(run.relics ?? []).map((id) =>
          h(
            'button',
            { type: 'button', class: 'sv-reward relic', onclick: () => act.drop(id) },
            goodsIcon(id),
            h('b', {}, relicById(id)?.name ?? id),
            h('span', { class: 'desc' }, relicById(id)?.effect ?? ''),
          ),
        ),
      ),
      h('div', { class: 'rw-foot' }, button('Garder les miennes', act.back)),
    ),
  ];
}

/** Trésor légendaire réuni : plein écran. */
export function legendScreen(id: LegendId, done: () => void): HTMLElement {
  const el = h(
    'div',
    { class: 'rw-legend', role: 'alertdialog' },
    h('span', { class: 'glow' }),
    h('span', { class: 'pic' }, paint('relique-gemme')),
    h('i', {}, 'Trésor légendaire'),
    h('b', {}, LEGENDS[id].name),
    h('p', {}, LEGENDS[id].effect),
    button(
      'Continuer',
      () => {
        el.remove();
        done();
      },
      { primary: true },
    ),
  );
  return el;
}

/** Le récit de la run : la route vague par vague, qui a frappé, le meilleur coup, ce qu'on portait. */
export function runStory(run: SurvivalState): HTMLElement[] {
  const st = run.stats;
  const list = (title: string, items: (HTMLElement | null)[]): HTMLElement | null =>
    items.length ? h('div', { class: 'rw-kept' }, h('h3', {}, title), ...items) : null;
  const icon = (key: string, name: string, effect: string): HTMLElement =>
    h('span', { class: 'rw-ico', title: `${name} : ${effect}` }, paint(key), h('i', {}, name));
  return [
    ...(st?.waves.length
      ? [
          h('h3', {}, 'La route'),
          h(
            'ol',
            { class: 'rw-route' },
            ...st.waves.map((w) =>
              h(
                'li',
                {
                  class: `${w.boss ? 'boss' : w.danger ? `d${w.danger}` : ''}${w.heart ? ' hurt' : ''}`,
                  title: [
                    w.place ? `Après : ${w.place}` : 'Depuis la base',
                    w.danger ? DANGER_NAMES[w.danger as Danger] : '',
                    w.heart ? `Cœur : −${w.heart} PV` : 'Cœur intact',
                  ]
                    .filter(Boolean)
                    .join('\n'),
                },
                h('b', {}, String(w.wave)),
                h('span', {}, w.name),
                h('i', {}, w.heart ? `−${w.heart}` : ''),
              ),
            ),
          ),
        ]
      : []),
    ...(st && Object.keys(st.by).length
      ? [h('h3', {}, 'Dégâts de la run'), damageTable(st.by)].filter((x) => x !== null)
      : []),
    ...(st?.best
      ? [
          h(
            'p',
            { class: 'rw-best' },
            'Meilleur coup : ',
            h('b', {}, `${st.best.amount} dégâts`),
            `, ${st.best.name} sur ${st.best.target}, vague ${st.best.wave}.`,
          ),
        ]
      : []),
    ...[
      list('Trésors et reliques', [
        ...(run.legends ?? []).map((id) =>
          icon('relique-gemme', LEGENDS[id].name, LEGENDS[id].effect),
        ),
        ...(run.relics ?? []).map((id) =>
          icon(`relique-${id}`, relicById(id)?.name ?? id, relicById(id)?.effect ?? ''),
        ),
      ]),
      list(
        `Malédictions, score ${factorText(run)}`,
        [...new Set(run.curses ?? [])].map((id) => {
          const n = (run.curses ?? []).filter((x) => x === id).length;
          const c = curseById(id);
          return icon(
            PERK_ICONS[`malediction-${id}`] ?? '',
            `${c?.name ?? id}${n > 1 ? ` ×${n}` : ''}`,
            c?.effect ?? '',
          );
        }),
      ),
      list(
        'Pactes',
        (run.pacts ?? []).map((id) =>
          icon(
            `pacte-${id}`,
            pactById(id)?.name ?? id,
            [pactById(id)?.power, pactById(id)?.curse].filter(Boolean).join(' '),
          ),
        ),
      ),
    ].filter((x) => x !== null),
  ];
}
