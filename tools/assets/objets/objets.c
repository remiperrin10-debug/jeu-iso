/* Icônes des objets du sac (volumes simples, lancer de rayons), en attendant des icônes peintes.
 * gcc -O3 -ffast-math -o /tmp/objets objets.c -lm && /tmp/objets <objet> <r> <v> <b> > x.raw
 * Sortie : 288 × 288, RGBA 8 bits. La couleur (0 à 1) teinte le liquide, l'étoffe, la gemme…
 * Repère : x à droite, y en haut, z vers nous ; un objet tient dans un cube de −10 à 10. */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define W 288
typedef struct { float x, y, z; } V;
static V v(float x, float y, float z) { V a = {x, y, z}; return a; }
static V add(V a, V b) { return v(a.x + b.x, a.y + b.y, a.z + b.z); }
static V sub(V a, V b) { return v(a.x - b.x, a.y - b.y, a.z - b.z); }
static V mul(V a, float k) { return v(a.x * k, a.y * k, a.z * k); }
static V had(V a, V b) { return v(a.x * b.x, a.y * b.y, a.z * b.z); }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static float len(V a) { return sqrtf(dot(a, a)); }
static V norm(V a) { return mul(a, 1 / len(a)); }
static float l2(float a, float b) { return sqrtf(a * a + b * b); }
static float mx(float a, float b) { return a > b ? a : b; }
static float mn(float a, float b) { return a < b ? a : b; }
static float cl(float a, float lo, float hi) { return a < lo ? lo : a > hi ? hi : a; }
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
enum { STEEL, IRON, GOLD, WOOD, LEATHER, DARK, CLOTH, GLASS, CORK, PAPER, WAX, STONE, GEM, FUR, MAIL, ROPE, LACQUER, FLAME, COPPER, RUST };
static const char *obj; static V tint; static int mat; static float best;
static int is(const char *n) { return !strcmp(obj, n); }
static void put(float d, int m) { if (d < best) { best = d; mat = m; } }
/* --- volumes --- */
static float ball(V p, V c, float r) { return len(sub(p, c)) - r; }
static float egg(V p, V c, V r) { V q = sub(p, c); q = v(q.x / r.x, q.y / r.y, q.z / r.z); return (len(q) - 1) * mn(r.x, mn(r.y, r.z)); }
static float box(V p, V c, V h, float r) {
  V q = v(fabsf(p.x - c.x) - h.x + r, fabsf(p.y - c.y) - h.y + r, fabsf(p.z - c.z) - h.z + r);
  return l2(l2(mx(q.x, 0), mx(q.y, 0)), mx(q.z, 0)) + mn(mx(q.x, mx(q.y, q.z)), 0) - r;
}
static float rod(V p, V a, V b, float r0, float r1) {
  V pa = sub(p, a), ba = sub(b, a); float t = cl(dot(pa, ba) / dot(ba, ba), 0, 1);
  return len(sub(pa, mul(ba, t))) - (r0 + (r1 - r0) * t);
}
/* Cylindre d'axe y, rayon variable de bas en haut. */
static float cyl(V p, float y0, float y1, float r0, float r1) {
  float t = cl((p.y - y0) / (y1 - y0), 0, 1);
  return mx(l2(p.x, p.z) - (r0 + (r1 - r0) * t), mx(y0 - p.y, p.y - y1)) * .8f;
}
/* Anneau d'axe y. */
static float ring(V p, float y, float R, float r) { return l2(l2(p.x, p.z) - R, p.y - y) - r; }
/* Anneau d'axe z. */
static float hoop(V p, V c, float R, float r) { return l2(l2(p.x - c.x, p.y - c.y) - R, p.z - c.z) - r; }
/* Lame le long de y, section en losange, effilée au bout. */
static float blade(V p, float y0, float y1, float w0, float w1, float th, float tip) {
  float t = cl((p.y - y0) / (y1 - y0), 0, 1), w = w0 + (w1 - w0) * t;
  if (p.y > y1 - tip) w *= mx(.02f, (y1 - p.y) / tip);
  float d = (fabsf(p.x) / w + fabsf(p.z) / th - 1) * mn(w, th) * .7f;
  return mx(d, mx(y0 - p.y, p.y - y1) * .8f);
}
static void grip(V p, float y0, float y1, float r) {
  float s = .1f * sinf(p.y * 5 + atan2f(p.z, p.x));
  put(cyl(p, y0, y1, r + s, r + s), LEATHER);
}
/* Fer de hache du côté x > 0, au bout du manche. */
static float axe(V p, float y, float R) {
  float c = l2(p.x - .4f, p.y - y) - R, up = R - 1.35f - l2(p.x - R * .42f, p.y - y - R * 1.12f + .1f), dn = R - 1.35f - l2(p.x - R * .42f, p.y - y + R * 1.12f - .1f);
  float th = .75f * mx(.06f, 1 - p.x / (R + .5f));
  return mx(mx(mx(c, mx(up, dn)), -p.x), fabsf(p.z) - th) * .7f;
}
static float bend(float y, float k) { return k * y * y; }
static void flask(V p, float s, float level) { /* fiole ronde, bouchon ; s : taille */
  V q = mul(p, 1 / s); (void)level;
  float body = ball(q, v(0, -3, 0), 5), neck = cyl(q, 0, 5.2f, 1.7f, 1.5f), k = 1.4f, h = cl(.5f + .5f * (neck - body) / k, 0, 1);
  put((neck + (body - neck) * h - k * h * (1 - h)) * s, GLASS);
  put(ring(q, 5.2f, 1.6f, .5f) * s, GLASS);
  put(cyl(q, 4.8f, 7.6f, 1.15f, 1.45f) * s, CORK);
  put(ring(q, 1.9f, 1.75f, .28f) * s, GOLD);
}
static float smin(float a, float b, float k) { float h = cl(.5f + .5f * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); }

static float map(V p) {
  best = 1e9f; mat = STEEL;
  if (is("longsword") || is("shortsword") || is("dagger")) {
    int s = is("shortsword"), d = is("dagger"); float y0 = d ? -1.5f : s ? -2.5f : -4, y1 = d ? 7 : s ? 8 : 10.5f;
    put(blade(p, y0, y1, d ? 1.25f : s ? 1.6f : 1.3f, d ? .9f : s ? 1.35f : 1, .5f, d ? 3.5f : 2.4f), STEEL);
    put(box(p, v(0, y0, 0), v(d ? 2.2f : 3.4f, .5f, .75f), .35f), s ? IRON : GOLD);
    if (!d && !s) for (int i = -1; i <= 1; i += 2) put(ball(p, v(3.5f * i, y0, 0), .75f), GOLD);
    grip(p, y0 - (d ? 3.6f : 4), y0, .62f); put(ball(p, v(0, y0 - (d ? 4 : 4.6f), 0), 1.05f), s ? IRON : GOLD);
  } else if (is("rapier")) {
    put(blade(p, -4, 11, .62f, .4f, .4f, 1.6f), STEEL);
    { V q = sub(p, v(0, -3.4f, 0)); put(mx(fabsf(len(q) - 2.6f) - .16f, -q.y - 0) * .8f, IRON); }
    put(rod(p, v(-3.4f, -3.6f, 0), v(3.4f, -3.6f, 0), .32f, .32f), GOLD);
    { V q = v(p.x - .2f, p.y + 6, p.z); float a = mx(hoop(q, v(0, 0, 0), 2.6f, .25f), -q.x); put(a, IRON); }
    grip(p, -8, -3.6f, .55f); put(ball(p, v(0, -8.6f, 0), .95f), GOLD);
  } else if (is("scimitar")) {
    V q = p; q.x += bend(p.y + 4, .034f) - 1.2f; float w = 1.15f + .75f * cl((p.y - 1) / 6, 0, 1);
    put(blade(q, -4, 9.6f, w, w, .45f, 3.2f), STEEL);
    put(box(p, v(-1.1f, -4, 0), v(2.6f, .5f, .8f), .35f), GOLD); { V g = p; g.x += .9f + .09f * (p.y + 4); grip(g, -8.2f, -4, .62f); put(ball(g, v(0, -8.7f, 0), 1), GOLD); }
  } else if (is("dogslicer")) {
    V q = p; q.x += bend(p.y + 4, .02f) - .7f; float b = blade(q, -3.5f, 8.5f, 1.7f, 1.9f, .5f, 2);
    for (int i = 0; i < 3; i++) b = mx(b, 0.75f - l2(q.x - .3f, p.y - (-.5f + 3 * i)));
    b = mx(b, .5f - l2(q.x - 2.1f, p.y - 4.5f)); b = mx(b, .4f - l2(q.x + 2, p.y - 1.6f));
    put(b * .8f, RUST); put(box(p, v(0, -3.8f, 0), v(1.7f, .6f, .8f), .2f), RUST); grip(p, -8.5f, -3.8f, .75f);
  } else if (is("greataxe") || is("battleAxe")) {
    int g = is("greataxe"); float y = g ? 5.4f : 5, R = g ? 5.2f : 4.9f;
    put(rod(p, v(0, -10, 0), v(0, g ? 9 : 8, 0), .62f, .55f), WOOD);
    put(axe(p, y, R), STEEL); if (g) put(axe(v(-p.x, p.y, p.z), y, R), STEEL); else put(rod(p, v(0, y, 0), v(-3.2f, y + .2f, 0), .9f, .12f), IRON);
    put(box(p, v(0, y, 0), v(1, 1.5f, .95f), .3f), IRON); put(cyl(p, -10.3f, -9, .85f, .8f), IRON); { V q = p; grip(q, -8, -3.5f, .7f); }
  } else if (is("mace")) {
    put(rod(p, v(0, -9.5f, 0), v(0, 4, 0), .6f, .6f), WOOD); grip(p, -9, -4.5f, .72f); put(ball(p, v(0, 5.6f, 0), 1.9f), IRON);
    float a = atan2f(p.z, p.x), s = 6.2832f / 7; a -= s * floorf(a / s + .5f); float r = l2(p.x, p.z); V q = v(r * cosf(a), p.y - 5.6f, r * sinf(a));
    put(mx(mx(fabsf(q.y) + .55f * fabsf(q.x - 1.8f) - 2.7f, q.x - 3.3f), fabsf(q.z) - .28f) * .7f, STEEL);
    put(cyl(p, 7.8f, 9.4f, .8f, .15f), IRON); put(cyl(p, 2.2f, 3.2f, .95f, .95f), GOLD);
  } else if (is("warhammer")) {
    put(rod(p, v(0, -10, 0), v(0, 7.5f, 0), .62f, .58f), WOOD); grip(p, -9.4f, -5, .74f);
    put(box(p, v(2.3f, 5.6f, 0), v(2.2f, 1.25f, 1.25f), .25f), IRON); put(box(p, v(4.4f, 5.6f, 0), v(.75f, 1.75f, 1.75f), .35f), STEEL);
    put(rod(p, v(0, 5.6f, 0), v(-4.6f, 4.9f, 0), 1.15f, .1f), STEEL); put(box(p, v(0, 5.6f, 0), v(.95f, 1.6f, 1.1f), .3f), IRON); put(cyl(p, 7, 9.6f, .55f, .05f), STEEL);
  } else if (is("flail")) {
    put(rod(p, v(-3.4f, -9.5f, 0), v(-3.4f, 4.4f, 0), .68f, .6f), WOOD); { V q = v(p.x + 3.4f, p.y, p.z); grip(q, -9, -4.5f, .78f); put(cyl(q, 3.4f, 5, .85f, .75f), IRON); }
    for (int i = 0; i < 5; i++) { float t = i / 4.f, x = -3.4f + 6.4f * t, y = 5.6f + 1.6f * sinf(t * 2.6f) - 2 * t * t; V q = sub(p, v(x, y, 0));
      put(i % 2 ? l2(l2(q.x, q.y) - .75f, q.z) - .22f : l2(l2(q.x, q.z) - .75f, q.y) - .22f, IRON); }
    V c = v(4, 1.2f, 0); put(ball(p, c, 2.5f), IRON); V q = sub(p, c); float m = mx(fabsf(q.x), mx(fabsf(q.y), fabsf(q.z)));
    { V a = v(fabsf(q.x), fabsf(q.y), fabsf(q.z)); (void)m; put(rod(a, v(0, 0, 0), v(3.9f, 0, 0), .9f, .05f), STEEL); put(rod(a, v(0, 0, 0), v(0, 3.9f, 0), .9f, .05f), STEEL); put(rod(a, v(0, 0, 0), v(0, 0, 3.9f), .9f, .05f), STEEL); put(rod(a, v(0, 0, 0), v(2.35f, 2.35f, 2.1f), .8f, .05f), STEEL); }
  } else if (is("pick")) {
    put(rod(p, v(0, -10, 0), v(0, 7, 0), .62f, .6f), WOOD); grip(p, -9.4f, -5, .74f);
    float a = atan2f(p.y + 2.5f, p.x), t = cl(fabsf(a - 1.5708f) / 1.02f, 0, 1); put(mx(l2(l2(p.x, p.y + 2.5f) - 8.4f, p.z) - (1.05f - .98f * t), fabsf(a - 1.5708f) - 1.05f) * .8f, STEEL); put(box(p, v(0, 5.8f, 0), v(1, 1.5f, 1.1f), .3f), IRON);
  } else if (is("spear")) {
    put(rod(p, v(0, -11.5f, 0), v(0, 6, 0), .5f, .45f), WOOD); { V q = p; q.y -= 5.2f; float w = 1.5f * sinf(cl(q.y / 6.3f, 0, 1) * 2.55f + .55f); put(mx((fabsf(p.x) / mx(w, .03f) + fabsf(p.z) / .55f - 1) * .4f, mx(-q.y, q.y - 6.3f)), STEEL); }
    put(cyl(p, 3.4f, 5.6f, .85f, .6f), IRON); put(cyl(p, 2.6f, 3.3f, .8f, .8f), ROPE); put(cyl(p, -12, -10.4f, .1f, .65f), IRON);
  } else if (is("staff")) {
    V q = p; q.x += .35f * sinf(p.y * .55f); q.z += .25f * cosf(p.y * .7f); put(rod(q, v(0, -11.5f, 0), v(0, 6, 0), .55f, .72f) - .16f * noise(mul(p, 1.4f)), WOOD);
    { float a = atan2f(p.y - 8, p.x); put(mx(l2(l2(p.x, p.y - 8) - 2.1f, p.z) - .62f + .1f * a, 0 * a) - .12f * noise(mul(p, 1.6f)), WOOD); }
    put(ball(p, v(0, 8, 0), 1.15f), GEM); put(cyl(p, 3.4f, 4.2f, 1, 1), GOLD); put(cyl(p, -12, -10.6f, .7f, .8f), IRON); { V g = q; grip(g, -2.4f, 1.6f, .85f); }
  } else if (is("club")) {
    put(rod(p, v(0, -9.5f, 0), v(0, 6.6f, 0), .8f, 2.4f) - .45f * noise(mul(p, .8f)) + .2f, WOOD); grip(p, -9.4f, -5, 1);
    for (int i = 0; i < 6; i++) { float a = i * 1.05f + .4f, y = 2.4f + 2.6f * (i % 3); float r = 1.72f + .1f * y; put(ball(p, v(r * cosf(a), y, r * sinf(a)), .5f), IRON); }
  } else if (is("shortbow") || is("longbow")) {
    int l = is("longbow"); float R = l ? 12.5f : 9.5f, A = l ? .98f : 1.02f, cx = l ? -9.4f : -7; float a = atan2f(p.y, p.x - cx), t = cl(fabsf(a) / A, 0, 1);
    V tip = v(cx + R * cosf(A), R * sinf(A), 0);
    float recurve = l ? 0 : 1.3f * mx(0, t - .72f) * 4; put(mx(l2(l2(p.x - cx, p.y) - R - recurve, p.z) - (.72f - .4f * t), fabsf(a) - A) * .75f, WOOD);
    { float q = mx(fabsf(p.y) - 1.8f, l2(l2(p.x - cx, p.y) - R, p.z) - .95f); put(q, LEATHER); }
    put(rod(p, v(tip.x + (l ? 0 : .8f), tip.y, 0), v(tip.x + (l ? 0 : .8f), -tip.y, 0), .13f, .13f), ROPE);
  } else if (is("steelShield")) {
    float r = l2(p.x, p.y), z = 2.2f * (1 - r * r / 81); put(mx(fabsf(p.z - z) - .35f, r - 8.6f) * .7f, STEEL); put(l2(r - 8.5f, p.z - .2f) - .75f, IRON); put(mx(egg(p, v(0, 0, 1.8f), v(2.5f, 2.5f, 1.9f)), 1 - p.z), IRON);
    for (int i = 0; i < 8; i++) { float a = i * .7854f + .39f; put(ball(p, v(8.4f * cosf(a), 8.4f * sinf(a), 1), .5f), GOLD); }
    { float c = mn(fabsf(p.x), fabsf(p.y)) - .55f; put(mx(mx(c, r - 8.2f), fabsf(p.z - z - .35f) - .2f) * .7f, IRON); }
  } else if (is("clothing") || is("leather") || is("hide") || is("chainMail")) {
    int m = is("clothing") ? CLOTH : is("leather") ? LEATHER : is("hide") ? FUR : MAIL; V q = v(fabsf(p.x), p.y, p.z);
    float b = egg(q, v(0, 0, 0), v(5.4f, 9, 3.3f)); b = mx(b, -7.6f - p.y); b = smin(b, rod(q, v(3.6f, 4.6f, 0), v(8, .8f, 0), 2.4f, 2), 1.2f); b = mx(b, 2.7f - len(v(p.x, (p.y - 8.8f) * .8f, p.z - 1.2f)));
    if (m == CLOTH) b += .16f * sinf(p.x * 2.1f + 1.2f * sinf(p.y * .5f)) * cl(2 - p.y, 0, 4) * .3f; if (m == FUR) b -= .5f * noise(mul(p, 1.5f));
    put(b * .75f, m); { float r = l2(p.x / 1.6f, p.z) ; put(mx(fabsf(r - 3.35f) - .28f, fabsf(p.y + 3.6f) - .75f) * .7f, DARK); } put(box(p, v(0, -3.6f, 3.6f), v(1.1f, 1, .4f), .3f), GOLD);
    if (m == LEATHER) for (int i = 0; i < 4; i++) put(ball(q, v(1.6f, 4.4f - 2.1f * i, 3 - .02f * i * i), .38f), IRON); if (m == CLOTH) for (int i = 0; i < 4; i++) put(ball(p, v(0, 4 - 1.9f * i, 3.2f), .32f), GOLD);
    if (m == MAIL) put(hoop(v(p.x, p.y * .9f - .4f, p.z - .2f), v(0, 5.7f, 1.2f), 2.7f, .45f), LEATHER);
  } else if (is("lanterne")) {
    put(cyl(p, -7.6f, -5.6f, 4.2f, 3.9f), IRON); put(cyl(p, -5.6f, 2.2f, 2.9f, 2.9f), FLAME); put(cyl(p, 2.2f, 5, 4, 1.4f), IRON); put(cyl(p, 5, 6.2f, 1.1f, 1.1f), IRON); put(hoop(p, v(0, 7.6f, 0), 2, .32f), IRON);
    for (int i = 0; i < 4; i++) { float a = i * 1.5708f + .5f; put(rod(p, v(3.5f * cosf(a), -6, 3.5f * sinf(a)), v(3.5f * cosf(a), 2.6f, 3.5f * sinf(a)), .34f, .34f), IRON); } put(ring(p, -1.6f, 3.4f, .26f), IRON);
  } else if (is("torche")) {
    put(rod(p, v(0, -10.5f, 0), v(0, 3, 0), .7f, .95f) - .12f * noise(mul(p, 1.5f)), WOOD); put(cyl(p, 1, 4, 1.7f, 1.95f) - .2f * sinf(p.y * 4), ROPE);
    { V q = p; q.x += .7f * sinf(p.y * .7f); float t = cl((p.y - 3.4f) / 7, 0, 1); put(mx(l2(q.x, q.z) - 2.7f * sinf(3.0f * mx(.03f, sqrtf(t) * .92f + .08f)) * (1 - .45f * t) , mx(3.3f - p.y, p.y - 10.6f)) * .55f, FLAME); }
  } else if (is("potion1")) flask(p, .84f, 0);
  else if (is("potion2")) flask(p, 1.04f, 0);
  else if (is("potion3")) { flask(p, 1.18f, 0); for (int i = 0; i < 8; i++) { float a = i * .7854f; put(ball(p, v(5.95f * cosf(a), -3.5f, 5.95f * sinf(a)), .42f), GOLD); } put(ring(p, -3.5f, 5.9f, .28f), GOLD); }
  else if (is("elixir")) {
    put(smin(cyl(p, -7.2f, 3.4f, 3, 3), cyl(p, 3, 5.6f, 1.4f, 1.4f), 1.2f), GLASS); put(ring(p, 5.6f, 1.5f, .42f), GLASS); put(cyl(p, 5.2f, 8.2f, 1.05f, 1.35f), CORK); put(ring(p, -7, 2.9f, .5f), GOLD); put(ring(p, 2.8f, 3, .4f), GOLD);
    put(mx(fabsf(l2(p.x, p.z) - 3.06f) - .08f, mx(fabsf(p.y + 2.2f) - 2.2f, 1.2f - p.z)), PAPER);
  } else if (is("antidote")) {
    put(cyl(p, -7.4f, 1.4f, 5.4f, 1.5f), GLASS); put(cyl(p, 1, 5.4f, 1.4f, 1.4f), GLASS); put(ring(p, 5.4f, 1.5f, .42f), GLASS); put(cyl(p, 5, 8, 1.05f, 1.35f), CORK); put(ring(p, -7.2f, 5.2f, .4f), IRON);
  } else if (is("parchemin")) {
    float r = l2(p.x, p.z), a = atan2f(p.z, p.x), s = r - .42f * a / 6.2832f; float roll = mx(r - 2.6f, fabsf(p.y) - 8.6f); roll = mx(roll, mn(8.2f - fabsf(p.y), 0) + .0f); if (fabsf(p.y) > 8.1f) roll = mx(roll, .16f - fabsf(s - floorf(s / .8f + .5f) * .8f));
    put(roll * .7f, PAPER); { V q = v(p.x - 1.9f, p.y, p.z + .7f); put(mx(l2(q.x, q.z) - 1.9f, fabsf(p.y) - 8.2f) * .8f, PAPER); }
    put(mx(fabsf(r - 2.75f) - .16f, fabsf(p.y) - .8f), CLOTH); { V q = v(p.x - .4f, p.y, p.z - 3); put(mx(l2(q.x, q.y) - 1.9f - .12f * sinf(7 * atan2f(q.y, q.x)), fabsf(q.z) - .5f) * .8f, WAX); }
  } else if (is("baguette")) {
    put(rod(p, v(0, -10, 0), v(0, 7, 0), .85f, .4f) - .08f * sinf(p.y * 1.3f), WOOD); { float a = atan2f(p.z, p.x), y = p.y - 1.1f * a / 6.2832f * 2; float d = fabsf(y - floorf(y / 2.2f + .5f) * 2.2f); float r = .85f - .45f * (p.y + 10) / 17; put(mx(l2(l2(p.x, p.z) - r - .1f, d) - .2f, mx(-7.5f - p.y, p.y - 3)) * .6f, GOLD); }
    put(cyl(p, 6, 7.4f, .5f, .95f), GOLD); put(ball(p, v(0, 8.5f, 0), 1.45f), GEM); put(ball(p, v(0, -10.2f, 0), 1.05f), GOLD);
  } else if (is("rune")) put(box(p, v(0, 0, 0), v(5.8f, 7.2f, 1.9f), 1.7f) - .8f * noise(mul(p, .42f)) + .4f, STONE);
  else if (is("bracelets-deviation")) for (int i = 0; i < 2; i++) {
    V q = sub(p, i ? v(3.9f, 1.4f, -3) : v(-3, -1.2f, 1)); float r = l2(q.x, q.z), R = 2.6f + .17f * (q.y + 5);
    put(mx(fabsf(r - R) - .32f, fabsf(q.y) - 5.4f) * .75f, LEATHER); put(ring(q, 5.2f, R, .5f), GOLD); put(ring(q, -5.2f, R, .5f), GOLD); put(mx(egg(q, v(0, 0, R), v(1.7f, 3.4f, .8f)), 0), STEEL); put(ball(q, v(0, 0, R + .75f), .8f), GEM);
  } else if (is("bracelet-vitesse")) {
    put(ring(p, 0, 6.4f, 1.05f + .16f * sinf(atan2f(p.z, p.x) * 22)), GOLD); for (int i = 0; i < 7; i++) { float a = i * .8976f + 1.5708f; put(ball(p, v(6.6f * cosf(a), .9f, 6.6f * sinf(a)), 1.05f), GEM); }
  } else if (is("bottes-bond")) for (int i = 0; i < 2; i++) {
    V q = sub(p, i ? v(2.7f, 1.2f, -4) : v(-1.8f, -.6f, 1)); float b = smin(rod(q, v(-1.2f, -5.4f, 0), v(-1.2f, 4.4f, 0), 2.2f, 2.5f), rod(q, v(-1, -5.8f, 0), v(4.2f, -6.2f, 0), 2.2f, 1.7f), 1.4f); b = mx(b, -7.4f - q.y); b = mx(b, 1.7f - len(v(q.x + 1.2f, (q.y - 6.6f) * .6f, q.z)));
    put(b * .85f, LEATHER); { V c = v(q.x + 1.2f, q.y, q.z); put(ring(c, 4.6f, 2.55f, .62f), FUR); put(ring(c, -1.6f, 2.38f, .34f), DARK); } put(mx(mx(rod(v(q.x, 0, q.z), v(-1.4f, 0, 0), v(4.3f, 0, 0), 2.35f, 1.9f), q.y + 7.1f), -8 - q.y), DARK); put(ball(q, v(-1.2f, -1.6f, 2.5f), .6f), GOLD);
  } else if (is("gants-guerisseur")) for (int i = 0; i < 2; i++) {
    float s = i ? -1 : 1; V q = sub(p, i ? v(3.6f, .8f, -2.8f) : v(-3, -.8f, 1)); q.x *= s; float a = .2f; q = v(q.x * cosf(a) + q.y * sinf(a), q.y * cosf(a) - q.x * sinf(a), q.z);
    float b = box(q, v(0, 0, 0), v(2.5f, 2.7f, 1.1f), 1); for (int k = 0; k < 4; k++) b = smin(b, rod(q, v(-1.75f + 1.17f * k, 2, 0), v(-2 + 1.33f * k, 6 - .55f * fabsf(k - 1.4f), .2f), .72f, .58f), .35f);
    b = smin(b, rod(q, v(2, -1, .2f), v(4.2f, 1.8f, .7f), .85f, .62f), .6f); put(b, CLOTH); { V c = v(q.x, q.y + 4.9f, q.z * 1.35f); put(cyl(c, -2.4f, 2.4f, 3, 2.1f), CLOTH); put(ring(c, -2.3f, 2.95f, .42f), GOLD); put(ring(c, 1.9f, 2.2f, .34f), GOLD); }
    put(box(q, v(0, .1f, 1.15f), v(.42f, 1.5f, .28f), .1f), GOLD); put(box(q, v(0, .1f, 1.15f), v(1.5f, .42f, .28f), .1f), GOLD);
  } else if (is("ceinture-levage")) {
    float r = l2(p.x / 1.18f, p.z), y = p.y; put(mx(fabsf(r - 6.6f) - .42f, fabsf(y) - 1.75f) * .75f, LEATHER); put(box(p, v(0, y > 9 ? 0 : 0, 6.9f), v(3, 2.7f, .6f), .5f), IRON); put(box(p, v(0, 0, 7.4f), v(1.9f, 1.6f, .5f), .3f), GOLD);
    for (int i = 0; i < 10; i++) { float a = 1.5708f + (i < 5 ? -.62f - .32f * i : .62f + .32f * (i - 5)); put(ball(p, v(7.8f * cosf(a) * 1.05f, 0, 7 * sinf(a)), .62f), GOLD); }
  } else if (is("masque-demon")) {
    float b = egg(p, v(0, 0, 0), v(5.6f, 7.4f, 4)); b = mx(b, -p.z + .4f); V q = v(fabsf(p.x), p.y, p.z);
    { V e = v(q.x - 2.35f, p.y - 1.5f, 0); e = v(e.x * .92f + e.y * .39f, e.y * .92f - e.x * .39f, 0); b = mx(b, (1 - l2(e.x / 1.6f, e.y / .8f)) * .8f); } b = mx(b, (1 - l2(p.x / 2.9f, (p.y + 3.9f) / 1.05f)) * .9f);
    b = smin(b, rod(q, v(.6f, 3, 3.6f), v(4.2f, 4.3f, 2), .85f, .5f), .6f); b = smin(b, rod(p, v(0, 1.8f, 3.9f), v(0, -1.6f, 4.8f), .7f, 1.05f), .8f); put(b * .8f, LACQUER);
    for (int i = 0; i < 6; i++) { float t = i / 5.f, u = (i + 1) / 6.f; put(rod(q, v(3.4f + 3.6f * t, 5 + 5 * t * t, 1.4f - 1.2f * t), v(3.4f + 3.6f * u, 5 + 5 * u * u, 1.4f - 1.2f * u), 1.15f - .95f * t, 1.15f - .95f * u), DARK); }
    put(rod(q, v(1.5f, -3.2f, 3.4f), v(1.55f, -5.1f, 3.7f), .55f, .08f), PAPER); put(rod(q, v(.5f, -4.8f, 3.5f), v(.5f, -3.5f, 3.6f), .4f, .06f), PAPER);
  } else if (is("amulette-mira")) {
    put(hoop(v(p.x * 1.15f, p.y, p.z), v(0, 3.4f, 0), 6.2f, .34f + .12f * sinf(atan2f(p.y - 3.4f, p.x) * 34)), GOLD); put(mx(l2(p.x, p.y + 5.2f) - 3.4f, fabsf(p.z) - .7f) * .85f, GOLD); put(l2(l2(p.x, p.y + 5.2f) - 3.2f, p.z) - .6f, GOLD); put(egg(p, v(0, -5.2f, .8f), v(1.9f, 1.9f, 1.2f)), GEM);
  } else { /* bague */
    put(ring(p, 0, 5.4f, 1.15f), COPPER); put(egg(p, v(0, .6f, 6), v(2, 1.7f, 1.3f)), GEM); put(ring(v(p.x, p.z - 5.9f, p.y - .6f), 0, 1.9f, .5f), COPPER);
  }
  return best;
}
static float ca, sa, tx, ty; static float cx, sx, cy, sy;
/* Du repère de l'écran à celui de l'objet : tourner dans le plan, puis pencher. */
static V view(V p) {
  p = v(p.x, p.y * cx + p.z * sx, p.z * cx - p.y * sx); p = v(p.x * cy - p.z * sy, p.y, p.z * cy + p.x * sy);
  return v(p.x * ca - p.y * sa + tx, p.y * ca + p.x * sa + ty, p.z);
}
static float dist(V p) { return map(view(p)); }
static unsigned char out[W * W * 4];
int main(int n, char **a) {
  obj = n > 1 ? a[1] : "longsword"; tint = n > 4 ? v(atof(a[2]), atof(a[3]), atof(a[4])) : v(.6f, .1f, .1f);
  const char *slant[] = {"longsword", "shortsword", "dagger", "rapier", "scimitar", "dogslicer", "greataxe", "battleAxe", "mace", "warhammer", "pick", "spear", "staff", "club", "shortbow", "longbow", "torche", "parchemin", "baguette", 0};
  float roll = 0, rx = .32f, ry = -.42f, scale = 12.6f; for (int i = 0; slant[i]; i++) if (is(slant[i])) { roll = .7854f; rx = .1f; ry = -.5f; scale = 11.4f; }
  if (is("spear") || is("staff")) scale = 12.4f; if (is("shortbow") || is("longbow")) { roll = .7854f; ry = -.25f; } if (is("flail")) { roll = .35f; scale = 11.4f; ry = -.35f; } if (is("baguette")) scale = 12;
  if (is("bracelet-vitesse") || is("bague")) { rx = .8f; ry = 0; scale = 9.6f; } if (is("ceinture-levage")) { rx = .5f; ry = -.18f; scale = 10.8f; } if (is("rune") || is("masque-demon")) { rx = .08f; ry = -.3f; scale = 11.4f; } if (is("amulette-mira")) { rx = .1f; ry = -.2f; scale = 11.6f; }
  if (is("clothing") || is("leather") || is("hide") || is("chainMail") || is("steelShield")) { rx = .12f; ry = -.34f; scale = 11; }
  ca = cosf(roll); sa = sinf(roll); cx = cosf(rx); sx = sinf(rx); cy = cosf(ry); sy = sinf(ry); if (is("amulette-mira")) ty = 0;
  V L = norm(v(-.55f, .8f, .75f)), F = norm(v(.8f, .1f, .5f));
  for (int j = 0; j < W; j++) for (int i = 0; i < W; i++) {
    V o = v((i + .5f - W / 2) / (W / 2.f) * scale, (W / 2 - j - .5f) / (W / 2.f) * scale, 18); float t = 0, d = 1;
    for (int k = 0; k < 260 && t < 38; k++) { V p = v(o.x, o.y, o.z - t); d = dist(p); if (d < .008f) break; t += mx(.004f, d * .7f); }
    if (d >= .03f) continue;
    V p = v(o.x, o.y, o.z - t); dist(p); int m = mat; V q = view(p); const float e = .03f;
    V nn = norm(v(dist(add(p, v(e, 0, 0))) - dist(sub(p, v(e, 0, 0))), dist(add(p, v(0, e, 0))) - dist(sub(p, v(0, e, 0))), dist(add(p, v(0, 0, e))) - dist(sub(p, v(0, 0, e)))));
    float sh = 1; for (float s = .3f; s < 14;) { float h = dist(add(p, mul(L, s))); if (h < .01f) { sh = .25f; break; } sh = mn(sh, 6 * h / s + .25f); s += mx(h, .12f); }
    float ao = 0; for (int k = 1; k <= 5; k++) { float h = k * .35f; ao += mx(0, h - dist(add(p, mul(nn, h)))) / h; } ao = mx(0, 1 - ao * .2f);
    float dl = mx(0, dot(nn, L)) * sh, fl = mx(0, dot(nn, F)), amb = .3f + .22f * nn.y, spec = .08f, gl = 14, rim = 0, glow = 0; V c;
    float gr = noise(v(q.x * 3, q.y * .5f, q.z * 3)), big = noise(mul(q, .4f)), fine = noise(mul(q, 2.4f));
    switch (m) {
      case STEEL: c = mul(v(.56f, .58f, .62f), .75f + .4f * noise(v(q.x * 5, q.y * .4f, q.z * 5))); spec = 1.1f; gl = 30; break;
      case IRON: c = mul(v(.25f, .25f, .27f), .7f + .6f * fine); spec = .6f; gl = 22; break;
      case RUST: c = mul(v(.36f, .27f, .2f), .55f + .9f * fine); spec = .35f; gl = 16; break;
      case GOLD: c = mul(v(.72f, .5f, .17f), .7f + .5f * fine); spec = .95f; gl = 26; break;
      case COPPER: c = mul(v(.66f, .33f, .16f), .7f + .5f * fine); spec = .8f; gl = 24; break;
      case WOOD: c = mul(v(.42f, .27f, .15f), .5f + .9f * gr); break;
      case LEATHER: c = mul(v(.4f, .24f, .13f), .55f + .7f * fine); spec = .22f; gl = 12; break;
      case DARK: c = mul(v(.15f, .1f, .08f), .6f + .9f * fine); spec = .4f; gl = 18; break;
      case CLOTH: c = mul(tint, .6f + .6f * noise(v(q.x * 6, q.y * 6, q.z * 6))); break;
      case GLASS: { float lv = is("elixir") ? 1.6f : is("antidote") ? -.4f : is("potion1") ? -1 : is("potion2") ? -1.1f : -1.2f; int liquid = q.y < lv;
        c = liquid ? mul(tint, .55f + .5f * noise(mul(q, .8f)) + .5f * mx(0, -nn.y + .2f)) : v(.2f, .24f, .25f); glow = liquid ? .28f : .04f; spec = 1.5f; gl = 60; rim = .5f; } break;
      case CORK: c = mul(v(.55f, .4f, .25f), .5f + .8f * fine); break;
      case PAPER: c = mul(v(.8f, .69f, .48f), .7f + .4f * fine); break;
      case WAX: c = mul(v(.55f, .08f, .06f), .75f + .4f * fine); spec = .6f; gl = 20; break;
      case STONE: c = mul(v(.36f, .37f, .4f), .5f + .5f * fine + .4f * big); break;
      case GEM: c = mul(tint, .7f + .5f * mx(0, nn.z)); glow = .55f; spec = 1.4f; gl = 50; rim = .4f; break;
      case FUR: c = mul(v(.42f, .32f, .22f), .4f + 1.0f * noise(v(q.x * 3.4f, q.y * 1.3f, q.z * 3.4f))); break;
      case MAIL: { float u = q.x * 2.6f + (((int)floorf(q.y * 2.6f)) & 1) * .5f; float r = l2(u - floorf(u) - .5f, q.y * 2.6f - floorf(q.y * 2.6f) - .5f); c = mul(v(.5f, .52f, .56f), .25f + 1.1f * mx(0, 1 - fabsf(r - .34f) * 5)); spec = .7f; gl = 18; } break;
      case ROPE: c = mul(v(.6f, .5f, .34f), .6f + .5f * fine); break;
      case LACQUER: c = mul(tint, .75f + .35f * fine); spec = .9f; gl = 34; break;
      default: { float h = is("torche") ? cl((q.y - 3) / 7, 0, 1) : cl(.5f + .09f * q.y, 0, 1); c = v(1, .62f - .34f * h + .2f * nn.z, .14f); glow = 1.1f; } break;
    }
    if (m != MAIL) c = mul(c, .85f + .3f * big);
    V hv = norm(add(L, v(0, 0, 1))); float sp = powf(mx(0, dot(nn, hv)), gl) * spec * sh, fr = powf(1 - mx(0, nn.z), 2.2f) * rim;
    V lit = had(c, v(dl * 1.75f + fl * .22f + amb + glow, dl * 1.62f + fl * .28f + amb + glow, dl * 1.42f + fl * .42f + amb * 1.12f + glow)); lit = add(lit, v(sp + fr * .5f, sp * .95f + fr * .55f, sp * .86f + fr * .6f)); lit = mul(lit, ao);
    unsigned char *u = out + (j * W + i) * 4; u[0] = 255 * powf(mn(1, lit.x), .74f); u[1] = 255 * powf(mn(1, lit.y), .74f); u[2] = 255 * powf(mn(1, lit.z), .74f); u[3] = 255;
  }
  fwrite(out, 1, sizeof out, stdout); return 0;
}
