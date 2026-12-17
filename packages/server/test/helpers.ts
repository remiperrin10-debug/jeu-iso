import { PGlite } from '@electric-sql/pglite';
import type { Queryable, Store } from '../src/store.ts';
import { MemoryStore, SqlStore } from '../src/store.ts';

/** Postgres complet en mémoire (PGlite) : même SQL que Neon, sans réseau. */
export function pgliteQueryable(): Queryable {
  const db = new PGlite();
  return {
    query: async (text, params) => {
      const r = await db.query<Record<string, unknown>>(text, params as unknown[] | undefined);
      return { rows: r.rows, affectedRows: r.affectedRows };
    },
    exec: (sql) => db.exec(sql),
  };
}

export const STORES: [string, () => Promise<Store>][] = [
  [
    'mémoire',
    async () => {
      const s = new MemoryStore();
      await s.init();
      return s;
    },
  ],
  [
    'postgres (PGlite)',
    async () => {
      const s = new SqlStore(pgliteQueryable());
      await s.init();
      return s;
    },
  ],
];
