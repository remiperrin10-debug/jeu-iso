/**
 * Connexion Postgres (Neon) — facultative, comme dans Epic Table.
 * DATABASE_URL : chaîne « pooled » (nom d'hôte en -pooler) fournie par Neon.
 * Sans DATABASE_URL, le serveur garde comptes et parties en mémoire (perdus au redémarrage).
 * On n'écrit jamais la chaîne de connexion dans les journaux.
 */
import pg from 'pg';
import type { Queryable, Store } from './store.ts';
import { MemoryStore, SqlStore } from './store.ts';

export function pgQueryable(connectionString: string): Queryable & { end(): Promise<void> } {
  // Neon donne « sslmode=require » : pg le traite déjà comme verify-full ; on l'écrit tel quel.
  const url = connectionString.replace(/([?&])sslmode=require\b/, '$1sslmode=verify-full');
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000,
  });
  pool.on('error', (e: Error & { code?: string }) =>
    console.error('[base] connexion inactive perdue :', e.code ?? e.message),
  );
  return {
    query: async (text, params) => {
      const r = await pool.query(text, params as unknown[] | undefined);
      return { rows: r.rows as Record<string, unknown>[], rowCount: r.rowCount };
    },
    // Une migration s'exécute sur une seule connexion ; en cas d'erreur on annule la transaction
    // avant de rendre la connexion au groupe.
    exec: async (sql) => {
      const client = await pool.connect();
      try {
        await client.query(sql);
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}

/** Choisit le stockage selon l'environnement et l'initialise (migrations). */
export async function openStore(env: NodeJS.ProcessEnv = process.env): Promise<Store> {
  const url = env.DATABASE_URL ?? '';
  if (!url) {
    console.warn(
      '[base] pas de DATABASE_URL : comptes et parties en mémoire, perdus au redémarrage du serveur.',
    );
    const m = new MemoryStore();
    await m.init();
    return m;
  }
  const store = new SqlStore(pgQueryable(url));
  // Neon peut mettre quelques secondes à se réveiller : on réessaie.
  for (let attempt = 1; ; attempt++) {
    try {
      const t0 = Date.now();
      await store.init();
      console.log(`[base] Postgres prêt en ${Date.now() - t0} ms`);
      return store;
    } catch (e) {
      const code = (e as { code?: string; message?: string }).code ?? (e as Error).message;
      // On ne joint pas l'erreur d'origine : elle pourrait citer l'adresse de la base dans les journaux.
      // eslint-disable-next-line preserve-caught-error
      if (attempt >= 5) throw new Error(`Base de données injoignable : ${code}`);
      console.error(`[base] indisponible (${code}), nouvel essai dans 5 s`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
