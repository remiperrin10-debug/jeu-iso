/**
 * Lot 8, étape 3 : Escalader (Athlétisme, Player Core p. 234).
 *
 * 1 action (déplacement) : test d'Athlétisme contre le DD de la paroi ; réussite : on monte de
 * 5 ft ; réussite critique : de 10 ft (5 ft de plus par tranche de 20 ft de Vitesse au-delà de
 * 20 ft, à partir de 40 ft) ; échec : on ne progresse pas ; échec critique : on tombe (dégâts
 * contondants égaux à la moitié de la hauteur de chute, à terre). On est pris au dépourvu pendant
 * l'escalade, sauf avec une Vitesse d'escalade (qui dispense aussi du test).
 *
 * Ce qui s'escalade (DD simples du GM Core selon la difficulté de la paroi, hypothèses) :
 *  - une palissade ou une porte debout, vers la case juste derrière (chemin de ronde) : DD 15
 *    (paroi de rondins, « entraîné ») ;
 *  - un mur de pierre (tour, donjon), vers la case derrière, au plus à la hauteur du mur : DD 20
 *    (« expert », petites prises) ;
 *  - une fenêtre large, vers la case derrière : DD 10 (5 ft) ; une meurtrière ne se franchit pas ;
 *  - un rebord de 10 ft ou plus (talus du chemin de ronde…) : DD 15.
 * La créature reste sur sa case jusqu'en haut ; toute autre action interrompt l'escalade (elle
 * redescend sans dommage, hypothèse). Les animaux sans Vitesse d'escalade n'escaladent pas
 * (il faut des mains libres) ; on considère que les autres rangent leur arme le temps de monter
 * (hypothèse : pas d'action pour libérer les mains).
 */
import { rawSkill } from '../data/wornOut.ts';
import { d20For } from './heroPowers2.ts';
import { wornSkillBonus } from '../data/worn.ts';
import { CELL_FEET } from '../constants.ts';
import { samePos, toPos } from '../grid/mapIndex.ts';
import type { Cell, Pos } from '../grid/types.ts';
import { DEGREE_LABELS, degreeOf } from '../rules/checks.ts';
import { mapOf } from '../rules/geometry.ts';
import type { Creature, GameState, World } from '../state/types.ts';
import type { Ctx } from './core.ts';
import { applyDamage, fail, log, occupant, setProne, templateOf } from './core.ts';

export type ClimbKind = 'palisade' | 'ladder' | 'wall' | 'window' | 'ledge';

export interface ClimbOption {
  to: Pos;
  kind: ClimbKind;
  dc: number;
  neededFeet: number;
}

export const CLIMB_DC: Readonly<Record<ClimbKind, number>> = {
  palisade: 15,
  // Une échelle : pas de jet.
  ladder: 0,
  wall: 20,
  window: 10,
  ledge: 15,
};

export const CLIMB_LABELS: Readonly<Record<ClimbKind, string>> = {
  palisade: 'la palissade',
  ladder: 'l’échelle',
  wall: 'le mur',
  window: 'la fenêtre',
  ledge: 'le rebord',
};

const ORTHOGONAL: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** La créature peut-elle escalader (mains, ou Vitesse d'escalade) ? */
export function canClimb(world: World, c: Creature): boolean {
  const t = templateOf(world, c);
  if (t.structure) return false;
  if (t.climbSpeedFeet) return true;
  return !(t.traits ?? []).includes('animal');
}

/** Modificateur d'Athlétisme (Force si la créature n'a pas la compétence). */
export function athleticsOf(world: World, c: Creature): number {
  const t = templateOf(world, c);
  // Lot 10, étape 4 : ceinture de levage : +1 d'objet.
  return (t.athletics ?? rawSkill(t, 'str')) + wornSkillBonus(c, 'athletics') - c.frightened;
}

/** Cases qu'on peut atteindre en escaladant depuis sa case (4 directions). */
export function climbOptions(s: GameState, world: World, c: Creature): ClimbOption[] {
  if (!canClimb(world, c)) return [];
  const index = mapOf(world, c);
  const from = index.cellAtPos(c.pos);
  if (!from) return [];
  const fromFeet = from.z * CELL_FEET;
  const free = (cell: Cell): boolean => cell.walkable && !occupant(s, c.mapId, cell, c.id);
  const out: ClimbOption[] = [];
  for (const [dx, dy] of ORTHOGONAL) {
    const ax = c.pos.x + dx;
    const ay = c.pos.y + dy;
    const a = index.cellAt(ax, ay, 0);
    if (!a) continue;
    const beyond = index.cellsAt(ax + dx, ay + dy);
    const wall = occupant(s, c.mapId, a);
    const h = wall?.structure ? (world.templates[wall.templateId]?.structureHeight ?? 0) : 0;
    // Pardessus une palissade ou une porte debout, vers la case juste derrière.
    if (wall?.structure && h >= 2) {
      const ladder = !!s.survival?.siege?.placed?.includes(wall.id);
      const top = a.z * CELL_FEET + h * CELL_FEET;
      const to = highest(beyond.filter((b) => free(b) && b.z * CELL_FEET <= top));
      if (to)
        out.push({
          to: toPos(to),
          kind: ladder ? 'ladder' : 'palisade',
          dc: ladder ? CLIMB_DC.ladder : CLIMB_DC.palisade,
          neededFeet: Math.max(CELL_FEET, top - fromFeet),
        });
      continue;
    }
    if (wall) continue;
    if (!a.walkable && a.layer === 0) {
      if (a.opening === 'slit') continue;
      const top = a.z * CELL_FEET;
      if (a.opening === 'window') {
        // Par la fenêtre : on retombe à son niveau (pas sur un étage au-dessus).
        const level = [...beyond]
          .filter((b) => free(b) && b.z * CELL_FEET <= top)
          .sort((p, q) => Math.abs(p.z - from.z) - Math.abs(q.z - from.z))[0];
        if (level)
          out.push({
            to: toPos(level),
            kind: 'window',
            dc: CLIMB_DC.window,
            neededFeet: CELL_FEET,
          });
        continue;
      }
      const to = highest(beyond.filter((b) => free(b) && b.z * CELL_FEET <= top));
      if (!to) continue;
      if (top - fromFeet < 2 * CELL_FEET) continue;
      out.push({
        to: toPos(to),
        kind: 'wall',
        dc: CLIMB_DC.wall,
        neededFeet: top - fromFeet,
      });
      continue;
    }
    // Un rebord : une case praticable au moins 10 ft plus haut.
    for (const b of index.cellsAt(ax, ay)) {
      if (!free(b) || b.z - from.z < 2) continue;
      out.push({
        to: toPos(b),
        kind: 'ledge',
        dc: CLIMB_DC.ledge,
        neededFeet: (b.z - from.z) * CELL_FEET,
      });
    }
  }
  return out;
}

function highest(cells: Cell[]): Cell | undefined {
  return [...cells].sort((a, b) => b.z - a.z)[0];
}

/** Progression d'une réussite (critique ou non), selon la Vitesse. */
function climbStep(c: Creature, critical: boolean): number {
  const extra = c.speedFeet >= 40 ? Math.floor((c.speedFeet - 20) / 20) * CELL_FEET : 0;
  return CELL_FEET + extra + (critical ? CELL_FEET : 0);
}

/** Pris au dépourvu pendant l'escalade (sans Vitesse d'escalade). */
export function climbingOffGuard(world: World, c: Creature): boolean {
  return !!c.climb && c.climb.progressFeet > 0 && !templateOf(world, c).climbSpeedFeet;
}

/** Chute pendant l'escalade : dégâts de la moitié de la hauteur, et à terre. */
export function fallDamageAndProne(ctx: Ctx, c: Creature): void {
  const fell = c.climb?.progressFeet ?? 0;
  delete c.climb;
  if (fell > 0) {
    const dmg = Math.floor(fell / 2);
    log(ctx, 'damage', `${c.name} tombe de ${fell} ft : ${dmg} dégâts contondants.`);
    applyDamage(ctx, c, dmg, false, 0, 'bludgeoning');
  }
  const now = ctx.s.creatures.find((x) => x.id === c.id);
  if (now && !now.dead) setProne(ctx, now, 'tombe');
}

/** Une action Escalader (le coût est payé par l'appelant). */
export function climbAction(ctx: Ctx, c: Creature, to: Pos): void {
  const option = climbOptions(ctx.s, ctx.world, c).find((o) => samePos(o.to, to));
  if (!option) fail('not_allowed', 'Rien à escalader vers cette case.');
  const t = templateOf(ctx.world, c);
  const climb =
    c.climb && samePos(c.climb.to, option.to)
      ? c.climb
      : { to: option.to, progressFeet: 0, neededFeet: option.neededFeet };
  climb.neededFeet = option.neededFeet;
  const what = CLIMB_LABELS[option.kind];
  if (t.climbSpeedFeet) {
    climb.progressFeet += t.climbSpeedFeet;
    log(ctx, 'info', `${c.name} grimpe ${what} (Vitesse d'escalade).`);
  } else if (option.kind === 'ladder') {
    climb.progressFeet += climbStep(c, true);
    log(ctx, 'info', `${c.name} monte à l’échelle.`);
  } else {
    const natural = d20For(ctx, c, 'act');
    const mod = athleticsOf(ctx.world, c);
    const total = natural + mod;
    const degree = degreeOf(total, option.dc, natural);
    ctx.events.push({
      type: 'roll',
      creatureId: c.id,
      detail: { label: 'Escalader', natural, modifier: mod, total, dc: option.dc, degree },
    });
    log(
      ctx,
      'roll',
      `${c.name} escalade ${what} : Athlétisme d20 ${natural} ${mod >= 0 ? '+' : '−'}${Math.abs(mod)} = ${total} contre DD ${option.dc} → ${DEGREE_LABELS[degree]}.`,
    );
    if (degree === 'critFailure') {
      c.climb = climb;
      fallDamageAndProne(ctx, c);
      return;
    }
    if (degree === 'success' || degree === 'critSuccess')
      climb.progressFeet += climbStep(c, degree === 'critSuccess');
  }
  if (climb.progressFeet < climb.neededFeet) {
    c.climb = climb;
    ctx.events.push({
      type: 'conditionChanged',
      creatureId: c.id,
      text: `Escalade ${Math.min(climb.progressFeet, climb.neededFeet)}/${climb.neededFeet} ft`,
    });
    return;
  }
  // En haut : la créature passe de l'autre côté.
  if (occupant(ctx.s, c.mapId, option.to, c.id))
    fail('destination_occupied', 'La case d’arrivée est occupée.');
  const start = toPos(c.pos);
  delete c.climb;
  c.pos = toPos(option.to);
  c.cover = 'none';
  ctx.events.push({
    type: 'moved',
    characterId: c.id,
    path: [start, c.pos],
    costFeet: 0,
    strides: 1,
  });
  log(ctx, 'info', `${c.name} franchit ${what}.`);
}

/** Toute autre action interrompt l'escalade : la créature redescend (sans dommage). */
export function abandonClimb(ctx: Ctx, creatureId: string, intentType: string): void {
  if (intentType === 'climb' || intentType === 'react') return;
  const c = ctx.s.creatures.find((x) => x.id === creatureId);
  if (!c?.climb) return;
  delete c.climb;
  log(ctx, 'info', `${c.name} redescend.`);
}

/** Lot 8, étape 3 : l'escalade s'arrête si la créature tombe à terre ou perd connaissance. */
export function clearBrokenClimbs(ctx: Ctx): void {
  for (const c of ctx.s.creatures) {
    if (c.climb && (c.dead || c.unconscious || c.prone || c.asleep)) delete c.climb;
  }
}
