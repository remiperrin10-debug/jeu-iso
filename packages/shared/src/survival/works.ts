/**
 * Construction (mode survie) : entre les vagues, le joueur pose des ouvrages avec un nombre limité
 * de pièces, et reprend ceux qu'il a posés (pièces rendues). Un ouvrage construit est réparé après
 * chaque vague, comme les autres. Une herse double une porte extérieure ; un chaudron se vide une
 * fois par vague (combat/siege.ts). Les pièces servent aussi à réparer pendant la vague.
 *
 * Hypothèses du jeu (pas de règle de Pathfinder) : 12 pièces au départ, 4 de plus par vague ;
 * 24 ouvrages posés au plus ; on ne bâtit pas à moins de 30 ft d'une arrivée ennemie, ni de façon à
 * fermer tout chemin vers le cœur (une porte ou une barricade compte comme un passage : elle cède).
 */
import type { Ctx } from '../combat/core.ts';
import { fail, log, templateOf } from '../combat/core.ts';
import { forgetVision } from '../vision/view.ts';
import { neighborsOf } from '../grid/neighbors.ts';
import type { MapIndex } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { survivalMapOf } from '../maps/survivalMaps.ts';
import { newCreature } from '../state/initialState.ts';
import type { Creature, GameState, Intent, WorkKind, World } from '../state/types.ts';
import { hasRelic } from './relics.ts';
import { MAX_TRAPS } from './shop.ts';
import { hasPact, repairedHp } from './threats.ts';

export const WORK_POINTS_START = 12;
export const WORK_POINTS_PER_WAVE = 4;
export const MAX_WORKS = 24;

/** Pièces gagnées par vague (pacte « Outils rouillés », relique « Enclume naine »). */
export function workPointsPerWave(s: GameState): number {
  return WORK_POINTS_PER_WAVE + (hasRelic(s, 'enclume') ? 2 : 0) - (hasPact(s, 'outils') ? 2 : 0);
}

/** Distance des arrivées ennemies où l'on ne bâtit pas (cases). */
export const WORK_SPAWN_GAP = 6;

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
    text: 'Tir à 120 ft, 3d8 + 4 perforants (2 actions), à recharger (1 action). Un garde vient la servir. Sur le sol, un chemin de ronde ou un toit.',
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
  portcullis: {
    kind: 'portcullis',
    name: 'Herse',
    cost: 4,
    template: 'herse',
    text: 'Sur une porte extérieure : quand elle cède, une grille tombe à sa place. Solidité 10, 40 PV. On voit et on tire à travers.',
  },
};

export const MAX_BALLISTAS = 2;
export const MAX_CAULDRONS = 3;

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
        c.structure === 'gap')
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
  if (run.works.points < def.cost) return 'Pas assez de pièces de construction.';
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
  if (kind === 'ballista' && count('ballista') >= MAX_BALLISTAS)
    return `${MAX_BALLISTAS} balistes au plus.`;
  if (kind === 'oil' && count('cauldron') >= MAX_CAULDRONS)
    return `${MAX_CAULDRONS} chaudrons au plus.`;
  if (s.creatures.some((c) => c.mapId === map.id && !c.dead && c.pos.x === p.x && c.pos.y === p.y))
    return 'La case est occupée.';
  if ((s.traps ?? []).some((t) => t.mapId === map.id && t.pos.x === p.x && t.pos.y === p.y))
    return 'Il y a un piège ici.';
  for (const [name, a] of Object.entries(index.def.spawns))
    if (
      name.startsWith('vague-') &&
      Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) < WORK_SPAWN_GAP
    )
      return 'Trop près d’une arrivée ennemie.';
  if (kind === 'caltrops')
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
  const mapId = survivalMapOf(s).id;
  const pos: Pos = { x: intent.pos.x, y: intent.pos.y, layer: intent.pos.layer };
  let n = 1;
  const gate = intent.kind === 'portcullis' ? gateAt(s, pos) : undefined;
  if (gate) {
    const herse = { id: gate.id, templateId: gate.templateId, name: gate.name };
    run.works = { ...run.works, herses: [...(run.works.herses ?? []), herse] };
  } else if (!def.template) {
    while ((s.traps ?? []).some((t) => t.id === `bati-${n}`)) n++;
    s.traps = [...(s.traps ?? []), { id: `bati-${n}`, kind: 'caltrops', mapId, pos }];
  } else {
    const t = ctx.world.templates[def.template];
    if (!t) fail('not_allowed', 'Ouvrage introuvable.');
    while (s.creatures.some((c) => c.id === `bati-${n}`)) n++;
    s.creatures.push(newCreature(t, `bati-${n}`, def.name, mapId, pos, 'fortin'));
    run.works = { ...run.works, placed: [...run.works.placed, `bati-${n}`] };
  }
  run.works = { ...run.works, points: run.works.points - def.cost };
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
      ? WORKS.caltrops
      : herse
        ? WORKS.portcullis
        : undefined;
  if (!def) fail('invalid_target', 'On ne reprend que ce qu’on a construit.');
  if (herse && gate && !c && !trap && gate.templateId !== herse.templateId)
    fail('not_allowed', 'Réparez d’abord cette porte.');
  // Challenger : un ouvrage abîmé ne rend qu'une partie de ses pièces.
  const max = c ? repairedHp(s, c.structure, templateOf(ctx.world, c).hpMax) : 1;
  const back =
    c && (c.dead || c.hp < max) ? Math.floor((def.cost * (c.dead ? 0 : c.hp)) / max) : def.cost;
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
