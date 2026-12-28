/** Rogue Riders, lot 5 : les petites cartes à pied, dessinées en lettres dans data/foot.ts. */
import { FOOT_IDS, FOOT_MAPS } from '../data/foot.ts';
import type { FootId } from '../data/foot.ts';
import type { MapDef, Pos } from '../grid/types.ts';
import { addSpawn, createDraft, finalizeDraft, patchRect } from './builder.ts';
import type { CellPatch } from './builder.ts';

const LOOKS: Readonly<Record<string, CellPatch>> = {
  '.': {},
  S: {},
  ',': { decor: 'foliage' },
  ':': { terrain: 'difficult' },
  '~': { terrain: 'difficult', decor: 'water' },
  r: { z: 1, walkable: false, decor: 'stone' },
  c: { z: 1, walkable: false, decor: 'wood' },
  W: { z: 1, walkable: false, decor: 'wood' },
  '#': { z: 2, walkable: false, decor: 'stone' },
  _: { decor: 'wood' },
  P: { decor: 'stone' },
  b: { z: 4, walkable: false, decor: 'ruin' },
  R: { z: 3, walkable: false, decor: 'ruin' },
};

/** Endroits à voir : on se tient à côté. */
export function spotsOf(id: FootId): Pos[] {
  const out: Pos[] = [];
  FOOT_MAPS[id].plan.forEach((row, y) =>
    [...row].forEach((g, x) => {
      const n = Number(g);
      if (n >= 1) out[n - 1] = { x, y, layer: 0 };
    }),
  );
  return out;
}

export function buildFoot(id: FootId): MapDef {
  const { plan } = FOOT_MAPS[id];
  const w = plan[0]?.length ?? 0;
  const d = createDraft(id, w, plan.length);
  plan.forEach((row, y) => {
    if (row.length !== w)
      throw new Error(`${id}, ligne ${y} : ${row.length} cases au lieu de ${w}`);
    [...row].forEach((g, x) => {
      const look = Number(g) >= 1 ? { z: 1, walkable: false, decor: 'stone' as const } : LOOKS[g];
      if (!look) throw new Error(`${id} : lettre inconnue ${g}`);
      patchRect(d, x, y, x, y, look);
      if (g === 'S') addSpawn(d, 'depart', x, y);
    });
  });
  return finalizeDraft(d);
}

export const buildFootMaps = (): MapDef[] => FOOT_IDS.map(buildFoot);
