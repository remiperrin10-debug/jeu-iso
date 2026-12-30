/** Figurines empruntées : ceux-ci n'en ont pas, la Route les peint avec leur monture. */
export const BORROWED: Readonly<Record<string, string>> = {
  // Dessinés par render/roadView.ts (images/route), ils ont leur portrait pour la vue tactique.
  tocsin: 'wolf',
  'zenith-cheval': 'wolf',
  'zenith-monte': 'zenith-cavalier',
};
