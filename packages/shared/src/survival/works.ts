/**
 * Construction (mode survie) : entre les vagues, le joueur pose des ouvrages avec un nombre limité
 * de pièces, et reprend ceux qu'il a posés (pièces rendues). Un ouvrage construit est réparé après
 * chaque vague, comme les autres. Une herse double une porte extérieure ; un chaudron se vide une
 * fois par vague (combat/siege.ts). Les pièces servent aussi à réparer pendant la vague.
 *
 * Hypothèses du jeu (pas de règle de Pathfinder) : 12 pièces au départ, 4 de plus par vague ;
 * 24 ouvrages posés au plus ; on ne bâtit pas à moins de 30 ft d'une arrivée ennemie (15 ft pour une
 * fosse ou un baril), ni de façon à
 * fermer tout chemin vers le cœur (une porte ou une barricade compte comme un passage : elle cède).
 */
import { stallOpen } from '../road/stalls.ts';
import { onConvoy } from '../road/layout.ts';
import type { Ctx } from '../combat/core.ts';
import { maxHpOf } from '../combat/conditions.ts';
import { fail, log } from '../combat/core.ts';
import { forgetVision } from '../vision/view.ts';
import { neighborsOf } from '../grid/neighbors.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { samePos } from '../grid/mapIndex.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, GuardOrder, Intent, WorkKind, World } from '../state/types.ts';
import { hasMinor, hasRelic, hasUpgrade, isChallenger } from './relics.ts';
import { curseCount } from './second.ts';
import { MAX_TRAPS } from './shop.ts';
import { hasScar } from './scars.ts';
import { hasPact, repairedHp } from './threats.ts';

export const WORK_POINTS_START = 12;
export const WORK_POINTS_PER_WAVE = 4;
export const MAX_WORKS = 24;

/** Pièces gagnées par vague (pacte « Outils rouillés », relique « Enclume naine », traces). */
export function workPointsPerWave(s: GameState): number {
  const n =
    WORK_POINTS_PER_WAVE +
    (hasRelic(s, 'enclume') ? 2 : 0) +
    (hasMinor(s, 'equerre') ? 1 : 0) +
    (hasUpgrade(s, 'forge') ? 5 : 0) -
    2 * curseCount(s, 'rouille') -
    (hasPact(s, 'outils') ? 2 : 0) +
    (hasScar(s, 'filon') ? 3 : 0) -
    (hasScar(s, 'voleur') ? 2 : 0);
  return Math.max(0, n);
}

/** Distance des arrivées ennemies où l'on ne bâtit pas (cases). */
export const WORK_SPAWN_GAP = 6;
/** Fosses et barils : ils servent là où l'ennemi se masse encore (15 ft de l'arrivée). */
export const TRAP_SPAWN_GAP = 3;

export function spawnGap(kind: WorkKind): number {
  return kind === 'pit' || kind === 'barrel' ? TRAP_SPAWN_GAP : WORK_SPAWN_GAP;
}

export interface WorkDef {
  kind: WorkKind;
  name: string;
  cost: number;
  /** Profil de l'ouvrage (les chausse-trappes sont un piège, pas un ouvrage). */
  template?: string;
  text: string;
}

export const WORKS: Readonly<Record<WorkKind, WorkDef>> = {
  barricade: {
    kind: 'barricade',
    name: 'Barricade',
    cost: 1,
    template: 'barricade',
    text: 'Bloque le passage, laisse voir. Solidité 3, 12 PV.',
  },
  palisade: {
    kind: 'palisade',
    name: 'Palissade',
    cost: 2,
    template: 'palissade',
    text: 'Bloque le passage et la vue. Solidité 10, 40 PV.',
  },
  brazier: {
    kind: 'brazier',
    name: 'Brasero',
    cost: 1,
    template: 'brasero',
    text: 'Éclaire à 20 ft (lumière vive).',
  },
  ballista: {
    kind: 'ballista',
    name: 'Baliste',
    cost: 5,
    template: 'baliste',
    text: 'Tir à 120 ft, 3d8 + 4 perforants (1 action), un tir par round ; recharger : 3 actions. Un garde vient la servir. Sur le sol, un chemin de ronde ou un toit.',
  },
  caltrops: {
    kind: 'caltrops',
    name: 'Chausse-trappes',
    cost: 1,
    text: 'Piège : Acrobaties DD 14, sinon 1d4 perforants, saignement 1 et −5 ft.',
  },
  oil: {
    kind: 'oil',
    name: 'Chaudron d’huile',
    cost: 3,
    template: 'chaudron',
    text: 'Une fois par vague, un défenseur à côté le verse (2 actions) : 4d6 de feu sur 4 cases à 15 ft, par-dessus les portes. Réflexes DD 18. Brûle aussi vos alliés.',
  },
  pit: {
    kind: 'pit',
    name: 'Fosse à pieux',
    cost: 3,
    text: 'Piège, une fois par vague : Réflexes de base au DD du niveau de votre héros, autant de d6 perforants que ce niveau ; un échec fait tomber. Blesse aussi vos alliés.',
  },
  net: {
    kind: 'net',
    name: 'Filet anti-volants',
    cost: 2,
    text: 'Piège, une fois par vague : le premier ennemi qui passe en volant à 5 ft est pris. Réflexes au DD du niveau de votre héros : raté, il tombe à terre, ne vole plus pendant 2 rounds (tout le combat sur un échec critique). Ne fait rien à qui marche.',
  },
  barrel: {
    kind: 'barrel',
    name: 'Baril incendiaire',
    cost: 2,
    template: 'baril',
    text: 'Détruit, il explose à 10 ft : autant de d6 de feu que le niveau de votre héros, Réflexes de base. Tirez dessus au bon moment : il brûle aussi vos alliés et vos ouvrages.',
  },
  standard: {
    kind: 'standard',
    name: 'Étendard',
    cost: 4,
    template: 'etendard',
    text: 'À 15 ft, vos défenseurs ont +1 de statut à l’attaque.',
  },
  shelf: {
    kind: 'shelf',
    name: 'Étagère à projectiles',
    cost: 4,
    template: 'etagere',
    text: 'Frondes, arbalètes chargées, javelots et feu grégeois. À côté d’elle, vos héros et vos recrues attaquent avec ce qu’ils veulent, pour l’action de l’attaque seulement, même les mains pleines.',
  },
  portcullis: {
    kind: 'portcullis',
    name: 'Herse',
    cost: 4,
    template: 'herse',
    text: 'Sur une porte extérieure : quand elle cède, une grille tombe à sa place. Solidité 10, 40 PV. On voit et on tire à travers.',
  },
};

/** Sous terre, une palissade n'a rien à fermer que les portes ne ferment déjà : on pose un filet. */
export function usefulWork(s: GameState, kind: WorkKind): boolean {
  return kind !== 'palisade' || survivalMapOf(s).outdoor;
}

export const MAX_BALLISTAS = 2;
/** Challenger : une baliste coûte plus cher, et une seule tient avant la vague 5. */
const CHALLENGER_BALLISTA = { cost: 8, second: 5 } as const;

export function maxBallistas(s: GameState): number {
  const next = (s.survival?.wave ?? 0) + 1;
  const most = isChallenger(s) && next < CHALLENGER_BALLISTA.second ? 1 : MAX_BALLISTAS;
  return most + (hasUpgrade(s, 'arbaletes') ? 1 : 0);
}

/** Prix d'un ouvrage dans cette run. Les chausse-trappes reçues en cadeau se posent sans payer. */
export function workCost(s: GameState, kind: WorkKind): number {
  if (kind === 'caltrops' && (s.survival?.stock?.caltrops ?? 0) > 0) return 0;
  const cost = kind === 'ballista' && isChallenger(s) ? CHALLENGER_BALLISTA.cost : WORKS[kind].cost;
  return hasPact(s, 'paille') ? Math.ceil(cost / 2) : cost;
}
export const MAX_CAULDRONS = 3;

/** Ce qui tient sur un wagon (Rogue Riders, lot 1). */
export const ROAD_WORKS: readonly WorkKind[] = [
  'barricade',
  'caltrops',
  'oil',
  'standard',
  'shelf',
];

/** Porte extérieure de cette case, à doubler d'une herse. */
export function gateAt(s: GameState, p: Pos): Creature | undefined {
  return s.creatures.find(
    (c) =>
      c.structure === 'gate' &&
      !c.dead &&
      c.mapId === survivalMapOf(s).id &&
      c.pos.x === p.x &&
      c.pos.y === p.y,
  );
}

/**
 * Chaque arrivée ennemie rejoint-elle le cœur à pied ? Seuls arrêtent les ouvrages qu'un ennemi
 * faible n'entame pas (palissade), les braseros et les ponts coupés.
 */
export function heartReachable(s: GameState, index: MapIndex, extra: readonly Pos[] = []): boolean {
  const run = s.survival;
  const heart = s.creatures.find((c) => c.id === run?.heartId);
  if (!heart) return true;
  const solid = new Set<number>();
  for (const c of s.creatures)
    if (
      c.mapId === index.def.id &&
      !c.dead &&
      (c.structure === 'palisade' ||
        c.structure === 'brazier' ||
        c.structure === 'ballista' ||
        c.structure === 'cauldron' ||
        c.structure === 'barrel' ||
        c.structure === 'standard' ||
        c.structure === 'shelf' ||
        c.structure === 'gap' ||
        c.structure === 'lever')
    )
      solid.add(index.keyOf(c.pos));
  for (const p of extra) solid.add(index.keyOf(p));
  const start = index.cellAtPos(heart.pos);
  if (!start) return true;
  const seen = new Set<number>([index.keyOf(start)]);
  const queue: Cell[] = [start];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (!at) break;
    for (const n of neighborsOf(index, at)) {
      const key = index.keyOf(n.cell);
      if (seen.has(key) || solid.has(key)) continue;
      seen.add(key);
      queue.push(n.cell);
    }
  }
  return Object.entries(index.def.spawns)
    .filter(([name]) => name.startsWith('vague-'))
    .every(([, p]) => seen.has(index.keyOf(p)));
}

/** Pourquoi on ne peut pas bâtir ici, ou null. */
export function workProblem(s: GameState, world: World, kind: WorkKind, p: Pos): string | null {
  const run = s.survival;
  if (!run?.works) return 'Pas de construction dans cette run.';
  if (s.combat || run.phase !== 'prep') return 'On bâtit entre les vagues.';
  const def = WORKS[kind];
  if (!def) return 'Ouvrage inconnu.';
  if (s.road && !ROAD_WORKS.includes(kind)) return 'Pas sur un wagon.';
  if (s.road && (!['crew', 'halt', 'approach'].includes(s.road.step) || !onConvoy(p)))
    return 'On bâtit sur le convoi, avant le départ.';
  // Depuis le 02/01/2027, la ferraille ne se dépense qu'à l'atelier (road/stalls.ts).
  if (s.road?.step === 'halt' && s.road.trip && !stallOpen(s, 'atelier'))
    return 'Il faut trouver l’atelier.';
  if (kind === 'palisade' && !usefulWork(s, kind)) return 'Inutile sous terre.';
  if (run.works.points < workCost(s, kind)) return 'Pas assez de pièces de construction.';
  const map = survivalMapOf(s);
  const index = world.maps[map.id];
  if (kind === 'portcullis') {
    const gate = gateAt(s, p);
    if (!gate) return 'La herse se pose sur une porte extérieure.';
    return run.works.herses?.some((h) => h.id === gate.id) ? 'Cette porte a déjà sa herse.' : null;
  }
  // La baliste et le chaudron se posent aussi sur un toit ; le reste, au sol.
  const onRoof = kind === 'ballista' || kind === 'oil';
  const cell = index?.cellAt(p.x, p.y, onRoof ? p.layer : 0);
  if (!index || !cell || !cell.walkable || (p.layer !== 0 && !onRoof))
    return 'On bâtit sur le sol praticable.';
  const count = (structure: string): number =>
    s.creatures.filter((c) => c.structure === structure).length;
  if (kind === 'ballista' && count('ballista') >= maxBallistas(s))
    return maxBallistas(s) < MAX_BALLISTAS
      ? `Une seule baliste avant la vague ${CHALLENGER_BALLISTA.second} en Challenger.`
      : `${maxBallistas(s)} balistes au plus.`;
  if (kind === 'oil' && count('cauldron') >= MAX_CAULDRONS)
    return `${MAX_CAULDRONS} chaudrons au plus.`;
  if (s.creatures.some((c) => c.mapId === map.id && !c.dead && c.pos.x === p.x && c.pos.y === p.y))
    return 'La case est occupée.';
  if ((s.traps ?? []).some((t) => t.mapId === map.id && t.pos.x === p.x && t.pos.y === p.y))
    return 'Il y a un piège ici.';
  for (const [name, a] of Object.entries(index.def.spawns))
    if (
      name.startsWith('vague-') &&
      Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) < spawnGap(kind)
    )
      return 'Trop près d’une arrivée ennemie.';
  if (kind === 'caltrops' || kind === 'pit' || kind === 'net')
    return (s.traps ?? []).length >= MAX_TRAPS ? `${MAX_TRAPS} pièges au plus.` : null;
  if (cell.stairs) return 'Pas sur un escalier.';
  if (run.works.placed.length >= MAX_WORKS) return `${MAX_WORKS} ouvrages au plus.`;
  if (kind !== 'barricade' && !heartReachable(s, index, [{ x: p.x, y: p.y, layer: p.layer }]))
    return 'Il doit rester un chemin jusqu’au cœur (porte ou barricade).';
  return null;
}

export function buildWork(ctx: Ctx, intent: Extract<Intent, { type: 'buildWork' }>): void {
  const s = ctx.s;
  const run = s.survival;
  const problem = workProblem(s, ctx.world, intent.kind, intent.pos);
  if (problem || !run?.works) fail('not_allowed', problem ?? 'Pas de construction.');
  const def = WORKS[intent.kind];
  const cost = workCost(s, intent.kind);
  const mapId = survivalMapOf(s).id;
  const pos: Pos = { x: intent.pos.x, y: intent.pos.y, layer: intent.pos.layer };
  let n = 1;
  const gate = intent.kind === 'portcullis' ? gateAt(s, pos) : undefined;
  if (gate) {
    const herse = { id: gate.id, templateId: gate.templateId, name: gate.name };
    run.works = { ...run.works, herses: [...(run.works.herses ?? []), herse] };
  } else if (!def.template) {
    // Un piège offert ne se reprend pas contre une pièce : il n'en a pas coûté.
    const mark = cost === 0 ? 'offert' : 'bati';
    if (cost === 0) run.stock = { caltrops: Math.max(0, (run.stock?.caltrops ?? 0) - 1) };
    while ((s.traps ?? []).some((t) => t.id === `${mark}-${n}`)) n++;
    s.traps = [
      ...(s.traps ?? []),
      {
        id: `${mark}-${n}`,
        kind: intent.kind === 'pit' || intent.kind === 'net' ? intent.kind : 'caltrops',
        mapId,
        pos,
      },
    ];
  } else {
    const t = ctx.world.templates[def.template];
    if (!t) fail('not_allowed', 'Ouvrage introuvable.');
    while (s.creatures.some((c) => c.id === `bati-${n}`)) n++;
    const built = newCreature(t, `bati-${n}`, def.name, mapId, pos, 'fortin');
    // Pacte « Bâtisseur pressé » : moitié prix, moitié moins solide.
    if (hasPact(s, 'paille')) {
      built.bonusHp = -Math.floor(t.hpMax / 2);
      built.hp += built.bonusHp;
    }
    s.creatures.push(built);
    run.works = { ...run.works, placed: [...run.works.placed, `bati-${n}`] };
  }
  run.works = { ...run.works, points: run.works.points - cost };
  forgetVision(s);
  log(ctx, 'info', `${def.name} : posé (${run.works.points} pièces de construction restantes).`);
}

/** Reprendre un ouvrage ou un piège posé par le joueur : ses pièces reviennent. */
export function removeWork(ctx: Ctx, intent: Extract<Intent, { type: 'removeWork' }>): void {
  const s = ctx.s;
  const run = s.survival;
  if (!run?.works || s.combat || run.phase !== 'prep')
    fail('not_allowed', 'On démonte entre les vagues.');
  const placed = run.works.placed;
  const p = intent.pos;
  const c = s.creatures.find((x) => placed.includes(x.id) && x.pos.x === p.x && x.pos.y === p.y);
  const trap = (s.traps ?? []).find(
    (t) => t.id.startsWith('bati-') && t.pos.x === p.x && t.pos.y === p.y,
  );
  const gate = gateAt(s, p);
  const herse = run.works.herses?.find((h) => h.id === gate?.id);
  const def = c
    ? Object.values(WORKS).find((w) => w.template === c.templateId)
    : trap
      ? WORKS[trap.kind]
      : herse
        ? WORKS.portcullis
        : undefined;
  if (!def) fail('invalid_target', 'On ne reprend que ce qu’on a construit.');
  if (herse && gate && !c && !trap && gate.templateId !== herse.templateId)
    fail('not_allowed', 'Réparez d’abord cette porte.');
  // Challenger : un ouvrage abîmé ne rend qu'une partie de ses pièces.
  const price = trap || def.kind === 'caltrops' ? def.cost : workCost(s, def.kind);
  const max = c ? repairedHp(s, c.structure, maxHpOf(ctx.world, c)) : 1;
  const back =
    c && (c.dead || c.hp < max) ? Math.floor((price * (c.dead ? 0 : c.hp)) / max) : price;
  if (c) s.creatures = s.creatures.filter((x) => x.id !== c.id);
  else if (trap) s.traps = (s.traps ?? []).filter((t) => t.id !== trap.id);
  run.works = {
    ...run.works,
    points: run.works.points + back,
    placed: placed.filter((id) => id !== c?.id),
  };
  if (herse && !c && !trap)
    run.works.herses = (run.works.herses ?? []).filter((h) => h.id !== herse.id);
  forgetVision(s);
  log(ctx, 'info', `${def.name} : repris (${run.works.points} pièces de construction).`);
}

// ---------------------------------------------------------------------------------------------
// Améliorations (inventions du jeu)
// ---------------------------------------------------------------------------------------------

/** Renforcer le cœur : +20 PV au maximum, mais 3 PV rendus seulement (décision du 26/12/2026). */
export const HEART_UPGRADE = { cost: 6, hp: 20, heal: 3, most: 5 } as const;
export const PLATE = { cost: 2, hp: 20, hardness: 3 } as const;
/** Combien de ces ouvrages sont debout, et combien au plus (null : pas de limite propre). */
export function workCount(s: GameState, kind: WorkKind): { have: number; most: number } | null {
  const count = (x: string): number =>
    s.creatures.filter((c) => c.structure === x && !c.dead).length;
  if (kind === 'ballista') return { have: count('ballista'), most: maxBallistas(s) };
  if (kind === 'oil') return { have: count('cauldron'), most: MAX_CAULDRONS };
  if (kind === 'pit' || kind === 'caltrops' || kind === 'net')
    return { have: (s.traps ?? []).length, most: MAX_TRAPS };
  return null;
}

const PLATABLE: readonly string[] = [
  'gate',
  'door',
  'palisade',
  'barricade',
  'ballista',
  'cauldron',
];

function prepWorks(
  ctx: Ctx,
  cost: number,
): NonNullable<NonNullable<GameState['survival']>['works']> {
  const run = ctx.s.survival;
  if (!run?.works || ctx.s.combat || run.phase !== 'prep')
    fail('not_allowed', 'On améliore ses défenses entre les vagues.');
  if (run.works.points < cost) fail('not_allowed', 'Pas assez de pièces de construction.');
  return run.works;
}

function pay(ctx: Ctx, cost: number): void {
  const run = ctx.s.survival;
  if (run?.works) run.works = { ...run.works, points: run.works.points - cost };
}

/** Mode sans fin : le cœur grandit avec le magicien, à chaque niveau après le 5e. */
export const HEART_PER_LEVEL = 60;

/** Renforts du cœur déjà payés (sans ce que les niveaux lui ont donné). */
export function heartUpgrades(s: GameState): number {
  const heart = s.creatures.find((c) => c.id === s.survival?.heartId);
  const byLevel = HEART_PER_LEVEL * Math.max(0, (s.survival?.level ?? 3) - 5);
  return Math.max(0, ((heart?.bonusHp ?? 0) - byLevel) / HEART_UPGRADE.hp);
}

/** Le cœur, chaque fois +20 PV (cinq fois au plus). */
export function reinforceHeart(ctx: Ctx): void {
  prepWorks(ctx, HEART_UPGRADE.cost);
  const heart = ctx.s.creatures.find((c) => c.id === ctx.s.survival?.heartId);
  if (!heart) fail('not_allowed', 'Pas de cœur à renforcer.');
  if (heartUpgrades(ctx.s) >= HEART_UPGRADE.most)
    fail('not_allowed', 'Le cœur est déjà renforcé au maximum.');
  pay(ctx, HEART_UPGRADE.cost);
  growHeart(ctx);
}

/** +20 PV au maximum du cœur (et 3 rendus) ; faux s'il est déjà renforcé cinq fois. */
export function growHeart(ctx: Ctx): boolean {
  const heart = ctx.s.creatures.find((c) => c.id === ctx.s.survival?.heartId);
  if (!heart || heartUpgrades(ctx.s) >= HEART_UPGRADE.most) return false;
  heart.bonusHp = (heart.bonusHp ?? 0) + HEART_UPGRADE.hp;
  heart.hp = Math.min(
    repairedHp(ctx.s, 'heart', maxHpOf(ctx.world, heart)),
    heart.hp + HEART_UPGRADE.heal,
  );
  log(ctx, 'info', `${heart.name} renforcé : ${maxHpOf(ctx.world, heart)} PV au maximum.`);
  return true;
}

/** L'ouvrage de cette case que l'on peut ferrer, ou pourquoi on ne peut pas. */
export function plateTarget(
  s: GameState,
  p: { x: number; y: number },
): { work?: Creature; problem?: string } {
  const c = s.creatures.find(
    (x) => PLATABLE.includes(x.structure ?? '') && x.pos.x === p.x && x.pos.y === p.y,
  );
  if (!c) return { problem: 'On ferre une porte, une palissade, une barricade ou un engin.' };
  if (c.dead) return { problem: 'Réparez-le d’abord.' };
  if (c.plated) return { problem: 'Déjà ferré.' };
  if ((s.survival?.works?.points ?? 0) < PLATE.cost)
    return { problem: 'Pas assez de pièces de construction.' };
  return { work: c };
}

/** Ferrer un ouvrage : +20 PV et +3 de Solidité, jusqu'à la fin de la run. */
export function plateWork(ctx: Ctx, intent: Extract<Intent, { type: 'plateWork' }>): void {
  prepWorks(ctx, PLATE.cost);
  const { work, problem } = plateTarget(ctx.s, intent.pos);
  if (!work) fail('invalid_target', problem ?? 'Rien à ferrer ici.');
  pay(ctx, PLATE.cost);
  work.plated = true;
  work.bonusHp = (work.bonusHp ?? 0) + PLATE.hp;
  work.hp += PLATE.hp;
  log(ctx, 'info', `${work.name} : ferré (+${PLATE.hp} PV, Solidité +${PLATE.hardness}).`);
}

/** Pourquoi on ne peut pas poster un garde sur cette case, ou null. */
export function postProblem(s: GameState, world: World, guardId: string, p: Pos): string | null {
  const run = s.survival;
  if (!run || s.combat || run.phase !== 'prep') return 'On poste les gardes entre les vagues.';
  const c = s.creatures.find((x) => x.id === guardId);
  if (!c?.npcAlly || c.dead) return 'Ce n’est pas un garde.';
  const map = survivalMapOf(s);
  const cell = world.maps[map.id]?.cellAtPos(p);
  if (!cell?.walkable) return 'Case hors du sol.';
  if (!map.inside(cell)) return 'Un garde ne se poste pas hors de l’enceinte.';
  if (s.creatures.some((x) => x.id !== c.id && x.mapId === map.id && !x.dead && samePos(x.pos, p)))
    return 'La case est occupée.';
  return null;
}

/** Donner un ordre à un garde (ou à tous) pour les vagues à venir ; null : à son idée. */
export function orderGuard(ctx: Ctx, intent: Extract<Intent, { type: 'orderGuard' }>): void {
  const s = ctx.s;
  if (s.combat || s.survival?.phase !== 'prep')
    fail('not_allowed', 'Les ordres se donnent entre les vagues.');
  const order = intent.order;
  if (order !== null && !GUARD_ORDERS[order]) fail('not_allowed', 'Ordre inconnu.');
  const who = s.creatures.filter(
    (c) => c.npcAlly && !c.dead && (intent.guardId === null || c.id === intent.guardId),
  );
  if (who.length === 0) fail('not_allowed', 'Garde inconnu.');
  for (const c of who)
    if (order) c.guardOrder = order;
    else delete c.guardOrder;
}

export const GUARD_ORDERS: Readonly<Record<GuardOrder, { name: string; text: string }>> = {
  hold: { name: 'Tenir', text: 'Ne quitte pas son poste : il frappe et tire de là.' },
  crew: { name: 'Baliste', text: 'Va à une baliste et ne la lâche plus.' },
  charge: { name: 'Charger', text: 'Va au contact de l’ennemi, même hors de l’enceinte.' },
};

/** Barrer une porte : une action (pendant une vague) et une pièce ; l'ennemi doit la briser. */
export const BAR_COST = 1;

/** Poster un garde : il y attend la vague, et y revient après. */
export function placeGuard(ctx: Ctx, intent: Extract<Intent, { type: 'placeGuard' }>): void {
  const why = postProblem(ctx.s, ctx.world, intent.guardId, intent.pos);
  const c = ctx.s.creatures.find((x) => x.id === intent.guardId);
  if (why || !c) fail('not_allowed', why ?? 'Garde inconnu.');
  const { x, y, layer } = intent.pos;
  c.pos = { x, y, layer };
  c.post = { x, y, layer };
  forgetVision(ctx.s);
  log(ctx, 'info', `${c.name} prend son poste.`);
}
