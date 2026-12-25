"""Fond de la carte de route (public/images/cartes/region.webp), entièrement calculé : relief
ombré, bois, collines, tombeaux, rivières et base au centre. Mêmes contrées que region.ts :
collines en haut, bois à droite, tombeaux à gauche. Usage : python3 tools/assets/region.py"""
import os
from math import comb

import cv2
import numpy as np

W, H = 2000, 1240
rng = np.random.default_rng(12)


def noise(cell, seed):
    """Bruit lisse : une petite grille au hasard, agrandie."""
    r = np.random.default_rng(seed)
    g = r.random((H // cell + 4, W // cell + 4), dtype=np.float32)
    big = cv2.resize(g, None, fx=cell, fy=cell, interpolation=cv2.INTER_CUBIC)
    return big[cell : cell + H, cell : cell + W]


def fbm(cell, octaves, seed):
    out = np.zeros((H, W), np.float32)
    amp, total = 1.0, 0.0
    for i in range(octaves):
        c = max(2, cell >> i)
        out += amp * noise(c, seed + i)
        total += amp
        amp *= 0.5
    return out / total


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
dx, dy = (xx - W / 2) / (W * 0.44), (yy - H / 2) / (H * 0.42)
radius = np.sqrt(dx * dx + dy * dy)
angle = np.degrees(np.arctan2(dy, dx)) + (fbm(240, 3, 5) - 0.5) * 50


def land(center):
    d = np.abs((angle - center + 180) % 360 - 180)
    return np.clip((75 - d) / 30, 0, 1)


hills, wood, tombs = land(-90), land(30), land(150)
total = hills + wood + tombs + 1e-3
hills, wood, tombs = hills / total, wood / total, tombs / total
calm = np.clip(1.25 - radius * 1.6, 0, 1)  # la plaine autour de la base

# Relief.
ridge = 1 - np.abs(2 * fbm(230, 6, 20) - 1)
soft = fbm(300, 6, 40)
height = soft * 0.6 + ridge**2.2 * (0.95 * hills + 0.28 * wood + 0.5 * tombs) * (1 - 0.75 * calm)
rim = np.clip(radius - 1.0, 0, 1)
height += rim * 0.5 * ridge

# Rivières : le long de courbes, creusées dans le relief.
river = np.zeros((H, W), np.uint8)
for pts in (
    [(1010, 520), (1090, 400), (1250, 330), (1420, 210), (1530, 0)],
    [(930, 690), (820, 800), (840, 930), (700, 1040), (690, 1240)],
    [(1120, 660), (1280, 760), (1300, 900), (1430, 1010), (1500, 1240)],
):
    p = np.array(pts, np.float32)
    t = np.linspace(0, 1, 160)
    k = len(p) - 1
    curve = sum(comb(k, i) * ((1 - t) ** (k - i) * t**i)[:, None] * p[i] for i in range(k + 1))
    wob = np.stack([np.sin(t * 31 + p[1, 0]) * 16, np.cos(t * 27 + p[1, 1]) * 14], 1)
    cv2.polylines(river, [np.int32(curve + wob)], False, 255, 8, cv2.LINE_AA)
bed = cv2.GaussianBlur(river.astype(np.float32) / 255, (0, 0), 7)
height -= bed * 0.05

gx = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=5)
gy = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=5)
fine = cv2.GaussianBlur(-(gx * 0.75 + gy * 0.95), (0, 0), 0.8)
shade = np.clip(0.62 + fine * 0.62, 0.34, 1.35)

# Couleurs (BGR), sombres.
mix = fbm(90, 5, 60)[..., None]
c = lambda *v: np.array(v[::-1], np.float32)
col = (
    hills[..., None] * (c(96, 62, 42) * (1 - mix) + c(136, 92, 58) * mix)
    + wood[..., None] * (c(40, 54, 34) * (1 - mix) + c(66, 78, 44) * mix)
    + tombs[..., None] * (c(62, 66, 72) * (1 - mix) + c(98, 98, 92) * mix)
)
plain = c(92, 88, 52) * (1 - mix) + c(120, 106, 62) * mix
col = col * (1 - calm[..., None]) + plain * calm[..., None]
high = np.clip((height - 0.78) * 3, 0, 1)[..., None]
col = col * (1 - high * 0.45) + c(150, 140, 128) * high * 0.45
img = col * shade[..., None]
water = np.clip(cv2.GaussianBlur(river, (0, 0), 1.2).astype(np.float32) / 255, 0, 1)[..., None]
img = img * (1 - water) + (c(30, 50, 58) + 20 * mix) * water

# Dessins posés du haut vers le bas.
stamps = []


def scatter(n, weight, kind, size):
    while n > 0:
        x, y = int(rng.integers(10, W - 10)), int(rng.integers(20, H - 6))
        n -= 0.02
        if river[y, x] or rng.random() > weight[y, x]:
            continue
        stamps.append((y, x, kind, size * (0.75 + rng.random() * 0.6)))
        n -= 1


clump = np.clip((fbm(110, 3, 80) - 0.42) * 5, 0, 1)
scatter(3600, wood * clump * (1 - calm * 0.9), "fir", 15)
scatter(330, hills * clump * (1 - calm), "fir", 12)
scatter(260, calm * clump * (radius > 0.16), "oak", 12)
scatter(260, hills * (1 - calm), "rock", 9)
scatter(210, tombs * (1 - calm) * (1 - clump * 0.5), "grave", 10)
scatter(26, tombs * (1 - calm), "mound", 30)
stamps.sort(key=lambda s: s[0])
shadow = np.zeros((H, W), np.uint8)
for y, x, kind, s in stamps:
    w = s * (1.1 if kind == "mound" else 0.6)
    cv2.ellipse(shadow, (int(x + s * 0.45), int(y + 1)), (int(w), max(1, int(s * 0.24))), 0, 0, 360, 255, -1, cv2.LINE_AA)
sh = cv2.GaussianBlur(shadow, (0, 0), 1.6).astype(np.float32)[..., None] / 255
img = np.clip(img * (1 - 0.5 * sh), 0, 255).astype(np.uint8)
poly = lambda pts, colr: cv2.fillPoly(img, [np.int32(np.array(pts) * 8)], colr, cv2.LINE_AA, 3)
for y, x, kind, s in stamps:
    j = rng.random() * 0.35 + 0.8
    k = lambda r, g, b: (b * j, g * j, r * j)
    if kind == "fir":
        for i in range(3):
            b, w = y - s * 0.42 * i, s * (0.46 - 0.1 * i)
            poly([(x - w, b), (x, b + s * 0.07), (x, b - s * 0.85)], k(58, 74, 44))
            poly([(x + w, b), (x, b + s * 0.07), (x, b - s * 0.85)], k(24, 36, 26))
    elif kind == "oak":
        cv2.circle(img, (x, int(y - s * 0.5)), int(s * 0.5), k(44, 54, 28), -1, cv2.LINE_AA)
        cv2.circle(img, (int(x - s * 0.13), int(y - s * 0.62)), int(s * 0.33), k(84, 92, 46), -1, cv2.LINE_AA)
    elif kind == "rock":
        poly([(x - s * 0.7, y), (x - s * 0.25, y - s * 0.8), (x + s * 0.1, y)], k(136, 104, 78))
        poly([(x - s * 0.25, y - s * 0.8), (x + s * 0.65, y - s * 0.1), (x + s * 0.1, y)], k(62, 44, 34))
    elif kind == "grave":
        lean = (rng.random() - 0.5) * s * 0.35
        poly([(x - s * 0.24, y), (x - s * 0.2 + lean, y - s), (x + s * 0.08 + lean, y - s * 1.12), (x + s * 0.06, y)], k(140, 140, 132))
        poly([(x + s * 0.06, y), (x + s * 0.08 + lean, y - s * 1.12), (x + s * 0.26 + lean, y - s * 0.95), (x + s * 0.24, y)], k(66, 68, 72))
    else:
        cv2.ellipse(img, (x, y), (int(s), int(s * 0.62)), 0, 180, 360, k(78, 80, 72), -1, cv2.LINE_AA)
        cv2.ellipse(img, (int(x - s * 0.2), y), (int(s * 0.66), int(s * 0.54)), 0, 180, 360, k(104, 104, 90), -1, cv2.LINE_AA)
        poly([(x - s * 0.2, y), (x - s * 0.2, y - s * 0.3), (x + s * 0.16, y - s * 0.3), (x + s * 0.16, y)], k(20, 20, 22))

# Vignette, grain, léger voile brun.
out = img.astype(np.float32)
out *= (1 - 0.5 * np.clip(radius - 0.75, 0, 1) ** 1.2)[..., None]
out = out * 0.9 + c(52, 38, 24) * 0.1
out += rng.normal(0, 2.4, (H, W, 1)).astype(np.float32)
out = cv2.resize(np.clip(out, 0, 255).astype(np.uint8), (1600, 992), interpolation=cv2.INTER_AREA)
here = os.path.dirname(__file__)
path = os.path.join(here, "../../packages/client/public/images/cartes/region.webp")
cv2.imwrite(path, out, [cv2.IMWRITE_WEBP_QUALITY, 84])
print(os.path.getsize(path) // 1024, "Ko")
