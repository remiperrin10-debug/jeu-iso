/** Images empruntées, en attendant les leurs (chacun prend la sienne dès qu'elle est peinte). */
export const BORROWED: Readonly<Record<string, string>> = {
  // Dessinés par render/mountArt.ts ; ceci ne sert qu'au jeton de la vue tactique.
  tocsin: 'wolf',
  'zenith-cheval': 'wolf',
  'zenith-monte': 'zenith-cavalier',
};
