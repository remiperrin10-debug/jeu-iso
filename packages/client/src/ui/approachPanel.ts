/**
 * Rogue Riders, lot 4 : devant une rencontre à l'arrêt. On voit le terrain, on lit ce qui se passe, on
 * pose ses ouvrages, puis on choisit. Chaque choix dit ce qu'il coûte et ce qu'on en retiendra.
 */
import type { GameState, SceneChoice, World } from '@jeu-iso/shared';
import {
  CHECK_NAMES,
  FACTIONS,
  LOOT_GOLD,
  actOf,
  goldOwned,
  choiceCost,
  choiceProblem,
  degreeChances,
  eventBonus,
  grudgeFoes,
  pursuitOf,
  repOf,
  sceneOf,
} from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import { button, h, portraitImg } from './dom.ts';
import { aidLine } from './eventPanel.ts';
import { crans } from './journeyPanel.ts';

export interface ApproachView {
  state: GameState;
  world: World;
  choose: (choice: string, heroId?: string) => void;
  works: () => HTMLElement;
}

const REP_WORDS: Readonly<Record<string, string>> = {
  '-3': 'on vous hait',
  '-2': 'on vous hait',
  '-1': 'on vous en veut',
  '0': 'on ne vous connaît pas',
  '1': 'on vous aime bien',
  '2': 'on vous aime bien',
  '3': 'on vous aime bien',
};

export function approachPanel(v: ApproachView): HTMLElement[] {
  const s = v.state;
  const scene = sceneOf(s);
  if (!scene) return [];
  const p = pursuitOf(s);
  const faction = FACTIONS[scene.faction];
  const rep = repOf(s, scene.faction);
  const more = grudgeFoes(s);
  const reward = [
    `${LOOT_GOLD[actOf(s.road?.trip)]} po`,
    p.loot.works ? `${p.loot.works} pièces` : '',
    p.loot.fuel ? `${p.loot.fuel} braise` : '',
    'une récompense parmi trois',
  ].filter(Boolean);
  const each = scene.each
    ? `${[scene.each.works ? `${scene.each.works} pièce${scene.each.works > 1 ? 's' : ''}` : '', scene.each.fuel ? `${scene.each.fuel} braise` : ''].filter(Boolean).join(' et ')} par ${scene.goal === 'rescue' ? 'personne ramenée' : 'caisse'}`
    : '';
  const effects = (c: SceneChoice): HTMLElement => {
    const cost = choiceCost(c);
    const up: string[] = [];
    const down: string[] = [];
    const flat: string[] = [];
    if (c.leads === 'pass') up.push('Pas de combat');
    else if (c.check) {
      up.push('Réussi : pas de combat');
      down.push(`Raté : combat, danger ${p.danger}/4, contre un ennemi de plus`);
    } else {
      flat.push(`Combat, danger ${p.danger}/4`);
      if (reward.length || each)
        up.push(`À gagner : ${[reward.join(', '), each].filter(Boolean).join(', plus ')}`);
      if (more) down.push(`${more} ennemi${more > 1 ? 's' : ''} de plus : ils se souviennent`);
    }
    if (cost.gold) down.push(`−${cost.gold} po`);
    if (cost.works) down.push(`−${cost.works} pièces`);
    if (cost.fuel) down.push(`−${cost.fuel} braise`);
    if (cost.lead) down.push(`${crans(cost.lead)} : la nuit avance`);
    if (c.rep)
      (c.rep > 0 ? up : down).push(`${faction.name} ${c.rep > 0 ? '+' : '−'}${Math.abs(c.rep)}`);
    return h(
      'span',
      { class: 'fx' },
      ...flat.map((t) => h('i', {}, t)),
      ...up.map((t) => h('i', { class: 'up' }, t)),
      ...down.map((t) => h('i', { class: 'down' }, t)),
    );
  };
  const speakers = s.creatures.filter((c) => c.id === s.survival?.heroId || !!c.companion);
  const tries = (c: SceneChoice): HTMLElement[] => {
    const check = c.check;
    if (!check) return [];
    return speakers
      .map((who) => {
        const bonus = eventBonus(v.world, who, check.tongue);
        const odds = degreeChances(bonus, check.dc);
        return { who, bonus, pct: Math.round((odds.success + odds.critSuccess) * 100) };
      })
      .sort((a, b) => b.pct - a.pct)
      .map(({ who, bonus, pct }) =>
        h(
          'button',
          {
            type: 'button',
            class: 'sv-try',
            title: `${CHECK_NAMES[check.tongue]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${check.dc}`,
            onclick: () => v.choose(c.id, who.id),
          },
          portraitImg(artId(who, heroLook(s))),
          h('span', {}, `${who.name}, ${CHECK_NAMES[check.tongue]}`),
          h('b', {}, `${pct} %`),
        ),
      );
  };
  const shown = scene.choices.filter((c) => !c.friend || !choiceProblem(s, c));
  return [
    h(
      'div',
      { class: 'gp-head' },
      h('span', { class: 'gp-title' }, p.name),
      h(
        'span',
        { class: 'gp-sub rr-purse' },
        `${goldOwned(s)} po · ${s.survival?.works?.points ?? 0} pièces · ${s.road?.fuel ?? 0} braise`,
      ),
    ),
    h(
      'div',
      { class: 'gp-body' },
      ...scene.story.map((t) => h('p', { class: 'story' }, t)),
      h(
        'p',
        { class: 'gp-hint' },
        `${faction.name}${rep ? ` (${rep > 0 ? '+' : '−'}${Math.abs(rep)})` : ''} : ${REP_WORDS[String(rep)] ?? ''}.`,
      ),
      h(
        'div',
        { class: 'sv-choices' },
        ...shown.map((c) => {
          const why = choiceProblem(s, c);
          return h(
            'div',
            { class: `sv-choice${why ? ' off' : ''}` },
            h('div', { class: 'head' }, h('b', {}, c.name)),
            h('p', { class: 'gp-hint' }, c.text),
            effects(c),
            h(
              'div',
              { class: 'who' },
              ...(c.check
                ? tries(c)
                : [
                    button(c.leads === 'fight' ? 'Se battre' : 'Passer', () => v.choose(c.id), {
                      primary: c.leads === 'fight',
                      disabled: why ?? false,
                      ...(why ? { title: why } : {}),
                    }),
                  ]),
              why ? h('small', { class: 'moins' }, why) : null,
            ),
          );
        }),
      ),
      ...aidLine(s),
      h('h3', {}, 'Avant de vous battre'),
      h('p', { class: 'gp-hint' }, `${scene.aim} Vos ouvrages se posent sur les wagons.`),
      v.works(),
    ),
  ];
}
