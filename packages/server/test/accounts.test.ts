import { beforeEach, describe, expect, it } from 'vitest';
import { Accounts, checkPassword, hashPassword, resetLimits, sha } from '../src/accounts.ts';
import type { Store } from '../src/store.ts';
import { MAX_POINTS, SqlStore, roadTable } from '../src/store.ts';
import { STORES, pgliteQueryable } from './helpers.ts';

describe('mots de passe', () => {
  it('scrypt avec sel : deux empreintes différentes, vérification correcte', async () => {
    const a = await hashPassword('secret12');
    const b = await hashPassword('secret12');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await checkPassword('secret12', a)).toBe(true);
    expect(await checkPassword('secret13', a)).toBe(false);
    expect(await checkPassword('x', 'n’importe quoi')).toBe(false);
  });
});

describe.each(STORES)('comptes et parties — %s', (_name, make) => {
  let store: Store;
  let acc: Accounts;
  beforeEach(async () => {
    resetLimits();
    store = await make();
    acc = new Accounts(store);
  });

  it('inscription : premier compte administrateur, pseudo unique sans tenir compte de la casse', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    expect(a.ok && a.user.admin).toBe(true);
    const b = await acc.register('Bob', 'secret12', '1');
    expect(b.ok && b.user.admin).toBe(false);
    const c = await acc.register('rémi', 'autre123', '1');
    expect(c).toEqual({ ok: false, error: 'Ce pseudo est déjà pris.' });
  });

  it('règles de pseudo et de mot de passe', async () => {
    expect((await acc.register('a', 'secret12', '1')).ok).toBe(false);
    expect((await acc.register('Bob<script>', 'secret12', '1')).ok).toBe(false);
    expect((await acc.register('Bob', '123', '1')).ok).toBe(false);
    expect((await acc.register("  Jean-Luc O'Neil  ", 'secret12', '1')).ok).toBe(true);
  });

  it('connexion, session reprise, déconnexion ; le jeton n’est gardé qu’en empreinte', async () => {
    await acc.register('Bob', 'secret12', '1');
    expect((await acc.login('bob', 'mauvais', '2')).ok).toBe(false);
    expect((await acc.login('Inconnu', 'secret12', '2')).ok).toBe(false);
    const r = await acc.login('bob', 'secret12', '2');
    if (!r.ok) throw new Error(r.error);
    expect(r.user.pseudo).toBe('Bob');
    expect(await acc.resume(r.token)).toEqual(r.user);
    // Le stockage ne connaît que l'empreinte : le jeton en clair n'ouvre rien s'il est pris pour une empreinte.
    expect(await store.resumeSession(r.token, 60)).toBeNull();
    expect(await store.resumeSession(sha(r.token), 60)).toBe(r.user.id);
    await acc.logout(r.token);
    expect(await acc.resume(r.token)).toBeNull();
    expect(await acc.resume('court')).toBeNull();
  });

  it('trop d’essais de connexion : blocage', async () => {
    await acc.register('Bob', 'secret12', '1');
    for (let i = 0; i < 8; i++) await acc.login('Bob', 'faux', `ip${i}`);
    expect(await acc.login('Bob', 'secret12', 'ip-x')).toEqual({
      ok: false,
      error: "Trop d'essais. Patiente 15 minutes avant de réessayer.",
    });
  });

  it('changer de mot de passe déconnecte les autres appareils', async () => {
    const a = await acc.register('Bob', 'secret12', '1');
    if (!a.ok) throw new Error();
    const other = await acc.login('Bob', 'secret12', '1');
    if (!other.ok) throw new Error();
    expect((await acc.changePassword(a.user.id, 'faux', 'nouveau1', a.token)).ok).toBe(false);
    expect((await acc.changePassword(a.user.id, 'secret12', 'nouveau1', a.token)).ok).toBe(true);
    expect(await acc.resume(a.token)).not.toBeNull();
    expect(await acc.resume(other.token)).toBeNull();
    expect((await acc.login('Bob', 'nouveau1', '1')).ok).toBe(true);
  });

  it('administration : réinitialiser un mot de passe, rôles', async () => {
    const admin = await acc.register('Admin', 'secret12', '1');
    const bob = await acc.register('Bob', 'secret12', '1');
    if (!admin.ok || !bob.ok) throw new Error();
    expect((await acc.adminReset(bob.user.id, 'oubli123')).ok).toBe(true);
    expect(await acc.resume(bob.token)).toBeNull();
    expect((await acc.login('Bob', 'oubli123', '1')).ok).toBe(true);
    expect((await acc.adminRole(admin.user.id, false, admin.user.id)).ok).toBe(false);
    expect((await acc.adminRole(bob.user.id, true, admin.user.id)).ok).toBe(true);
    expect(await acc.isAdmin(bob.user.id)).toBe(true);
    expect((await acc.adminUsers()).map((u) => u.pseudo)).toEqual(['Admin', 'Bob']);
  });

  it('parties : création, code unique, sauvegarde, liste par joueur, suppression', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    const b = await acc.register('Bob', 'secret12', '1');
    if (!a.ok || !b.ok) throw new Error();
    expect(await store.createPartie('ABCD', a.user.id, { n: 1 })).toBe(true);
    expect(await store.createPartie('ABCD', b.user.id, { n: 2 })).toBe(false);
    expect((await store.getPartie('ABCD'))?.players).toEqual([a.user.id]);
    await store.savePartie('ABCD', { n: 3 }, [a.user.id, b.user.id]);
    const row = await store.getPartie('ABCD');
    expect(row?.data).toEqual({ n: 3 });
    expect((await store.listPartiesOf(b.user.id)).map((p) => p.code)).toEqual(['ABCD']);
    expect(await store.listPartiesOf(999)).toEqual([]);
    expect(await store.deleteOldParties(30)).toBe(0);
    await store.deletePartie('ABCD');
    expect(await store.getPartie('ABCD')).toBeNull();
  });

  it('lot 6 : parties solo et points de sauvegarde (20 gardés, effacés avec la partie)', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    if (!a.ok) throw new Error();
    expect(await store.createPartie('SOLO', a.user.id, { n: 1 }, 'solo')).toBe(true);
    expect(await store.createPartie('MULT', a.user.id, { n: 1 })).toBe(true);
    expect((await store.getPartie('SOLO'))?.mode).toBe('solo');
    expect((await store.getPartie('MULT'))?.mode).toBe('multi');
    const ids: number[] = [];
    for (let i = 1; i <= MAX_POINTS + 2; i++)
      ids.push(await store.createPoint('SOLO', `Point ${i}`, a.user.id, { i }));
    await store.createPoint('MULT', 'Autre', a.user.id, { i: 0 });
    const list = await store.listPoints('SOLO');
    expect(list).toHaveLength(MAX_POINTS);
    expect(list[0]).toMatchObject({
      name: `Point ${MAX_POINTS + 2}`,
      code: 'SOLO',
      createdBy: a.user.id,
    });
    expect(list.at(-1)?.name).toBe('Point 3');
    expect(await store.getPoint(ids[0] ?? 0)).toBeNull();
    expect((await store.getPoint(ids.at(-1) ?? 0))?.data).toEqual({ i: MAX_POINTS + 2 });
    await store.deletePoint(ids.at(-1) ?? 0);
    expect(await store.listPoints('SOLO')).toHaveLength(MAX_POINTS - 1);
    await store.deletePartie('SOLO');
    expect(await store.listPoints('SOLO')).toEqual([]);
    expect(await store.listPoints('MULT')).toHaveLength(1);
  });

  it('lot 7, étape 4 : tableau des scores (vague, puis XP ; une seule ligne par run)', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    const b = await acc.register('Bob', 'secret12', '1');
    if (!a.ok || !b.ok) throw new Error();
    const base = { hero: { name: 'Fenn' }, reason: 'Le cœur du fortin est détruit.' };
    const add = (
      code: string,
      userId: number,
      pseudo: string,
      wave: number,
      xp: number,
      won = false,
    ) =>
      store.addScore({
        ...base,
        code,
        userId,
        pseudo,
        wave,
        xp,
        won,
        kills: wave * 4,
        ...(won ? { reason: null } : {}),
      });
    expect(await add('AAAA', a.user.id, 'Rémi', 7, 500)).toBe(true);
    expect(await add('AAAA', a.user.id, 'Rémi', 9, 900)).toBe(false);
    expect(await add('BBBB', b.user.id, 'Bob', 7, 650)).toBe(true);
    expect(await add('CCCC', b.user.id, 'Bob', 10, 1200, true)).toBe(true);
    expect(await add('DDDD', a.user.id, 'Rémi', 10, 1500)).toBe(true);
    expect(await add('EEEE', a.user.id, 'Rémi', 7, 650)).toBe(true);
    const list = await store.listScores(10);
    expect(list.map((x) => x.code)).toEqual(['CCCC', 'DDDD', 'BBBB', 'EEEE', 'AAAA']);
    expect(list[0]).toMatchObject({
      won: true,
      reason: null,
      pseudo: 'Bob',
      hero: { name: 'Fenn' },
    });
    expect(await store.scoreOf('EEEE')).toMatchObject({ rank: 3, total: 5 });
    expect(await store.scoreOf('AAAA')).toMatchObject({ rank: 5, total: 5 });
    expect(await store.scoreOf('ZZZZ')).toBeNull();
    expect(await store.listScores(2)).toHaveLength(2);
    // Mode Challenger : un classement à part.
    const hard = { ...base, kills: 3, won: false, hero: { name: 'Fenn', challenger: true } };
    const who = { userId: a.user.id, pseudo: 'Rémi' };
    await store.addScore({ ...hard, ...who, code: 'FFFF', wave: 3, xp: 90 });
    await store.addScore({ ...hard, ...who, code: 'GGGG', wave: 4, xp: 120 });
    expect((await store.listScores(10)).map((x) => x.code)).not.toContain('FFFF');
    expect((await store.listScores(10, true)).map((x) => x.code)).toEqual(['GGGG', 'FFFF']);
    expect(await store.scoreOf('FFFF')).toMatchObject({ rank: 2, total: 2 });
    // Paliers : le plus haut passe devant à résultat égal ; seules les victoires ouvrent le suivant.
    const third = { ...hard, hero: { name: 'Fenn', challenger: true, tier: 3 } };
    await store.addScore({ ...third, ...who, code: 'HHHH', wave: 2, xp: 40 });
    expect(await store.bestTier(a.user.id)).toBe(0);
    const second = { ...hard, won: true, reason: null };
    await store.addScore({
      ...second,
      ...who,
      hero: { name: 'Fenn', challenger: true, tier: 2 },
      code: 'IIII',
      wave: 10,
      xp: 900,
    });
    expect((await store.listScores(10, true)).map((x) => x.code)).toEqual([
      'IIII',
      'HHHH',
      'GGGG',
      'FFFF',
    ]);
    expect(await store.scoreOf('GGGG')).toMatchObject({ rank: 3, total: 4 });
    expect(await store.bestTier(a.user.id)).toBe(2);
    expect(await store.bestTier(b.user.id)).toBe(0);
    expect(await store.scoreOf('AAAA')).toMatchObject({ rank: 5, total: 5 });
  });

  it('héros : ce que les runs ont ouvert, et les réponses gardées une seule fois', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    const b = await acc.register('Ana', 'secret12', '2');
    if (!a.ok || !b.ok) throw new Error('inscription');
    const run = { userId: a.user.id, pseudo: 'Rémi', kills: 3, xp: 90, hero: null };
    const none = { fifth: false, wins: 0, answers: [] };
    expect(await store.heroRecord(a.user.id)).toEqual(none);
    await store.addScore({ ...run, code: 'AAAA', wave: 5, won: false, reason: 'mort' });
    expect((await store.heroRecord(a.user.id)).fifth).toBe(false);
    await store.addScore({ ...run, code: 'BBBB', wave: 6, won: false, reason: 'mort' });
    expect(await store.heroRecord(a.user.id)).toEqual({ ...none, fifth: true });
    await store.addScore({ ...run, code: 'CCCC', wave: 10, won: true, reason: null });
    await store.addAnswer(a.user.id, 'vesper', 'a');
    await store.addAnswer(a.user.id, 'vesper', 'a');
    await store.addAnswer(a.user.id, 'ost', 'b');
    const got = await store.heroRecord(a.user.id);
    expect(got.wins).toBe(1);
    expect([...got.answers].sort()).toEqual(['ost:b', 'vesper:a']);
    expect(await store.heroRecord(b.user.id)).toEqual(none);
  });

  it('Rogue Riders : une partie par graine, la meilleure de chacun au tableau', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    const b = await acc.register('Bob', 'secret12', '2');
    if (!a.ok || !b.ok) throw new Error('inscription');
    const base = {
      won: false,
      degree: 0,
      act: 1 as const,
      leg: 3,
      fights: 2,
      chariots: 4,
      hero: 'Ost',
      kit: 'ost',
      start: 'postale',
      ending: null,
    };
    expect(await store.addRoad(a.user.id, 'Rémi', { ...base, seed: 1 })).toBe(true);
    expect(await store.addRoad(a.user.id, 'Rémi', { ...base, seed: 1, leg: 6 })).toBe(false);
    expect(await store.addRoad(a.user.id, 'Rémi', { ...base, seed: 2, act: 2 })).toBe(true);
    const won = { ...base, seed: 3, won: true, act: 3 as const, leg: 7, ending: 'Le jour repart' };
    expect(await store.addRoad(b.user.id, 'Bob', won)).toBe(true);
    expect(roadTable(await store.listRoad()).map((r) => [r.pseudo, r.act, r.won])).toEqual([
      ['Bob', 3, true],
      ['Rémi', 2, false],
    ]);
    expect(await store.listRoad(a.user.id)).toHaveLength(2);
    expect((await store.heroRecord(b.user.id)).wins).toBe(1);
  });

  it('étape E : victoire poursuivie sans fin, et classement du défi du jour', async () => {
    const a = await acc.register('Rémi', 'secret12', '1');
    const b = await acc.register('Bob', 'secret12', '1');
    if (!a.ok || !b.ok) throw new Error();
    const add = (code: string, u: typeof a.user, wave: number, xp: number, daily?: string) =>
      store.addScore({
        code,
        userId: u.id,
        pseudo: u.pseudo,
        wave,
        xp,
        won: wave >= 10,
        kills: wave,
        reason: null,
        hero: { map: 'ponts', ...(daily ? { daily } : {}) },
      });
    // La victoire, puis la vague 14 de la même run : le score s'améliore, jamais l'inverse.
    expect(await add('AAAA', a.user, 10, 1000)).toBe(true);
    expect(await add('AAAA', a.user, 14, 1900)).toBe(true);
    expect(await add('AAAA', a.user, 12, 1500)).toBe(false);
    expect((await store.scoreOf('AAAA'))?.score).toMatchObject({ wave: 14, xp: 1900, won: true });
    // Après une victoire, le score (multiplié par les malédictions) passe avant la vague.
    await add('EEEE', b.user, 12, 2600);
    expect((await store.listScores(5)).map((x) => x.code)).toEqual(['EEEE', 'AAAA']);
    expect(await store.scoreOf('AAAA')).toMatchObject({ rank: 2 });
    // Défi : le meilleur essai de chaque joueur, pour cette date.
    const day = '2026-12-22';
    await add('BBBB', a.user, 4, 200, day);
    await add('CCCC', a.user, 6, 400, day);
    await add('DDDD', b.user, 5, 300, day);
    await add('EEEE', b.user, 9, 900, '2026-12-21');
    expect((await store.listDaily(day, 10)).map((x) => x.code)).toEqual(['CCCC', 'DDDD']);
    expect(await store.listDaily('2026-12-20', 10)).toEqual([]);
    // Le tableau général garde tout.
    expect(await store.listScores(10)).toHaveLength(5);
  });
});

describe('migrations Postgres', () => {
  it('appliquées une seule fois', async () => {
    const q = pgliteQueryable();
    await new SqlStore(q).init();
    await new SqlStore(q).init();
    const r = await q.query('SELECT count(*)::int AS n FROM jeu_iso.schema_migrations');
    expect(r.rows[0]?.n).toBe(5);
  });
});
