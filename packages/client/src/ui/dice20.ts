/**
 * Le d20 (demande de Rémi, 01/01/2027) : vingt faces d'os cerclées de fer, chiffres incandescents. Un
 * vrai solide, tourné et projeté ici même ; chaque face est l'image peinte (ui/talk/face.webp) et son
 * chiffre, posés par une transformation affine. Il roule, rebondit, et s'arrête sur le nombre déjà tiré.
 */
type V3 = readonly [number, number, number];
type Quat = readonly [number, number, number, number];

const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (v: V3): V3 => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const CORNERS: readonly V3[] = [
  [-1, PHI, 0],
  [1, PHI, 0],
  [-1, -PHI, 0],
  [1, -PHI, 0],
  [0, -1, PHI],
  [0, 1, PHI],
  [0, -1, -PHI],
  [0, 1, -PHI],
  [PHI, 0, -1],
  [PHI, 0, 1],
  [-PHI, 0, -1],
  [-PHI, 0, 1],
].map((v) => norm(v as unknown as V3));

/** Les vingt triangles : trois sommets voisins, dans le sens qui regarde dehors. */
const FACES: readonly (readonly [number, number, number])[] = (() => {
  const near = (a: number, b: number): boolean => {
    const d = sub(CORNERS[a]!, CORNERS[b]!);
    return Math.hypot(...d) < 1.1;
  };
  const out: [number, number, number][] = [];
  for (let a = 0; a < 12; a++)
    for (let b = a + 1; b < 12; b++)
      for (let c = b + 1; c < 12; c++) {
        if (!near(a, b) || !near(b, c) || !near(a, c)) continue;
        const n = cross(sub(CORNERS[b]!, CORNERS[a]!), sub(CORNERS[c]!, CORNERS[a]!));
        out.push(dot(n, CORNERS[a]!) > 0 ? [a, b, c] : [a, c, b]);
      }
  return out;
})();
const normal = (f: readonly [number, number, number]): V3 =>
  norm([0, 1, 2].map((k) => f.reduce((n, i) => n + CORNERS[i]![k]!, 0)) as unknown as V3);
const NORMALS = FACES.map(normal);

/** Comme sur un vrai dé : deux faces opposées font 21, et les grands nombres ne se touchent pas. */
const NUMBERS: readonly number[] = (() => {
  const out = new Array<number>(20).fill(0);
  const high = [20, 11, 18, 13, 16, 15, 14, 17, 12, 19];
  let k = 0;
  for (let i = 0; i < 20; i++) {
    if (out[i]) continue;
    const j = NORMALS.findIndex((n) => dot(n, NORMALS[i]!) < -0.999);
    const n = high[k]!;
    // Une paire sur deux à l'envers, pour mêler petits et grands.
    out[i] = k % 2 ? 21 - n : n;
    out[j] = 21 - out[i]!;
    k++;
  }
  return out;
})();

// --- Rotations ---------------------------------------------------------------------------------

const mul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const turn = (axis: V3, angle: number): Quat => {
  const s = Math.sin(angle / 2);
  const [x, y, z] = norm(axis);
  return [Math.cos(angle / 2), x * s, y * s, z * s];
};
const apply = (q: Quat, v: V3): V3 => {
  const u: V3 = [q[1], q[2], q[3]];
  const t = cross(u, v).map((x) => 2 * x) as unknown as V3;
  const c = cross(u, t);
  return [v[0] + q[0] * t[0] + c[0], v[1] + q[0] * t[1] + c[1], v[2] + q[0] * t[2] + c[2]];
};
/** La rotation qui amène la face `i` face à nous, son chiffre droit. */
function facing(i: number): Quat {
  const n = NORMALS[i]!;
  const z: V3 = [0, 0, 1];
  const axis = cross(n, z);
  const size = Math.hypot(...axis);
  const q1: Quat =
    size < 1e-6
      ? n[2] > 0
        ? [1, 0, 0, 0]
        : turn([0, 1, 0], Math.PI)
      : turn(axis, Math.atan2(size, dot(n, z)));
  // Le haut du chiffre est le premier sommet de la face.
  const top = apply(q1, CORNERS[FACES[i]![0]]!);
  return mul(turn(z, Math.PI / 2 - Math.atan2(top[1], top[0])), q1);
}

// --- Images ------------------------------------------------------------------------------------

const FW = 320;
const FH = 277;
const plate = new Image();
plate.src = '/images/ui/talk/face.webp';
const faces = new Map<number, HTMLCanvasElement>();
function faceArt(n: number): HTMLCanvasElement {
  const known = faces.get(n);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = FW;
  c.height = FH;
  const g = c.getContext('2d');
  if (!g) return c;
  if (plate.complete && plate.naturalWidth) g.drawImage(plate, 0, 0, FW, FH);
  else {
    g.fillStyle = '#c9b48a';
    g.beginPath();
    g.moveTo(FW / 2, 0);
    g.lineTo(FW, FH);
    g.lineTo(0, FH);
    g.fill();
  }
  const text = String(n);
  g.font = `900 ${n > 9 ? 104 : 122}px Cinzel, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const y = 218;
  // Gravé, puis rempli de braise.
  g.lineWidth = 13;
  g.strokeStyle = 'rgba(48, 20, 8, 0.92)';
  g.lineJoin = 'round';
  g.strokeText(text, FW / 2, y);
  g.shadowColor = '#ff6a1a';
  g.shadowBlur = 22;
  const fire = g.createLinearGradient(0, y - 92, 0, y);
  fire.addColorStop(0, '#ffe7a0');
  fire.addColorStop(0.45, '#ff9c35');
  fire.addColorStop(1, '#e2460f');
  g.fillStyle = fire;
  g.fillText(text, FW / 2, y);
  g.shadowBlur = 0;
  if (n === 6 || n === 9) g.fillRect(FW / 2 - 26, y + 10, 52, 8);
  if (plate.naturalWidth && document.fonts.check('900 100px Cinzel')) faces.set(n, c);
  return c;
}

const LIGHT = norm([-0.35, 0.55, 0.76]);

function draw(g: CanvasRenderingContext2D, q: Quat, cx: number, cy: number, r: number): void {
  const pts = CORNERS.map((v) => apply(q, v));
  const seen = FACES.map((f, i) => ({ f, i, n: apply(q, NORMALS[i]!) }))
    .filter((x) => x.n[2] > 0.02)
    .sort((a, b) => a.n[2] - b.n[2]);
  // Un peu de perspective : ce qui vient vers nous grandit.
  const at = (v: V3): readonly [number, number] => {
    const k = 3.4 / (3.4 - v[2]);
    return [cx + v[0] * r * k, cy - v[1] * r * k];
  };
  for (const { f, i, n } of seen) {
    const [a, b, c] = f.map((k) => at(pts[k]!)) as [
      readonly [number, number],
      readonly [number, number],
      readonly [number, number],
    ];
    // Image : pointe en haut (160, 0), base (0, 277) et (320, 277). Écran : y vers le bas.
    const ux = (c[0] - b[0]) / FW;
    const uy = (c[1] - b[1]) / FW;
    const vx = ((b[0] + c[0]) / 2 - a[0]) / FH;
    const vy = ((b[1] + c[1]) / 2 - a[1]) / FH;
    g.save();
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineTo(c[0], c[1]);
    g.closePath();
    g.clip();
    g.transform(ux, uy, vx, vy, a[0] - ux * (FW / 2), a[1] - uy * (FW / 2));
    g.drawImage(faceArt(NUMBERS[i]!), 0, 0);
    g.restore();
    const lit = Math.max(0, dot(n, LIGHT));
    g.fillStyle = `rgba(14, 7, 3, ${(0.72 - 0.72 * lit).toFixed(3)})`;
    g.strokeStyle = 'rgba(18, 12, 8, 0.9)';
    g.lineWidth = Math.max(1, r / 46);
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineTo(c[0], c[1]);
    g.closePath();
    g.fill();
    g.stroke();
  }
}

// --- Le jet ------------------------------------------------------------------------------------

export interface Roll20 {
  el: HTMLCanvasElement;
  /** Arrête tout de suite sur le résultat. */
  skip: () => void;
}

/** Les rebonds, en part de la durée : ceux du bruit « de-roule ». */
const BOUNCES = [0, 0.16, 0.4, 0.6, 0.76, 0.88, 1];

/** Lance le dé ; `done` quand il est posé. `ms` à zéro : il est déjà posé. */
export function roll20(
  natural: number,
  size: number,
  ms: number,
  done: () => void,
  wide = size * 1.6,
): Roll20 {
  const el = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  el.width = wide * dpr;
  el.height = size * dpr;
  el.style.width = `${wide}px`;
  el.style.height = `${size}px`;
  el.className = 'd20';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Le dé roule');
  const ctx = el.getContext('2d');
  const face = Math.max(0, NUMBERS.indexOf(natural));
  const end = facing(face);
  // Un axe qui change avec le nombre : deux jets de suite ne se ressemblent pas.
  const spin = norm([0.9, 0.35 + ((natural * 7) % 5) / 9, 0.25 - ((natural * 3) % 7) / 12]);
  const turns = 3.2 + ((natural * 13) % 10) / 9;
  const paint = (t: number): void => {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, wide, size);
    const left = (1 - t) ** 2.1;
    const q = mul(turn(spin, -left * turns * Math.PI * 2), end);
    const k = BOUNCES.findIndex((b) => t < b);
    const from = BOUNCES[Math.max(0, k - 1)] ?? 0;
    const to = k < 0 ? 1 : (BOUNCES[k] ?? 1);
    const in01 = k < 0 ? 0 : (t - from) / Math.max(1e-3, to - from);
    const high = k < 0 ? 0 : 4 * in01 * (1 - in01) * (1 - from) ** 2 * size * 0.3;
    const r = size * 0.4;
    const x = wide / 2 - left * (wide / 2 - size * 0.45);
    const y = size * 0.5 - high;
    ctx.save();
    ctx.globalAlpha = 0.5 - Math.min(0.32, high / size);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, size * 0.93, r * 0.8, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    draw(ctx, q, x, y, r);
  };
  let over = false;
  const stop = (): void => {
    if (over) return;
    over = true;
    paint(1);
    el.setAttribute('aria-label', `Dé : ${natural}`);
    el.classList.add('pose');
    if (natural === 20) el.classList.add('vingt');
    if (natural === 1) el.classList.add('un');
    done();
  };
  const begin = performance.now();
  const step = (now: number): void => {
    if (over) return;
    const t = ms > 0 ? (now - begin) / ms : 1;
    if (t >= 1) return stop();
    paint(Math.max(0, t));
    requestAnimationFrame(step);
  };
  // La police du jeu peut arriver après : le premier dé l'attend une image.
  paint(ms > 0 ? 0 : 1);
  requestAnimationFrame(step);
  // Onglet caché : les images ne défilent plus, le combat si.
  window.setTimeout(stop, ms + 400);
  return { el, skip: stop };
}
