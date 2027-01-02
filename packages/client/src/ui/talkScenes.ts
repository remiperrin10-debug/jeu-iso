/**
 * Ce que dit la fenêtre de dialogue (ui/talk.ts) à chaque moment de la Route : aventures, endroits à
 * pied, rencontres, Monseigneur Midi, la nuit, et le butin. Avant de choisir, on voit la compétence, les
 * chances et ce qui est en jeu ; jamais ce qui arrivera (choix de Rémi, 01/01/2027).
 */
import { RIDER_BACKS } from './riderBacks.ts';
import type {
  MercyId,
  Creature,
  FootFx,
  FootOption,
  GameState,
  LandId,
  PropId,
  RoadAnswer,
  RoadTongue,
  SceneChoice,
  World,
} from '@jeu-iso/shared';
import {
  BARGAIN_DC,
  FERRAILLE_PRICE,
  CHECK_NAMES,
  MAX_ROAD_LEVEL,
  XP_PER_LEVEL,
  FACTIONS,
  FAITHFUL_DC,
  FOOT_MAPS,
  PASSENGERS,
  RIDER_TALES,
  riderBody,
  riderNode,
  riderOptions,
  ROAD_LANDS,
  TALES,
  WAGONS,
  actOf,
  choiceCost,
  choiceProblem,
  degreeChances,
  degreeDef,
  eventBonus,
  eventProblem,
  footProblem,
  fxLines,
  goldOwned,
  hintsOf,
  holderOf,
  isFinale,
  isFound,
  itemById,
  landHere,
  meets,
  midiMemory,
  cellsLeft,
  mercyFaction,
  mercyProblem,
  ransomGold,
  robGold,
  momentDc,
  momentOf,
  noDeal,
  pursuitOf,
  repOf,
  roadCardById,
  roadEventById,
  sceneOf,
  speakersOf,
  spotAt,
  spotsOf,
  wagonsOf,
  whoIsNear,
  startGift,
  nightWants,
} from '@jeu-iso/shared';
import type { EventNeeds } from '@jeu-iso/shared';
import { artId, heroLook } from '../render/art.ts';
import type { Concept } from './concepts.ts';
import { concept, conceptOf, conceptUrl } from './concepts.ts';
import { h, portraitImg } from './dom.ts';
import { paint } from './goods.ts';
import { landArt } from './landArt.ts';
import { cardKind, goodsIcon, rarityName, roadCardIcon, servesLine } from './roadGoods.ts';
import type { TalkLine, TalkOption, TalkScene, TalkWho } from './talk.ts';

interface View {
  state: GameState;
  world: World;
}
const TONGUES: readonly RoadTongue[] = ['diplomacy', 'deception', 'intimidation'];

/** La bourse du convoi, en icônes : partout la même. */
export function purseRow(s: GameState): HTMLElement {
  return h(
    'span',
    { class: 'cpt-row' },
    concept('or', `${goldOwned(s)}`),
    concept('pieces', `${s.survival?.works?.points ?? 0}`),
    concept('avance', `${s.road?.trip?.lead ?? 0}`),
    (s.survival?.level ?? 3) < MAX_ROAD_LEVEL
      ? concept('xp', `${s.road?.xp ?? 0}/${XP_PER_LEVEL}`)
      : null,
  );
}

/** Le lieu en petit, avec son sujet : ce que l'on a devant soi. */
const view = (land: LandId, act: 1 | 2 | 3, prop?: PropId): HTMLElement =>
  h('div', { class: 'tk-view' }, landArt(land, act, prop));

const odds = (world: World, c: Creature, skill: keyof typeof CHECK_NAMES, dc: number): number => {
  const ch = degreeChances(eventBonus(world, c, skill), dc);
  return Math.round((ch.success + ch.critSuccess) * 100);
};
function speaker(v: View, c: Creature, skill: keyof typeof CHECK_NAMES, dc: number): TalkWho {
  const bonus = eventBonus(v.world, c, skill);
  return {
    id: c.id,
    name: c.name,
    img: portraitImg(artId(c, heroLook(v.state)), c.id),
    pct: odds(v.world, c, skill, dc),
    title: `${c.name}, ${CHECK_NAMES[skill]} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} contre DD ${dc}`,
  };
}

/** Ce qui est en jeu dans ce choix, réussi ou raté : des notions, sans signe ni quantité. */
function stakesOf(...all: (FootFx | undefined)[]): Concept[] {
  const seen = all.flatMap((fx) => hintsOf(fx).map(([t]) => conceptOf(t)));
  return [...new Set(seen)].slice(0, 4);
}
const costOf = (c: FootOption['cost']): [Concept, string][] => [
  ...(c?.gold ? [['or', `−${c.gold}`] as [Concept, string]] : []),
  ...(c?.works ? [['pieces', `−${c.works}`] as [Concept, string]] : []),
  ...(c?.lead ? [['avance', `−${c.lead}`] as [Concept, string]] : []),
];

const thanksTo = (n: EventNeeds | undefined): string =>
  n?.passenger
    ? `grâce à ${PASSENGERS[n.passenger].name}`
    : n?.wagon
      ? `grâce au convoi : ${WAGONS[n.wagon].name}`
      : n?.mark
        ? 'grâce à ce que vous avez remarqué'
        : '';

function footOption(
  v: View,
  o: FootOption,
  x: {
    why: string | null;
    team: readonly Creature[];
    dc?: number;
    thanks?: string;
    exact?: boolean;
    pick: (who?: string) => void;
  },
): TalkOption {
  const { check } = o;
  const dc = x.dc ?? check?.dc ?? 0;
  return {
    label: o.name,
    cost: costOf(o.cost),
    why: x.why,
    pick: x.pick,
    ...(x.thanks ? { thanks: x.thanks } : {}),
    ...(check
      ? { skill: CHECK_NAMES[check.skill], who: x.team.map((c) => speaker(v, c, check.skill, dc)) }
      : {}),
    // Un trophée se choisit en connaissance de cause ; une aventure, non.
    ...(x.exact
      ? {
          note: fxLines(o.ok)
            .map(([t]) => t)
            .join(' · '),
        }
      : { stakes: stakesOf(o.ok, o.crit, o.ko, o.fumble) }),
  };
}

const noteLines = (
  note: { ok: boolean; text: string; roll?: string; lines: readonly [string, boolean][] },
  id: string,
): TalkLine[] => [
  ...(note.roll ? [{ text: note.roll, tone: 'note' as const, id: `${id}-jet` }] : []),
  { text: note.text, tone: note.ok ? 'ok' : 'ko', gains: note.lines, id },
];

// --- Aventures ---------------------------------------------------------------------------------

export function eventScene(
  v: View,
  pick: (option: string, who?: string) => void,
  onward: () => void,
): TalkScene | null {
  const s = v.state;
  const ev = s.road?.event;
  const e = roadEventById(ev?.id);
  const now = momentOf(s);
  if (!ev || !e) return null;
  const trip = s.road?.trip;
  const act = trip ? actOf(trip) : 1;
  const team = speakersOf(s);
  const { note } = ev;
  const end = isFinale(e.id);
  const group = `aventure|${e.id}|${trip?.at ?? ''}`;
  const key = `${group}|${ev.beat ?? 0}|${ev.at ?? ''}|${note ? 'note' : ''}`;
  const land = (trip ? landHere(trip)?.land : undefined) ?? e.walk?.at[0] ?? 'piste';
  const text = e.walk ? (now?.text ?? '') : e.text;
  const open = (e.walk ? (now?.options ?? []) : e.options).filter((o) => meets(s, o.needs));
  const first = !ev.at && !ev.beat;
  const arrived = !e.walk || ev.at === 'avant';
  return {
    group,
    key,
    purse: purseRow(s),
    face: view(land, act, e.walk?.prop ?? (end ? 'os' : undefined)),
    name: e.walk && !ev.at ? ROAD_LANDS[land].name : e.name,
    ...(first && e.walk
      ? { title: ROAD_LANDS[land].name }
      : arrived && !note
        ? { title: e.tale && e.walk ? `${e.name} · ${TALES[e.tale] ?? ''}` : e.name }
        : {}),
    lines: note ? noteLines(note, `${key}-note`) : [{ text, id: `${key}-texte` }],
    options: note
      ? [
          {
            label: end
              ? 'La fin'
              : ev.next
                ? 'Continuer'
                : e.walk
                  ? 'Faire halte'
                  : 'Reprendre la route',
            next: true,
            pick: onward,
          },
        ]
      : open.length
        ? open.map((o) =>
            footOption(v, o, {
              why: eventProblem(s, o),
              team,
              dc: e.walk ? momentDc(s, o) : (o.check?.dc ?? 0),
              thanks: thanksTo(o.needs),
              exact: !e.walk && !end,
              pick: (who) => pick(o.id, who),
            }),
          )
        : [{ label: 'Continuer', next: true, pick: onward }],
  };
}

// --- À pied ------------------------------------------------------------------------------------

export function walkScene(
  v: View,
  x: {
    spot: number | null;
    attempt: (spot: number, option: string, who?: string) => void;
    back: () => void;
  },
): TalkScene | null {
  const s = v.state;
  const walk = s.road?.walk;
  if (!walk) return null;
  const map = FOOT_MAPS[walk.id];
  const trip = s.road?.trip;
  const act = trip ? actOf(trip) : 1;
  const land = (trip ? landHere(trip)?.land : undefined) ?? 'ruine';
  const group = `pied|${walk.id}|${trip?.at ?? ''}`;
  const spot = x.spot === null ? undefined : spotAt(walk, x.spot);
  const all = spotsOf(walk.id).map((_, i) => i);
  const hidden = all.some((i) => !isFound(walk, i));
  const left = all.length - walk.done.length;
  const near = x.spot === null ? [] : whoIsNear(s, x.spot);
  const lines: TalkLine[] = [
    { text: map.intro, id: 'intro' },
    ...(walk.note ? noteLines(walk.note, `note-${walk.done.length}`) : []),
  ];
  if (spot)
    lines.push(
      { text: spot.name, tone: 'title', id: `lieu-${x.spot}` },
      { text: spot.text, id: `texte-${x.spot}` },
    );
  else
    lines.push({
      text:
        left <= 0
          ? 'Il n’y a plus rien à voir ici.'
          : hidden
            ? 'Cliquez un endroit sur la carte. Le reste se découvre en marchant.'
            : 'Cliquez un endroit sur la carte pour y aller.',
      tone: 'note',
      id: left <= 0 ? 'fini' : hidden ? 'aide' : 'aide2',
    });
  return {
    group,
    key: `${group}|${x.spot ?? ''}|${walk.done.length}|${walk.note ? 1 : 0}`,
    title: '',
    purse: purseRow(s),
    face: view(land, act),
    name: spot?.name ?? map.name,
    lines,
    options: [
      ...(spot && x.spot !== null
        ? spot.options.map((o) => {
            const i = x.spot ?? 0;
            const opt = footOption(v, o, {
              why: footProblem(s, i, o),
              team: near,
              pick: (who) => x.attempt(i, o.id, who),
            });
            return spot.crans
              ? { ...opt, cost: [...(opt.cost ?? []), ['avance', `−${spot.crans}`] as const] }
              : opt;
          })
        : []),
      { label: 'Remonter à bord', next: true, pick: x.back },
    ],
  };
}

// --- Rencontres --------------------------------------------------------------------------------

const REP_WORDS = [
  'On vous hait',
  'On vous en veut',
  'On ne vous connaît pas',
  'On vous aime bien',
];

export function approachScene(
  v: View,
  choose: (choice: string, heroId?: string) => void,
): TalkScene | null {
  const s = v.state;
  const scene = sceneOf(s);
  if (!scene) return null;
  const p = pursuitOf(s);
  const trip = s.road?.trip;
  const act = trip ? actOf(trip) : 1;
  const rep = repOf(s, scene.faction);
  const mood = REP_WORDS[rep <= -2 ? 0 : rep < 0 ? 1 : rep === 0 ? 2 : 3] ?? '';
  const group = `rencontre|${p.id}|${trip?.at ?? ''}`;
  const option = (c: SceneChoice): TalkOption => {
    const cost = choiceCost(c);
    const { check } = c;
    return {
      label: c.name,
      note: c.text,
      why: choiceProblem(s, c),
      cost: costOf(cost),
      stakes:
        c.leads === 'fight'
          ? ['combat', 'butin']
          : check
            ? ['combat', 'allie']
            : c.rep
              ? ['allie']
              : [],
      ...(check
        ? {
            skill: CHECK_NAMES[check.tongue],
            who: speakersOf(s).map((x) => speaker(v, x, check.tongue, check.dc)),
          }
        : {}),
      pick: (who) => choose(c.id, check ? who : undefined),
    };
  };
  return {
    group,
    key: `${group}|${goldOwned(s)}`,
    title: p.name,
    purse: purseRow(s),
    face: view((trip ? landHere(trip)?.land : undefined) ?? 'piste', act, 'foule'),
    name: FACTIONS[scene.faction].name,
    lines: [
      ...scene.story.map((text, i) => ({ text, id: `recit-${i}` })),
      { text: `${FACTIONS[scene.faction].name}. ${mood}.`, tone: 'note', id: 'humeur' },
    ],
    options: scene.choices.filter((c) => !c.friend || !choiceProblem(s, c)).map(option),
  };
}

// --- Monseigneur Midi --------------------------------------------------------------------------

export function offerScene(
  v: View,
  say: (answer: RoadAnswer, heroId?: string, tongue?: RoadTongue) => void,
): TalkScene | null {
  const s = v.state;
  const road = s.road;
  if (!road) return null;
  const { parley } = road;
  const again = (parley.count ?? 1) > 1;
  const last = !!road.trip && pursuitOf(s).id === 'miroir';
  const degree = degreeDef(road.degree);
  const shut = noDeal(road);
  const lost = wagonsOf(s)
    .slice(-(parley.count ?? 1))
    .map((x) => x.name)
    .join(' et ');
  const cheap = parley.price === 'ferraille';
  const group = `midi|${road.trip?.at ?? road.stage ?? ''}|${last ? 'miroir' : ''}`;
  /** Chacun avec sa meilleure langue. */
  const talkers = (dc: number): { who: TalkWho[]; tongue: Map<string, RoadTongue> } => {
    const tongue = new Map<string, RoadTongue>();
    const who = speakersOf(s).map((c) => {
      const best = TONGUES.reduce((a, b) =>
        eventBonus(v.world, c, b) > eventBonus(v.world, c, a) ? b : a,
      );
      tongue.set(c.id, best);
      return speaker(v, c, best, dc);
    });
    return { who, tongue };
  };
  const roll = (
    label: string,
    answer: RoadAnswer,
    dc: number,
    stakes: readonly Concept[],
  ): TalkOption => {
    const t = talkers(dc);
    const best = [...t.who].sort((a, b) => b.pct - a.pct)[0];
    return {
      label,
      skill: CHECK_NAMES[(best && t.tongue.get(best.id)) ?? 'diplomacy'],
      who: t.who,
      stakes,
      pick: (id) => say(answer, id, id ? t.tongue.get(id) : undefined),
    };
  };
  const scene = last
    ? `Un disque de verre, immense, et lui au milieu${shut ? ', debout' : '. Il a fait poser deux chaises'}. Les chars attendent en cercle, à l’arrêt. On entend le soleil.`
    : again
      ? 'Le même char blanc, la même poussière. Il n’a pas changé de place depuis la dernière fois ; c’est vous qui êtes revenus à sa hauteur.'
      : 'Le char blanc se range à votre hauteur, sans une arme sortie. Un homme immense s’y tient debout, le visage caché sous un masque de miroir : vous n’y voyez que vous. Autour, des chars, et des dizaines de fidèles qui se taisent.';
  const speech = degree
    ? last
      ? degree.mirror
      : degree.meets
    : last
      ? 'Asseyez-vous. Non ? Comme vous voudrez. Voilà trente ans que je pose la même question, et tout le monde me répond en courant. Est-il mort, ou est-ce qu’il regarde ? Laissez-moi deux wagons, et vous serez de ceux qui n’ont rien su. Sinon, nous le lui demanderons ensemble.'
      : again
        ? 'Bonjour. Vous avez été raisonnables, et j’ai tenu parole. Cette fois, il m’en faut deux. Vous voyez bien que cela vous allège.'
        : 'Bonjour. Je suis Midi. Vous traînez de l’ombre derrière vous, mes enfants, et c’est lourd, l’ombre. Laissez-moi ce dernier wagon, avec ce qu’il porte. Vous roulerez jusqu’à la prochaine halte, et personne ne vous touchera. Je tiens toujours parole. Demandez-leur.';
  return {
    group,
    key: `${group}|${parley.bargained ? 1 : 0}${parley.spoke ? 1 : 0}${cheap ? 1 : 0}`,
    title: 'Monseigneur Midi',
    purse: purseRow(s),
    face: portraitImg('zenith-midi'),
    name: 'Monseigneur Midi',
    lines: [
      { text: scene, id: 'scene' },
      { text: `« ${speech} »`, who: 'Midi', id: 'parole' },
      ...(last
        ? midiMemory(s).map((m, i) => ({
            text: `« ${m.says} »`,
            who: 'Midi',
            id: `souvenir-${i}`,
            gains: [[m.effect, m.good] as const],
          }))
        : []),
      ...(parley.note
        ? noteLines(
            { ...parley.note, lines: [] },
            `palabre-${parley.bargained ? 1 : 0}${parley.spoke ? 1 : 0}`,
          )
        : []),
    ],
    options: [
      ...(shut
        ? []
        : [
            {
              label: cheap
                ? 'Prenez la ferraille, et laissez-nous passer.'
                : `Prenez ${lost.replace(/^L/, 'l').replace(/ et L/g, ' et l')}. Et tenez parole.`,
              cost: [
                cheap ? ['pieces', `−${FERRAILLE_PRICE}`] : ['convoi', `−${parley.count ?? 1}`],
              ] as [Concept, string][],
              pick: () => say('accept'),
            },
          ]),
      ...(parley.bargained || shut
        ? []
        : [
            roll('C’est trop. Parlons plutôt ferraille.', 'bargain', BARGAIN_DC, [
              'pieces',
              'combat',
            ]),
          ]),
      ...(parley.spoke
        ? []
        : [
            roll(
              '(Par-dessus son épaule, à ses fidèles.) Et vous, qu’est-ce qu’il vous a promis ?',
              'faithful',
              FAITHFUL_DC,
              ['allie', 'danger'],
            ),
          ]),
      {
        label: shut ? 'En route.' : 'Non.',
        stakes: ['combat', 'butin'],
        pick: () => say('refuse'),
      },
    ],
  };
}

// --- Un Rider vient parler ---------------------------------------------------------------------

const MOODS: Readonly<Record<'bien' | 'mal' | 'coeur', [Concept, string]>> = {
  bien: ['allie', 'a aimé'],
  mal: ['dispute', 'n’a pas aimé'],
  coeur: ['romance', 'vous regarde autrement'],
};

export function riderScene(v: View, answer: (option: string) => void): TalkScene | null {
  const s = v.state;
  const r = s.road?.rider;
  const node = riderNode(s);
  const who = r ? riderBody(s, r.id) : undefined;
  if (!r || !node) return null;
  const { name, guest, face, night, scenes } = RIDER_TALES[r.id];
  const captain = s.creatures.find((c) => c.id === s.survival?.heroId)?.name ?? '';
  const full = (t: string): string => t.replace('{capitaine}', captain);
  const group = `rider|${r.id}|${r.scene}`;
  const key = `${group}|${r.node}|${r.done ? 1 : 0}`;
  const mood = r.mood && MOODS[r.mood];
  // Le visage de qui parle en dernier.
  const last = node.lines.filter((l) => l.who).at(-1)?.who;
  const other = last === 'guest' && guest && !r.done ? guest : null;
  const first = ['debut', night.friend, night.heart].includes(r.node);
  return {
    group,
    key,
    back: RIDER_BACKS[RIDER_TALES[r.id].steps.indexOf(r.scene)] ?? RIDER_BACKS[0],
    ...(first && !r.done ? { title: scenes[r.scene]?.name ?? '' } : {}),
    purse: purseRow(s),
    face: other
      ? portraitImg(face ?? other.toLowerCase(), other)
      : portraitImg(who ? artId(who, heroLook(s)) : r.id, r.id),
    name: other ?? name,
    lines: [
      ...(mood
        ? [{ text: `${name} ${mood[1]}.`, tone: 'note' as const, icon: mood[0], id: `${key}-h` }]
        : []),
      ...(r.text || r.gains?.length
        ? [{ text: r.text ?? '', tone: 'ok' as const, gains: r.gains ?? [], id: `${key}-fx` }]
        : []),
      ...(r.done
        ? []
        : node.lines.map((l, i) => ({
            text: l.who ? `« ${full(l.text)} »` : full(l.text),
            ...(l.who
              ? { who: l.who === 'guest' ? (guest ?? '') : name }
              : { tone: 'sees' as const }),
            id: `${key}-${i}`,
          }))),
    ],
    options: r.done
      ? [{ label: 'Se lever', next: true, pick: () => answer('clore') }]
      : riderOptions(s).map((o) => ({
          label: o.name,
          stakes: [
            ...(o.heart ? (['romance'] as const) : []),
            ...(o.quest ? (['quete'] as const) : []),
            ...(o.fx ? stakesOf(o.fx) : []),
          ],
          pick: () => answer(o.id),
        })),
  };
}

/** Le premier Rider est monté : trois bonus, un seul à garder. */
export function startScene(v: View, pick: (index: number) => void): TalkScene | null {
  const s = v.state;
  const x = startGift(s);
  const who = s.creatures.find((c) => c.companion === x?.id);
  if (!x || !who) return null;
  const group = `depart|${x.id}`;
  return {
    group,
    key: group,
    title: 'Avant de partir',
    purse: purseRow(s),
    back: RIDER_BACKS[0],
    face: portraitImg(artId(who, heroLook(s)), x.id),
    name: who.name,
    lines: [
      { text: x.start.seen, tone: 'sees', id: `${group}-vu` },
      { text: `« ${x.start.says} »`, who: who.name, id: `${group}-dit` },
    ],
    options: x.gifts.map((g, i) => ({
      label: g.name,
      note: fxLines(g.fx)
        .map(([t]) => t)
        .join(' · '),
      icon: h('img', { src: conceptUrl(conceptOf(fxLines(g.fx)[0]?.[0] ?? '')), alt: '' }),
      pick: () => pick(i),
    })),
  };
}

// --- La nuit -----------------------------------------------------------------------------------

export function nightScene(v: View, answer: (a: 'face' | 'drop') => void): TalkScene {
  const s = v.state;
  // Elle réclame le plus solide, où qu'il soit attelé.
  const tail = nightWants(s);
  const only = wagonsOf(s).length < 2;
  const group = `nuit|${s.road?.trip?.at ?? ''}`;
  return {
    group,
    key: group,
    title: 'La nuit vous a rattrapés',
    purse: purseRow(s),
    face: view('noir', 1, 'convoi'),
    name: 'La nuit',
    lines: [
      {
        text: 'Le ciel s’éteint derrière vous, puis au-dessus. Il n’y a pas de bruit. Grand-Mère force l’allure sans qu’on le lui demande. À la queue du convoi, quelque chose vient de poser la main sur le bois. Elle passe de wagon en wagon, et s’arrête sur le plus solide.',
      },
    ],
    options: [
      {
        label: `Tout le monde devant ! On lui laisse ${tail?.name.replace(/^L/, 'l') ?? 'un wagon'}, puisqu’elle le veut.`,
        cost: [['convoi', '−1']],
        why: only ? 'Il ne reste qu’un wagon.' : null,
        pick: () => answer('drop'),
      },
      {
        label: 'On ne lâche rien. Allumez les lampes.',
        stakes: ['combat'],
        pick: () => answer('face'),
      },
    ],
  };
}

// --- Le butin ----------------------------------------------------------------------------------

export function prizeScene(v: View, pick: (index: number) => void): TalkScene | null {
  const { state: s, world } = v;
  const prize = s.road?.prize;
  if (!prize) return null;
  const group = `butin|${s.road?.trip?.wins ?? 0}|${prize.why}`;
  const gains = s.road?.gains ?? [];
  return {
    group,
    key: `${group}|${prize.options.length}`,
    title: 'Le butin',
    purse: purseRow(s),
    face: h('div', { class: 'tk-view' }, h('img', { src: 'images/icones/c-butin.webp', alt: '' })),
    name: '',
    lines: [
      {
        text: `${prize.why}. Une seule chose, on ne peut pas tout porter.`,
        gains: gains.map((t) => [t, true] as const),
      },
    ],
    options: prize.options.map((x, i) => {
      if (x.kind === 'gold')
        return {
          label: `Une bourse : ${x.po} po`,
          icon: paint('or'),
          pick: () => pick(i),
        };
      if (x.kind === 'card') {
        const c = roadCardById(x.card);
        return {
          label: c
            ? `${c.name} (carte, ${cardKind(c)}, ${rarityName(c).toLowerCase()})`
            : 'Une carte',
          note: c?.effect ?? '',
          icon: c ? roadCardIcon(c.id) : null,
          pick: () => pick(i),
        };
      }
      if (x.kind !== 'thing') return { label: '', pick: () => pick(i) };
      const r = x.reward;
      const who = r.id === 'or' ? undefined : holderOf(s, world, r.id);
      return {
        label: `${r.label}${itemById(r.id).rune ? ' (rune)' : ''}`,
        note: `${r.description}${who ? ` ${servesLine(s, world, r.id)} Dans le sac de ${who.name}.` : ''}`,
        icon: goodsIcon(r.id),
        pick: () => pick(i),
      };
    }),
  };
}

/** Ils se sont rendus : un seul choix pour tout le groupe. */
export function mercyScene(v: View, pick: (choice: MercyId) => void): TalkScene | null {
  const { state: s, world } = v;
  const mercy = s.road?.mercy;
  const first = mercy?.who[0];
  if (!mercy || !first) return null;
  const many = mercy.who.length > 1;
  const f = mercyFaction(s);
  const the = f ? FACTIONS[f].the : 'les leurs';
  const room = cellsLeft(s);
  const names = mercy.who.map((x) => x.name);
  const group = `rendus|${s.road?.trip?.wins ?? 0}|${names.join()}`;
  const t = world.templates[first.templateId];
  const option = (
    id: MercyId,
    label: string,
    note: string,
    icon: Parameters<typeof paint>[0],
  ): TalkOption => {
    const why = mercyProblem(s, id);
    return {
      label,
      note: why ?? note,
      icon: paint(icon),
      ...(why ? { why } : {}),
      pick: () => pick(id),
    };
  };
  return {
    group,
    key: group,
    title: 'Ils se rendent',
    purse: purseRow(s),
    face: t ? portraitImg(t.id) : null,
    name: first.name,
    lines: [
      {
        text: `${names.join(', ')} ${many ? 'sont' : 'est'} à genoux sur le bord de la route, les mains en vue. ${many ? 'Ils attendent' : 'Il attend'} ce que vous allez décider.`,
      },
    ],
    options: [
      option(
        'kill',
        many ? 'Les achever' : 'L’achever',
        `${upper(the)} s’en souviendront, et ne se rendront plus jamais.`,
        'c-blessure',
      ),
      option(
        'free',
        many ? 'Les laisser partir' : 'Le laisser partir',
        `${upper(the)} s’en souviendront, en bien.`,
        'c-avance',
      ),
      option(
        'rob',
        many
          ? 'Leur vider les poches, puis les laisser partir'
          : 'Lui vider les poches, puis le laisser partir',
        `+${robGold(s)} po. ${upper(the)} n’apprécieront pas.`,
        'or',
      ),
      option(
        'take',
        many && room < mercy.who.length
          ? `Garder ${room > 1 ? `${room} prisonniers` : 'un prisonnier'}, laisser partir les autres`
          : many
            ? 'Les faire prisonniers'
            : 'Le faire prisonnier',
        `À la prochaine halte : ${ransomGold(s)} po de rançon chacun, ou un garde de plus.`,
        'c-garde',
      ),
    ],
  };
}
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Un chef parle avant le combat. */
export const speechScene = (v: View, c: Creature, text: string, done: () => void): TalkScene => ({
  group: `parole|${c.id}|${text.length}`,
  key: `parole|${c.id}|${text}`,
  face: portraitImg(artId(c, heroLook(v.state))),
  name: c.name,
  lines: [{ text: `« ${text} »`, who: c.name }],
  options: [{ label: 'Au combat', next: true, pick: done }],
});
