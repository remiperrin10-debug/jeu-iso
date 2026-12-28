"""Menus de Rogue Riders : cadre commun, bandeau de titre, emblèmes et fonds peints.

python3 tools/assets/menus.py
    tools/assets/sources/menu-*.jpg, fond-*.jpg (peints par Rémi avec Gemini) -> images/ui/menu/
Le cadre est découpé en neuf par le CSS (ui/menu.css) : il s'adapte à tous les écrans.
Le bandeau reprend les os de l'accueil, plus travaillés que celui de l'image du cadre.
"""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
SRC = HERE / "sources"
OUT = HERE.parents[1] / "packages/client/public/images/ui/menu"
OUT.mkdir(parents=True, exist_ok=True)

EMBLEMS = (
    "capitaine riders convoi carte halte marchand recompenses victoire defaite classement reglages compte"
).split()


def load(name):
    return np.asarray(Image.open(SRC / name).convert("RGB")).astype(np.float32)


def key(rgb):
    """Le magenta part, son reflet sur les bords aussi : RGBA."""
    pink = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    alpha = np.clip((0.6 - np.clip(pink / 255, 0, 1)) / 0.4, 0, 1)
    c = rgb.copy()
    spill = np.clip(pink, 0, None)
    c[..., 0] -= spill * 0.95
    c[..., 2] -= spill
    return np.dstack([np.clip(c, 0, 255), alpha * 255])


def rust(rgb, band):
    """Les taches de couleur du fer se fondent en une seule rouille ; le relief reste."""
    lab = cv2.cvtColor(rgb / 255, cv2.COLOR_RGB2LAB)
    flat = cv2.GaussianBlur(lab[..., 1:], (0, 0), 45)
    lab[..., 1:] = lab[..., 1:] * (1 - 0.8 * band) + flat * 0.8 * band
    return np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1) * 255


def save(rgba, name, width, quality=86):
    im = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8))
    h = round(im.height * width / im.width)
    im.resize((width, h), Image.LANCZOS).save(OUT / f"{name}.webp", quality=quality, method=6)


# ---- cadre : le bandeau de l'image est remplacé par la poutre de l'accueil
frame, home = load("menu-cadre.jpg"), load("accueil-cadre.jpg")
H, W = frame.shape[:2]
x0, x1 = 640, 1860
frame[:54, x0:x1] = home[:54, x0:x1]
lip = frame[54:78, 580:584].mean(axis=1, keepdims=True)
frame[54:78, x0:x1] = lip
frame[78:220, x0:x1] = (255, 0, 255)
band = np.zeros((H, W), np.float32)
band[:50], band[-50:], band[:, :48], band[:, -48:] = 1, 1, 1, 1
# Le rose du centre ne doit pas déteindre sur la bordure.
solid = frame.copy()
magenta = (np.minimum(frame[..., 0], frame[..., 2]) - frame[..., 1]) > 120
solid[magenta] = (60, 52, 46)
rusted = rust(solid, cv2.GaussianBlur(band, (0, 0), 4)[..., None])
b = (band * ~magenta)[..., None]
save(key(frame * (1 - b) + rusted * b), "cadre", 1546)

# ---- bandeau : les deux bouts d'os de l'accueil, le milieu étiré
top = home[60:366, 580:1996]
gc = np.full(top.shape[:2], cv2.GC_BGD, np.uint8)
sure = [(28, 90), (90, 22), (1330, 22), (1392, 90), (1392, 212), (1330, 280), (90, 280), (28, 212)]
wide = [(8, 84), (66, 6), (1346, 6), (1408, 84), (1408, 226), (1346, 298), (66, 298), (8, 226)]
mask = Image.new("L", (top.shape[1], top.shape[0]), cv2.GC_BGD)
ImageDraw.Draw(mask).polygon(wide, fill=cv2.GC_PR_FGD)
ImageDraw.Draw(mask).polygon(sure, fill=cv2.GC_FGD)
gc = np.asarray(mask).copy()
bgr = cv2.cvtColor(top.astype(np.uint8), cv2.COLOR_RGB2BGR)
cv2.grabCut(bgr, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
a = np.isin(gc, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(np.float32)
a = np.clip((cv2.GaussianBlur(a, (0, 0), 1.6) - 0.45) / 0.45, 0, 1)
save(np.dstack([top, a * 255]), "bandeau", 1100)

# ---- anneau de l'emblème : celui du médaillon
cx, cy, ro, ri = 1288, 820, 430, 384
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.hypot(xx - cx, yy - cy)
ring = np.clip((ro - 4 - r) / 2, 0, 1) * np.clip((r - ri + 6) / 3, 0, 1)
crop = (slice(cy - ro, cy + ro), slice(cx - ro, cx + ro))
save(np.dstack([home, ring * 255])[crop], "anneau", 300)

# ---- emblèmes
sheet = load("menu-emblemes.jpg")
k = sheet.shape[1] / 2212
for i, name in enumerate(EMBLEMS):
    x, y, rad = (276.5 + 553 * (i % 4)) * k, (277.5 + 553 * (i // 4)) * k, 238 * k
    c = sheet[round(y - rad) : round(y + rad), round(x - rad) : round(x + rad)].copy()
    if name == "victoire":  # l'herbe jaunit : c'est un désert
        lab = cv2.cvtColor(c / 255, cv2.COLOR_RGB2LAB)
        lab[..., 1] = np.maximum(lab[..., 1], 7)
        c = np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1) * 255
    n = c.shape[0]
    v, u = np.mgrid[0:n, 0:n].astype(np.float32)
    al = np.clip((n / 2 - 2 - np.hypot(u - n / 2, v - n / 2)) / 2, 0, 1)
    save(np.dstack([c, al * 255]), f"embleme-{name}", 176)

# ---- fonds
for name in (
    "capitaine",
    "riders",
    "carte",
    "marchand",
    "recompenses",
    "victoire",
    "defaite",
    "cabine",
):
    save(load(f"fond-{name}.jpg"), f"fond-{name}", 1920, 80)

# ---- cadre de fer : les quatre poutres sans os, pour les petites fenêtres (tranches de 45 px)
full = np.asarray(Image.open(OUT / "cadre.webp").convert("RGBA")).astype(np.float32)
H, W = full.shape[:2]
E = 45
iron = np.zeros((300, 300, 4), np.float32)
iron[:E, :] = full[:E, 500:800]
iron[-E:, :] = full[-E:, 500:800]
iron[E:-E, :E] = full[285 : 285 + 210, :E]
iron[E:-E, -E:] = full[285 : 285 + 210, -E:]
for ys, yd in ((slice(0, E), slice(0, E)), (slice(H - E, H), slice(300 - E, 300))):
    iron[yd, :E] = full[ys, :E]
    iron[yd, -E:] = full[ys, W - E :]
save(iron, "fer", 300)
