/**
 * Ce qui retient la partie : le menu, la roue du destin. Tant qu'une de ces fenêtres est ouverte,
 * aucune touche ne la traverse (sauf Échap), et en solo rien n'avance derrière elle.
 */
const holders = new Set<string>();

export const isPaused = (): boolean => holders.size > 0;

let wired = false;
/** Écouté avant tous les autres : la touche s'arrête là. */
function wire(): void {
  if (wired) return;
  wired = true;
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isPaused() || e.key === 'Escape') return;
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea')) return;
      e.stopImmediatePropagation();
    },
    true,
  );
}

export function holdGame(who: string, on: boolean): void {
  wire();
  if (on) holders.add(who);
  else holders.delete(who);
}

/** Une fenêtre où l'on lit ou range (fiche, sac) : ni Entrée ni les chiffres ne jouent derrière. */
export const readingPanel = (): boolean =>
  !!document.querySelector('.gp-panel.fs:not(.hidden), .gp-panel.bag:not(.hidden)');
