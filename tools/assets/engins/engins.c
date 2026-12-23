/* Survie, étape D : rendu des engins de siège (volumes simples, lancer de rayons, bois et fer).
 * gcc -O3 -ffast-math -o /tmp/engins engins.c -lm
 * /tmp/engins <belier|catapulte|baliste|echelle|chaudron|herse> > x.raw
 * Sortie : 768 × 768, RGBA 8 bits, vue isométrique 2:1 du jeu, 6 pixels par pixel de jeu. */
#include <math.h>
#include <stdio.h>
#include <string.h>
#define W 768
#define K 6.0f
typedef struct { float x, y, z; } V;
static V v(float x, float y, float z) { V a = {x, y, z}; return a; }
static V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static V mul(V a, float k) { return v(a.x * k, a.y * k, a.z * k); }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return mul(a, 1 / sqrtf(dot(a, a))); }
static float len2(float a, float b) { return sqrtf(a * a + b * b); }
static float mx(float a, float b) { return a > b ? a : b; }
static float mn(float a, float b) { return a < b ? a : b; }
static float hash(int x, int y, int z) {
  unsigned n = x * 374761393u + y * 668265263u + z * 2147483647u; n = (n ^ (n >> 13)) * 1274126177u;
  return ((n ^ (n >> 16)) & 0xffff) / 65535.0f;
}
static float noise(V p) {
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z);
  float fx = p.x - x, fy = p.y - y, fz = p.z - z, r = 0;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  for (int i = 0; i < 8; i++)
    r += hash(x + (i & 1), y + ((i >> 1) & 1), z + (i >> 2)) * ((i & 1) ? fx : 1 - fx) * ((i & 2) ? fy : 1 - fy) * ((i & 4) ? fz : 1 - fz);
  return r;
}
enum { WOOD, DARKWOOD, IRON, ROPE, HIDE, STONE, OIL, EMBER };
static int kind, mat; static float best; static V grain;
static void put(float d, int m, V g) { if (d < best) { best = d; mat = m; grain = g; } }
static float box(V p, V c, V h, float r) {
  V q = v(fabsf(p.x - c.x) - h.x + r, fabsf(p.y - c.y) - h.y + r, fabsf(p.z - c.z) - h.z + r);
  float o = sqrtf(mx(q.x, 0) * mx(q.x, 0) + mx(q.y, 0) * mx(q.y, 0) + mx(q.z, 0) * mx(q.z, 0));
  return o + mn(mx(q.x, mx(q.y, q.z)), 0) - r;
}
/* Poutre ronde (capsule) entre deux points, rayons aux deux bouts. */
static float beam(V p, V a, V b, float r0, float r1) {
  V pa = sub(p, a), ba = sub(b, a); float t = dot(pa, ba) / dot(ba, ba); t = t < 0 ? 0 : t > 1 ? 1 : t;
  V d = sub(pa, mul(ba, t)); return sqrtf(dot(d, d)) - (r0 + (r1 - r0) * t);
}
/* Poutre équarrie entre deux points. */
static float plank(V p, V a, V b, V side, float w, float h) {
  V ba = sub(b, a); float l = sqrtf(dot(ba, ba)); V x = mul(ba, 1 / l), y = norm(side);
  V z = v(x.y * y.z - x.z * y.y, x.z * y.x - x.x * y.z, x.x * y.y - x.y * y.x), q = sub(p, mul(add(a, b), 0.5f));
  return box(v(dot(q, x), dot(q, y), dot(q, z)), v(0, 0, 0), v(l / 2, w, h), 0.5f);
}
static void wheel(V p, V c, float r) {
  float e = fabsf(p.y - c.y), q = len2(p.x - c.x, p.z - c.z);
  put(mx(fabsf(q - r + 1.3f) - 1.3f, e - 1.7f), DARKWOOD, v(0, 1, 0));
  put(mx(fabsf(q - r) - 0.5f, e - 1.9f), IRON, v(0, 1, 0));
  put(mx(q - 2, e - 2.6f), IRON, v(0, 1, 0));
  for (int i = 0; i < 3; i++) {
    float a = i * 1.0472f + 0.3f; V d = v(cosf(a) * (r - 1), 0, sinf(a) * (r - 1));
    put(beam(p, sub(c, d), add(c, d), 0.9f, 0.9f), WOOD, d);
  }
}
static float map(V p) {
  best = 1e9f; mat = WOOD; V X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
  if (kind == 0) { /* bélier */
    for (int i = -1; i <= 1; i += 2) {
      for (int j = -1; j <= 1; j += 2) wheel(p, v(17 * i, 14.5f * j, 7), 7);
      put(box(p, v(0, 10 * i, 9), v(27, 1.8f, 2), .5f), WOOD, X);
      put(box(p, v(20 * i, 0, 9), v(1.8f, 13, 1.6f), .5f), DARKWOOD, Y);
      for (int j = -1; j <= 1; j += 2) put(plank(p, v(20 * i, 10 * j, 9), v(20 * i, 8.5f * j, 34), X, 1.6f, 1.6f), WOOD, Z);
      /* toit à deux pans, planches et peaux */
      for (int k = 0; k < 6; k++) {
        float x = -25 + k * 10;
        put(plank(p, v(x, 0, 44), v(x, 15 * i, 31), X, 4.7f, 0.8f), (k * 7 + i) % 3 ? DARKWOOD : HIDE, v(0, 1, -.8f));
      }
    }
    put(beam(p, v(-31, 0, 44.6f), v(31, 0, 44.6f), 1.3f, 1.3f), WOOD, X);
    put(beam(p, v(-28, 0, 20), v(34, 0, 20), 4.8f, 5.2f), WOOD, X);
    put(beam(p, v(33, 0, 20), v(41, 0, 20), 6.2f, 4.2f), IRON, X);
    for (int i = -1; i <= 1; i += 2) {
      put(mx(fabsf(len2(p.y, p.z - 20) - 5.4f) - .6f, fabsf(p.x - 14 * i) - 1.6f), IRON, Y);
      for (int j = -1; j <= 1; j += 2) put(beam(p, v(14 * i, 4.6f * j, 21), v(14 * i, 5 * j, 38), .7f, .7f), ROPE, Z);
    }
  } else if (kind == 1) { /* catapulte */
    for (int i = -1; i <= 1; i += 2) {
      for (int j = -1; j <= 1; j += 2) wheel(p, v(18 * i, 14, 7), 7), wheel(p, v(18 * i, -14, 7), 7);
      put(box(p, v(0, 10 * i, 9), v(28, 2.2f, 2.4f), .5f), WOOD, X);
      put(box(p, v(24 * i, 0, 9), v(2, 12, 2), .5f), DARKWOOD, Y);
      put(plank(p, v(6, 10 * i, 10), v(9, 9 * i, 38), Y, 1.9f, 1.9f), WOOD, Z);
      put(plank(p, v(24, 10 * i, 10), v(10, 9.5f * i, 33), Y, 1.5f, 1.5f), DARKWOOD, v(-1, 0, 1));
      put(beam(p, v(-4, 10 * i, 12), v(-4, 13.5f * i, 12), 3.6f, 3.6f), IRON, Y);
    }
    put(box(p, v(9.5f, 0, 38), v(2.4f, 12.5f, 2.2f), .6f), WOOD, Y);
    put(beam(p, v(-4, -9, 12), v(-4, 9, 12), 3.2f, 3.2f), ROPE, Y);
    put(plank(p, v(-4, 0, 11), v(-27, 0, 44), Y, 2, 1.8f), WOOD, v(-.6f, 0, .8f));
    { V c = v(-29, 0, 47); V q = sub(p, c); float s = sqrtf(dot(q, q));
      put(mx(fabsf(s - 6.4f) - .8f, q.z * .75f + q.x * -.2f - 1), DARKWOOD, Y);
      put(s - 5.2f + noise(mul(p, .5f)) * 1.1f - .8f + 0 * s, STONE, X); }
    put(beam(p, v(-20, 0, 34), v(-24, 0, 11), .7f, .7f), ROPE, Z);
    put(plank(p, v(-17, -12, 10), v(-17, 12, 10), Z, 1.2f, 1.2f), DARKWOOD, Y);
  } else if (kind == 2) { /* baliste */
    for (int i = -1; i <= 1; i += 2) {
      put(plank(p, v(0, 0, 20), v(-15, 12 * i, 0), Z, 1.6f, 1.6f), WOOD, v(-1, 0, -1));
      put(beam(p, v(14, 6 * i, 24), v(8, 25 * i, 25), 2.1f, 1.1f), WOOD, Y);
      put(beam(p, v(8, 25 * i, 25), v(-8, 0, 26), .45f, .45f), ROPE, Y);
      put(beam(p, v(14, 6 * i, 18), v(14, 6 * i, 31), 2.9f, 2.9f), ROPE, Z);
      put(box(p, v(14, 6 * i, 17.4f), v(3.6f, 3.6f, 1), .4f), IRON, X);
      put(box(p, v(14, 6 * i, 31.6f), v(3.6f, 3.6f, 1), .4f), IRON, X);
    }
    put(plank(p, v(0, 0, 20), v(17, 0, 0), Z, 1.6f, 1.6f), WOOD, v(1, 0, -1));
    put(box(p, v(0, 0, 10), v(2.4f, 2.4f, 10), .5f), DARKWOOD, Z);
    put(box(p, v(-3, 0, 22.4f), v(26, 2.6f, 1.8f), .5f), WOOD, X);
    put(box(p, v(14, 0, 17), v(2.6f, 10, 1.4f), .4f), DARKWOOD, Y);
    put(box(p, v(14, 0, 32.6f), v(2.6f, 10, 1.2f), .4f), DARKWOOD, Y);
    put(beam(p, v(-9, 0, 26), v(27, 0, 26), .95f, .95f), WOOD, X);
    put(beam(p, v(26, 0, 26), v(35, 0, 26), 2.2f, .2f), IRON, X);
    put(beam(p, v(-25, -7, 21), v(-25, 7, 21), 1.2f, 1.2f), IRON, Y);
  } else if (kind == 4) { /* chaudron d'huile sur son feu, entre deux chevalets */
    for (int i = -1; i <= 1; i += 2) {
      for (int j = -1; j <= 1; j += 2) put(plank(p, v(11 * j, 17.5f * i, 0), v(0, 16 * i, 31), Y, 1.5f, 1.5f), WOOD, Z);
      put(beam(p, v(-6.5f, 17 * i, 12), v(6.5f, 17 * i, 12), 1.1f, 1.1f), DARKWOOD, X);
      put(beam(p, v(0, 11 * i, 24), v(0, 16 * i, 30), 1, 1), IRON, Y);
    }
    put(beam(p, v(0, -20, 31.5f), v(0, 20, 31.5f), 1.7f, 1.7f), WOOD, Y);
    { V q = sub(p, v(0, 0, 18)); float l = sqrtf(dot(q, q));
      put(mx(fabsf(l - 12) - .9f, q.z - 7.4f), IRON, Z);
      put(len2(len2(q.x, q.y) - 9.9f, q.z - 7.6f) - 1.35f, IRON, Z);
      put(mx(len2(q.x, q.y) - 9.6f, fabsf(q.z - 5) - .5f), OIL, X); }
    put(beam(p, v(10, 0, 24.5f), v(25, 0, 30), 1.2f, 1), DARKWOOD, X);
    for (int k = 0; k < 4; k++) { float a = k * .785f + .2f, x = 11 * cosf(a), y = 11 * sinf(a);
      put(beam(p, v(-x, -y, 1.4f), v(x, y, 1.8f), 1.7f, 1.5f), k % 2 ? DARKWOOD : WOOD, v(x, y, 0)); }
    for (int k = 0; k < 5; k++) { float a = k * 1.2566f, x = 4.2f * cosf(a), y = 4.2f * sinf(a), h = 6.5f + 2 * (k % 3);
      put(beam(p, v(x, y, 2), v(x * .7f, y * .7f, h), 2.3f, .25f), EMBER, Z); }
  } else if (kind == 5) { /* herse : quatre grilles entre les poteaux de la porte tombée */
    for (int i = -1; i <= 1; i += 2) {
      for (int j = -1; j <= 1; j += 2) {
        put(box(p, v(20 * i, 20 * j, 23), v(2.7f, 2.7f, 23), .6f), DARKWOOD, Z);
        put(box(p, v(20 * i, 20 * j, 8), v(3.1f, 3.1f, 1.2f), .3f), IRON, X);
      }
      put(box(p, v(0, 20 * i, 45), v(23, 2.4f, 2.2f), .6f), WOOD, X);
      put(box(p, v(20 * i, 0, 45), v(2.4f, 23, 2.2f), .6f), WOOD, Y);
      for (int k = -2; k <= 2; k++) {
        float o = 7 * k;
        put(box(p, v(o, 20 * i, 24), v(1.35f, 1.2f, 20), .3f), WOOD, Z);
        put(box(p, v(20 * i, o, 24), v(1.2f, 1.35f, 20), .3f), WOOD, Z);
        put(beam(p, v(o, 20 * i, 4.5f), v(o, 20 * i, .4f), 1.5f, .2f), IRON, Z);
        put(beam(p, v(20 * i, o, 4.5f), v(20 * i, o, .4f), 1.5f, .2f), IRON, Z);
      }
      for (int k = 0; k < 4; k++) {
        float z = 9 + 9.5f * k;
        put(box(p, v(0, 20.6f * i, z), v(18, .9f, 1.25f), .3f), k % 2 ? WOOD : IRON, X);
        put(box(p, v(20.6f * i, 0, z), v(.9f, 18, 1.25f), .3f), k % 2 ? WOOD : IRON, Y);
      }
    }
  } else { /* échelle, adossée vers +x (en haut à droite de l'écran, derrière elle) */
    for (int i = -1; i <= 1; i += 2) put(beam(p, v(9, 7.5f * i, 0), v(-7, 6.5f * i, 52), 1.5f, 1.2f), WOOD, Z);
    for (int k = 0; k < 8; k++) { float t = .08f + k * .125f; put(beam(p, v(9 - 16 * t, -8.6f, 52 * t), v(9 - 16 * t, 8.6f, 52 * t), .95f, .95f), k % 3 ? WOOD : DARKWOOD, Y); }
  }
  return best;
}
static V normal(V p) {
  const float e = .12f;
  return norm(v(map(add(p, v(e, 0, 0))) - map(sub(p, v(e, 0, 0))), map(add(p, v(0, e, 0))) - map(sub(p, v(0, e, 0))), map(add(p, v(0, 0, e))) - map(sub(p, v(0, 0, e)))));
}
static unsigned char out[W * W * 4];
int main(int n, char **a) {
  const char *names[] = {"belier", "catapulte", "baliste", "echelle", "chaudron", "herse"};
  for (int i = 0; i < 6; i++) if (n > 1 && !strcmp(a[1], names[i])) kind = i;
  /* Axes du jeu : +x en bas à droite, +y en bas à gauche. */
  const float s = sqrtf(.5f), C = sqrtf(.75f);
  V right = v(s, -s, 0), up = v(-s * .5f, -s * .5f, C), dir = norm(v(-s * C, -s * C, -.5f));
  V L = norm(v(-.15f, .75f, 1.05f));
  for (int j = 0; j < W; j++) for (int i = 0; i < W; i++) {
    float u = (i + .5f - W / 2) / K, w = (W * .72f - j - .5f) / K;
    V o = add(add(mul(right, u), mul(up, w)), mul(dir, -140)); float t = 0, d = 1;
    for (int k = 0; k < 220 && t < 300; k++) { d = map(add(o, mul(dir, t))); if (d < .02f) break; t += d * .8f; }
    if (d >= .02f) continue;
    V p = add(o, mul(dir, t)); map(p); int m = mat; V g = norm(grain); V nn = normal(p);
    /* Ombre portée et occlusion. */
    float sh = 1; for (float q = 1.2f; q < 60;) { float h = map(add(p, mul(L, q))); if (h < .03f) { sh = 0; break; } sh = mn(sh, 7 * h / q); q += mx(h, .5f); }
    float ao = 0; for (int k = 1; k <= 5; k++) { float h = k * 1.5f; ao += mx(0, h - map(add(p, mul(nn, h)))) / h; }
    ao = mx(0, 1 - ao * .22f);
    float dl = mx(0, dot(nn, L)) * sh, amb = .34f + .22f * nn.z;
    V along = mul(g, dot(p, g)), across = sub(p, along);
    float gr = noise(add(mul(along, .10f), mul(across, 1.5f))) * .6f + noise(add(mul(along, .25f), mul(across, 3.4f))) * .4f;
    float big = noise(mul(p, .13f)); V c; float spec = .06f, gl = 12;
    switch (m) {
      case WOOD: c = mul(v(.44f, .30f, .185f), .5f + .85f * gr); break;
      case DARKWOOD: c = mul(v(.31f, .21f, .135f), .5f + .85f * gr); break;
      case IRON: c = mul(v(.20f, .20f, .215f), .7f + .5f * noise(mul(p, .9f))); c = add(c, mul(v(.12f, .05f, .01f), mx(0, noise(mul(p, .35f)) - .55f) * 2)); spec = .55f; gl = 26; break;
      case ROPE: c = mul(v(.50f, .41f, .27f), .55f + .6f * (.5f + .5f * sinf(dot(p, v(2.2f, 1.7f, 2.9f))))); break;
      case HIDE: c = mul(v(.36f, .25f, .17f), .6f + .7f * noise(mul(p, .45f))); break;
      case OIL: c = mul(v(.20f, .115f, .03f), .7f + .6f * noise(mul(p, .5f))); spec = .9f; gl = 40; break;
      case EMBER: c = v(.9f, .3f, .05f); break;
      default: c = mul(v(.40f, .39f, .38f), .5f + .8f * noise(mul(p, .7f)));
    }
    c = mul(c, .8f + .4f * big);
    V hv = norm(sub(L, dir)); float sp = powf(mx(0, dot(nn, hv)), gl) * spec * sh;
    V lit = v(c.x * (dl * 1.5f + amb * .95f) + sp, c.y * (dl * 1.4f + amb) + sp * .95f, c.z * (dl * 1.22f + amb * 1.15f) + sp * .85f);
    lit = mul(lit, ao);
    if (m == EMBER) { float t = mn(1, mx(0, (p.z - 1) / 9)); lit = v(1.25f, .34f + .5f * t, .05f + .16f * t); }
    unsigned char *q = out + (j * W + i) * 4;
    q[0] = 255 * powf(mn(1, lit.x), .72f); q[1] = 255 * powf(mn(1, lit.y), .72f); q[2] = 255 * powf(mn(1, lit.z), .72f); q[3] = 255;
  }
  fwrite(out, 1, sizeof out, stdout); return 0;
}
