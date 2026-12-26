/**
 * Échap ferme une chose à la fois : la fenêtre du dessus d'abord, puis la visée ; quand il n'y a
 * plus rien à fermer, le menu s'ouvre. Chaque panneau s'inscrit ici au lieu d'écouter la touche.
 */
const closers: { rank: number; close: () => boolean }[] = [];

/** Rangs, du premier fermé au dernier. */
export const ESCAPE = { menu: 0, bag: 1, sheet: 2, saves: 3, tool: 4, aim: 5, open: 9 } as const;

/** `close` renvoie true si elle avait quelque chose à fermer. */
export function onEscape(rank: number, close: () => boolean): void {
  if (closers.length === 0)
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.repeat) return;
      for (const c of closers) if (c.close()) return;
    });
  closers.push({ rank, close });
  closers.sort((a, b) => a.rank - b.rank);
}
