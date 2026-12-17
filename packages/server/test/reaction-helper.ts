/**
 * Prépare une partie où une Frappe réactive de Kael attend une réponse : un gobelin, à son
 * contact, s'éloigne pendant son tour.
 */
import type { GameState, Intent, Pos, World } from '@jeu-iso/shared';
import { applyIntent } from '@jeu-iso/shared';
import type { PartieGame } from '../src/game.ts';

const cheb = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function pendingReactionState(world: World, g: PartieGame): GameState {
  const goblin = g.state.creatures.find((c) => c.side === 'enemy');
  if (!goblin) throw new Error('pas de gobelin');
  const started = applyIntent(g.state, { type: 'engage', targetId: goblin.id }, world);
  if (!started.ok) throw new Error(started.message);
  const base = started.state;
  const kael = base.creatures.find((c) => c.id === 'kael');
  const index = world.maps[base.mapId];
  if (!kael || !index) throw new Error('kael');
  const taken = (x: number, y: number) =>
    base.creatures.some((c) => c.hp > 0 && c.pos.x === x && c.pos.y === y);
  const free = (x: number, y: number) =>
    (index.cellsAt(x, y) ?? []).find(
      (c) => c.walkable && c.layer === kael.pos.layer && !taken(x, y),
    );
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const a = free(kael.pos.x + dx, kael.pos.y + dy);
      if (!a) continue;
      for (let ex = -1; ex <= 1; ex++)
        for (let ey = -1; ey <= 1; ey++) {
          const b = free(a.x + ex, a.y + ey);
          if (!b || cheb(b, kael.pos) < 2) continue;
          const s: GameState = JSON.parse(JSON.stringify(base)) as GameState;
          const gob = s.creatures.find((c) => c.id === goblin.id);
          if (!gob || !s.combat) continue;
          gob.pos = { x: a.x, y: a.y, layer: a.layer };
          s.combat.activeId = gob.id;
          s.combat.actionsLeft = 3;
          s.combat.reactionAvailable.kael = true;
          s.askReactions = true;
          const flee: Intent = {
            type: 'stride',
            creatureId: gob.id,
            path: [gob.pos, { x: b.x, y: b.y, layer: b.layer }],
          };
          const r = applyIntent(s, flee, world);
          if (r.ok && r.state.pendingReaction?.question.creatureId === 'kael') return r.state;
        }
    }
  throw new Error('aucune position trouvée');
}
