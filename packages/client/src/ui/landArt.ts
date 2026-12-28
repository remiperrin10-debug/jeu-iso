/**
 * Rogue Riders, lot C : les paysages des aventures, dessinés par le code. Un ciel par acte, un terrain
 * par paysage, une silhouette au milieu : provisoire, en attendant les images peintes.
 */
import type { LandId, PropId } from '@jeu-iso/shared';

const W = 900;
const H = 300;
/** Ligne de sol. */
const G = 236;

const DARK = '#160e0b';
const MID = '#2a1a13';
const RIM = '#e8b06a';

/** Ciel (haut, milieu, bas), astre, dunes lointaines et proches. */
const SKIES: Readonly<Record<1 | 2 | 3, readonly string[]>> = {
  1: ['#3d4a58', '#a8764a', '#f0c078', '#fff0c4', '#8a5a3a', '#4a2f20'],
  // Le Miroir : plein jour, sur du verre.
  2: ['#5c8794', '#a9c6c2', '#f6ecd0', '#ffffff', '#86a9a5', '#48686b'],
  3: ['#0d1020', '#2f2a4c', '#8a5c74', '#dfe4ff', '#332a40', '#1d1826'],
};

let serial = 0;

const p = (d: string, fill = DARK, more = ''): string => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, w = 3, color = DARK, more = ''): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const disc = (x: number, y: number, r: number, fill = DARK): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const at = (x: number, y: number, k: number, body: string): string =>
  `<g transform="translate(${x} ${y}) scale(${k})">${body}</g>`;
/** Une lumière : un halo, puis un point. */
const glow = (x: number, y: number, r: number, id: string): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-lueur)"/>${disc(x, y, Math.max(1.6, r / 12), '#fff2c8')}`;

/** Une personne, pieds en (0, 0), haute de 60. */
const person = (hat = false, arm = ''): string =>
  p('M -11 0 L -9 -26 Q -12 -44 -5 -47 L 5 -47 Q 12 -44 9 -26 L 11 0 Z') +
  disc(0, -53, 6.5) +
  (hat ? p('M -13 -56 H 13 L 8 -59 L 6 -67 H -6 L -8 -59 Z') : '') +
  line('M 6 -46 Q 11 -40 9 -26', 1.4, RIM, 'opacity=".8"') +
  arm;
const seated = (): string =>
  p('M -12 0 Q -14 -20 -7 -29 L 5 -29 Q 11 -22 12 -12 L 18 -10 V 0 Z') + disc(-1, -35, 6);
const wheel = (x: number, y: number, r: number): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${DARK}" stroke-width="${r / 4}"/>` +
  [0, 60, 120]
    .map((a) => {
      const c = Math.cos((a * Math.PI) / 180) * r;
      const s = Math.sin((a * Math.PI) / 180) * r;
      return line(`M ${x - c} ${y - s} L ${x + c} ${y + s}`, r / 9);
    })
    .join('');
const cart = (): string =>
  p('M -52 -16 V -52 Q 0 -78 52 -52 V -16 Z') +
  line('M -52 -52 Q 0 -78 52 -52', 1.8, RIM, 'opacity=".7"') +
  wheel(-32, -9, 10) +
  wheel(32, -9, 10);
const rib = (x: number, h: number, lean: number, w: number, fill: string): string =>
  p(
    `M ${x} ${G + 12} C ${x - lean * 0.2} ${G - h * 0.6} ${x + lean * 0.4} ${G - h} ${x + lean} ${G - h * 1.05} C ${x + lean * 0.5} ${G - h * 0.85} ${x + w * 0.7} ${G - h * 0.5} ${x + w} ${G + 12} Z`,
    fill,
  );

/** Ce qui occupe le milieu de l'image ; pieds en (0, 0). */
const PROPS: Readonly<Record<PropId, (id: string) => string>> = {
  convoi: (id) =>
    [-190, -70, 50].map((x) => at(x, 0, 1, cart())).join('') +
    p(
      'M 112 0 V -22 Q 120 -76 168 -74 Q 206 -78 214 -50 L 234 -48 Q 238 -34 222 -32 L 210 -28 V 0 H 196 V -20 H 140 V 0 Z',
    ) +
    [-190, -70, 50, 226].map((x) => glow(x, -58, 22, id)).join(''),
  homme: () => at(0, 0, 1.7, person(true, line('M -8 -40 L -17 -22 L -17 0', 2.4))),
  foule: () =>
    [
      [-120, 1.15],
      [-84, 1.3],
      [-44, 1.2],
      [-6, 1.45],
      [38, 1.2],
      [76, 1.32],
      [116, 1.1],
    ]
      .map(([x, k], i) => at(x ?? 0, 0, k ?? 1, person(i % 3 === 0)))
      .join(''),
  table: (id) =>
    p('M -64 -40 H 64 V -34 H 54 V 0 H 48 V -34 H -48 V 0 H -54 V -34 H -64 Z') +
    at(-88, 0, 1.25, seated()) +
    at(90, 0, 1.25, `<g transform="scale(-1 1)">${seated()}</g>`) +
    p('M -5 -40 V -52 H 5 V -40 Z') +
    glow(0, -54, 40, id),
  caisse: () =>
    p('M -64 0 V -44 H -12 V 0 Z') +
    p('M -6 0 V -34 H 44 V 0 Z') +
    p('M -40 -44 L -34 -82 L 8 -76 L 6 -44 Z', MID) +
    p('M 50 0 L 56 -26 H 88 L 92 0 Z') +
    line('M -64 -44 L -12 0 M -12 -44 L -64 0 M -6 -34 L 44 0', 2, '#5a3a24') +
    line('M -64 -44 H -40 M -34 -82 L 8 -76', 2, RIM, 'opacity=".7"'),
  puits: () =>
    p('M -46 0 L -42 -34 H 42 L 46 0 Z') +
    p('M -50 -34 H 50 V -42 H -50 Z', MID) +
    line('M -36 -42 V -104 M 36 -42 V -104', 6) +
    p('M -52 -100 L 0 -128 L 52 -100 Z') +
    line('M 0 -104 V -66', 1.6) +
    p('M -9 -66 H 9 L 7 -50 H -7 Z') +
    line('M -52 -100 L 0 -128 L 52 -100', 1.8, RIM, 'opacity=".7"'),
  borne: (id) =>
    p('M -26 0 L -21 -98 Q 0 -124 21 -98 L 26 0 Z') +
    line('M -21 -98 Q 0 -124 21 -98 L 26 0', 2, RIM, 'opacity=".7"') +
    p('M -9 -84 H 9 V -64 H -9 Z', '#fff2c8') +
    glow(0, -74, 46, id) +
    at(62, 0, 1.2, person()),
  tentes: (id) =>
    [
      [-120, 1],
      [0, 1.3],
      [116, 0.95],
    ]
      .map(([x, k]) =>
        at(
          x ?? 0,
          0,
          k ?? 1,
          p('M -56 0 L 0 -78 L 56 0 Z') +
            p('M -12 0 L 0 -46 L 12 0 Z', '#d58a3c') +
            line('M 0 -78 L 56 0', 1.8, RIM, 'opacity=".7"') +
            line('M 0 -78 V -90', 2),
        ),
      )
      .join('') + glow(0, -16, 60, id),
  feu: (id) =>
    glow(0, -14, 120, id) +
    p('M -16 0 Q -20 -20 -6 -30 Q -8 -46 4 -56 Q 4 -40 14 -30 Q 22 -16 14 0 Z', '#ffb54a') +
    p('M -8 0 Q -8 -16 2 -26 Q 10 -12 7 0 Z', '#fff2c8') +
    line('M -26 -2 L 24 -8 M -24 -8 L 26 -2', 6) +
    at(-72, 0, 1.4, seated()) +
    at(-118, 0, 1.25, seated()) +
    at(76, 0, 1.4, `<g transform="scale(-1 1)">${seated()}</g>`) +
    at(124, 0, 1.25, `<g transform="scale(-1 1)">${seated()}</g>`),
  machine: () =>
    line('M -70 0 L -26 -112 L 18 0 M -54 -40 H 2 M -42 -72 H -10', 6) +
    line('M -84 -96 L 62 -124', 9) +
    line('M 56 -122 V -40', 3) +
    p('M 38 -40 H 76 V 0 H 38 Z') +
    wheel(110, -26, 26) +
    line('M -84 -96 V -6', 3) +
    line('M -84 -96 L 62 -124', 1.8, RIM, 'transform="translate(0 -5)" opacity=".7"'),
  tombe: () =>
    [-130, -78, -26, 28, 82, 134]
      .map((x, i) => {
        const h = 34 + ((i * 7) % 16);
        return (
          p(`M ${x - 15} 0 V ${-h} Q ${x} ${-h - 16} ${x + 15} ${-h} V 0 Z`) +
          line(`M ${x} ${-h - 8} Q ${x + 12} ${-h - 6} ${x + 15} ${-h}`, 1.6, RIM, 'opacity=".7"')
        );
      })
      .join('') + at(-176, 0, 1.3, person()),
  armures: () =>
    [-150, -100, -50, 0, 50, 100, 150]
      .map((x) =>
        at(
          x,
          0,
          1.4,
          p('M -10 0 V -24 L -14 -44 L -6 -48 H 6 L 14 -44 L 10 -24 V 0 H 3 V -20 H -3 V 0 Z') +
            p('M -6 -49 V -61 Q 0 -67 6 -61 V -49 Z') +
            line('M -5 -56 H 5', 1.4, RIM) +
            line('M 14 -44 L 10 -24', 1.4, RIM, 'opacity=".8"') +
            line('M 19 0 V -70', 1.6),
        ),
      )
      .join(''),
  os: () =>
    p(
      'M -150 0 C -170 -110 -90 -170 0 -172 C 92 -170 172 -110 150 0 H 128 C 146 -92 76 -146 0 -148 C -76 -146 -146 -92 -128 0 Z',
      '#c9b58e',
    ) +
    line(
      'M -138 -60 C -118 -130 -60 -160 0 -161 C 60 -160 118 -130 138 -60',
      3,
      '#f6e7c0',
      'opacity=".6"',
    ) +
    p('M -72 0 L -58 -22 L -28 -30 L 6 -26 L 34 -12 L 40 0 Z', '#a89470') +
    at(82, 0, 1.1, person()),
  eclat: (id) =>
    glow(0, -40, 130, id) +
    p('M -14 0 L -22 -60 L -4 -96 L 14 -58 L 10 0 Z', '#ffd98a') +
    p('M 14 0 L 20 -40 L 36 -58 L 42 -30 L 32 0 Z', '#f0a94e') +
    p('M -20 0 L -46 -26 L -50 -52 L -32 -40 L -16 0 Z', '#e08f3a') +
    line('M -4 -96 L 0 -4', 1.6, '#fffbe6') +
    p('M -78 2 Q 0 -14 78 2 Z', DARK),
  char: () =>
    p('M -76 -20 L -64 -46 H 34 L 78 -30 V -16 H -76 Z') +
    p('M -40 -46 V -70 H 4 V -46 Z', MID) +
    wheel(-46, -15, 17) +
    wheel(46, -15, 17) +
    line('M -58 -46 V -118', 3) +
    p('M -58 -118 L -14 -106 L -58 -92 Z', '#a3341f') +
    line('M 78 -30 L 124 -42', 4) +
    line('M -40 -70 H 4 M 34 -46 L 78 -30', 1.8, RIM, 'opacity=".8"') +
    at(-18, -46, 1, person()),
  wagon: () =>
    `<g transform="translate(0 -15) rotate(-24)">${cart()}</g>` +
    wheel(78, -12, 15) +
    p('M -90 2 Q -30 -26 40 -8 Q 80 -2 110 2 Z', '#4a2f20'),
  bottes: () =>
    p('M -58 0 L -50 -26 H 50 L 58 0 Z') +
    p('M -42 -26 V -56 H 42 V -26 Z', MID) +
    p('M -26 -56 V -104 H -10 V -70 Q 2 -66 2 -56 Z') +
    p('M 8 -56 V -104 H 24 V -70 Q 36 -66 36 -56 Z') +
    line('M -26 -104 H -10 M 8 -104 H 24 M -42 -56 H 42', 2, RIM, 'opacity=".8"'),
  chaise: () =>
    p('M -22 0 V -98 H -15 V -48 H 20 V 0 H 13 V -40 H -15 V 0 Z') +
    line('M -15 -98 V -48 H 20', 1.8, RIM, 'opacity=".8"'),
  cloche: () =>
    line('M -56 0 V -118 H 56 V 0', 8) +
    p('M -28 -48 Q -22 -96 0 -98 Q 22 -96 28 -48 L 34 -40 H -34 Z', '#8a6430') +
    line('M 0 -98 Q 22 -96 28 -48', 2, '#ffe2a0') +
    disc(0, -36, 6) +
    line('M 0 -114 V -98', 4),
  bete: () =>
    p(
      'M -150 0 V -34 Q -146 -108 -60 -112 Q 20 -120 62 -88 L 84 -120 Q 122 -138 140 -112 L 168 -100 Q 172 -84 150 -80 L 122 -72 Q 108 -46 82 -40 V 0 H 56 V -32 H -72 V 0 H -98 V -30 L -122 -24 V 0 Z',
    ) +
    line(
      'M -146 -60 Q -130 -108 -60 -112 Q 20 -120 62 -88 L 84 -120 Q 122 -138 140 -112',
      2.4,
      RIM,
      'opacity=".8"',
    ) +
    disc(132, -106, 3, '#ffe2a0') +
    line('M -40 -112 V -40 M 0 -112 V -40', 3, '#5a3a24'),
};

/** Le terrain derrière. */
const GROUND: Readonly<Record<LandId, (id: string) => string>> = {
  piste: () => line('M 90 232 Q 250 214 330 206', 2, RIM, 'opacity=".35"'),
  borne: () =>
    [80, 170, 250, 318]
      .map((x, i) => {
        const k = 1 - i * 0.2;
        return p(
          `M ${x - 9 * k} ${G} L ${x - 7 * k} ${G - 44 * k} Q ${x} ${G - 56 * k} ${x + 7 * k} ${G - 44 * k} L ${x + 9 * k} ${G} Z`,
          MID,
        );
      })
      .join(''),
  camp: () =>
    [70, 138, 748, 826]
      .map((x) => p(`M ${x - 40} ${G} L ${x} ${G - 52} L ${x + 40} ${G} Z`, MID))
      .join('') +
    line(`M 104 ${G - 50} Q 90 140 112 110 Q 132 76 112 40`, 9, '#d9c3a0', 'opacity=".18"') +
    line(`M 790 ${G - 40} Q 770 150 796 116 Q 816 84 800 52`, 9, '#d9c3a0', 'opacity=".18"'),
  puits: () =>
    `<ellipse cx="690" cy="${G + 16}" rx="150" ry="11" fill="#d9a865" opacity=".5"/>` +
    [730, 800, 120]
      .map((x) =>
        line(
          `M ${x} ${G} Q ${x - 8} ${G - 50} ${x + 4} ${G - 88} M ${x} ${G - 46} L ${x - 28} ${G - 82} M ${x + 1} ${G - 62} L ${x + 28} ${G - 98}`,
          4,
          MID,
        ),
      )
      .join(''),
  ruine: () =>
    p(`M 40 ${G} V 126 L 66 118 L 84 140 L 120 134 V 160 H 142 V 182 H 200 V ${G} Z`, MID) +
    p('M 84 170 Q 100 150 116 170 V 204 H 84 Z', '#a8764a', 'opacity=".4"') +
    p(
      `M 690 ${G} V 150 H 712 V 104 H 736 V ${G} Z M 778 ${G} V 132 H 800 V ${G} Z M 834 ${G} V 176 H 856 V ${G} Z`,
      MID,
    ),
  os: () =>
    rib(60, 150, 70, 26, '#5e4a38') +
    rib(140, 176, 80, 28, '#6a5440') +
    rib(850, 164, -90, -26, '#5e4a38') +
    rib(780, 140, -70, -24, '#6a5440'),
  epave: () =>
    p(`M 40 ${G} L 60 172 L 150 158 L 170 ${G} Z`, MID) +
    wheel(196, G - 14, 24) +
    p(`M 700 ${G} L 716 184 L 790 196 L 838 ${G} Z`, MID) +
    line(`M 744 188 L 780 116 M 90 164 L 70 108`, 5, MID) +
    wheel(674, G - 8, 16),
  noir: (id) =>
    `<rect x="470" y="0" width="430" height="${H}" fill="url(#${id}-noir)"/>` +
    [
      [700, 170],
      [742, 184],
      [796, 162],
      [850, 178],
      [828, 140],
    ]
      .map(([x, y]) => glow(x ?? 0, y ?? 0, 16, id))
      .join(''),
};

/** Le paysage, avec ou sans sa silhouette. */
export function landArt(land: LandId, act: 1 | 2 | 3, prop?: PropId): SVGSVGElement {
  const id = `la${++serial}`;
  const sky = SKIES[act];
  const [top, mid, low, star, far, near] = sky;
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', `0 0 ${W} ${H}`);
  el.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  el.setAttribute('class', 'land-art');
  el.setAttribute('aria-hidden', 'true');
  const sun = act === 3 ? [150, 70, 20] : act === 2 ? [250, 84, 38] : [250, 104, 34];
  el.innerHTML = `<defs>
    <linearGradient id="${id}-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".45" stop-color="${mid}"/><stop offset=".8" stop-color="${low}"/></linearGradient>
    <radialGradient id="${id}-lueur"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb04a" stop-opacity=".3"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}-astre"><stop offset="0" stop-color="${star}" stop-opacity=".7"/><stop offset="1" stop-color="${star}" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}-noir" x1="0" x2="1"><stop offset="0" stop-color="#05060c" stop-opacity="0"/><stop offset=".5" stop-color="#05060c" stop-opacity=".9"/><stop offset="1" stop-color="#05060c"/></linearGradient>
    <linearGradient id="${id}-sol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${near}"/><stop offset="1" stop-color="#120b08"/></linearGradient>
    <filter id="${id}-grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="4" seed="${land.length * 7 + act}"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .05  0 0 0 0 .03  .9 .5 0 0 -.45"/></filter></defs>
    <rect width="${W}" height="${H}" fill="url(#${id}-ciel)"/>
    <circle cx="${sun[0]}" cy="${sun[1]}" r="${(sun[2] ?? 30) * 5}" fill="url(#${id}-astre)"/>${disc(sun[0] ?? 0, sun[1] ?? 0, sun[2] ?? 30, star)}
    ${p('M 0 206 Q 120 168 260 192 T 520 184 T 760 190 T 1000 186 V 300 H 0 Z', far, 'opacity=".75"')}
    ${p('M 0 226 Q 160 200 340 218 T 640 212 T 900 220 V 300 H 0 Z', far)}
    ${GROUND[land](id)}
    ${p(`M 0 ${G - 4} Q 220 ${G - 14} 450 ${G - 3} T 900 ${G - 6} V 300 H 0 Z`, `url(#${id}-sol)`)}
    ${prop ? at(450, G + 6, 1.12, PROPS[prop](id)) : ''}
    ${p(`M 0 276 Q 180 252 380 274 T 900 266 V 300 H 0 Z`, '#0d0806')}
    <rect width="${W}" height="${H}" filter="url(#${id}-grain)" opacity=".5"/>`;
  return el;
}
