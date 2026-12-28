"""Page d'accueil : cadre, scène du médaillon (la corne passe devant l'anneau) et titre détouré.

python3 tools/assets/accueil.py
    tools/assets/sources/accueil-*.jpg (peints par Rémi avec Gemini) -> images/ui/accueil*.webp
Changer le cadre déplace peut-être les plaques : revoir alors lobby/title.css.
"""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
SRC = HERE / "sources"
OUT = HERE.parents[1] / "packages/client/public/images/ui"
fr = np.asarray(Image.open(SRC / "accueil-cadre.jpg").convert("RGB")).astype(np.float32) / 255
H, W = fr.shape[:2]
# Bordure de fer : les taches de couleur se fondent en une seule rouille, le relief reste.
lab = cv2.cvtColor(fr, cv2.COLOR_RGB2LAB)
band = np.zeros((H, W), np.float32)
band[:52], band[-52:], band[:, :50], band[:, -50:] = 1, 1, 1, 1
band = cv2.GaussianBlur(band, (0, 0), 5)[..., None]
lab[..., 1:] = lab[..., 1:] * (1 - 0.8 * band) + cv2.GaussianBlur(lab[..., 1:], (0, 0), 45) * (
    0.8 * band
)
# Reflets verts au bord des plaques.
lab[..., 1] = np.where(lab[..., 1] < 0, lab[..., 1] * 0.35, lab[..., 1])
fr = np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1)
# Un peu moins saturé, bords fondus dans le noir.
g = fr @ np.array([0.3, 0.59, 0.11], np.float32)
fr = g[..., None] + (fr - g[..., None]) * 0.9
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2))
fr *= (1 - 0.32 * np.clip(d - 0.55, 0, 1) ** 1.3)[..., None] * 0.97
sc = np.asarray(Image.open(SRC / "accueil-medaillon.jpg").convert("RGB")).astype(np.float32) / 255
CX, CY, R = 1288, 818, 376
sx, sy, sr = 1180, 1030, 790
k = R / sr
M = np.float32([[k, 0, CX - sx * k], [0, k, CY - sy * k]])
s = cv2.warpAffine(
    cv2.GaussianBlur(sc, (0, 0), 0.55 / k * 0.6),
    M,
    (W, H),
    flags=cv2.INTER_LINEAR,
    borderMode=cv2.BORDER_REPLICATE,
)
s = np.clip(s + (s - cv2.GaussianBlur(s, (0, 0), 1.2)) * 0.5, 0, 1)
# La nuit prend le bleu du cadre.
l = s @ np.array([0.3, 0.59, 0.11], np.float32)
night = (
    np.clip((CX + 60 - xx) / 330, 0, 1)
    * np.clip((CY + 30 - yy) / 200, 0, 1)
    * np.clip(1 - l * 2.2, 0, 1)
)
s = s * (1 - 0.55 * night[..., None]) + np.array([0.075, 0.13, 0.23], np.float32) * night[
    ..., None
] * (0.55 + 0.9 * l[..., None])
r = np.hypot(xx - CX, yy - CY)
a = np.clip((R - r) / 1.6 + 0.5, 0, 1)
shade = 1 - 0.62 * np.clip((r - (R - 46)) / 46, 0, 1) ** 1.8
out = fr * (1 - a[..., None]) + s * shade[..., None] * a[..., None]
# Corne : contour relevé sur l'agrandissement (origine 1380,330, échelle 2,5).
poly = [
    (902, 165),
    (886, 262),
    (860, 372),
    (826, 488),
    (784, 600),
    (738, 694),
    (690, 790),
    (640, 880),
    (590, 965),
    (700, 1060),
    (850, 900),
    (886, 770),
    (908, 650),
    (922, 520),
    (930, 400),
    (926, 280),
    (914, 215),
]
big = Image.new("L", (2048 * 2, 2048 * 2))
ImageDraw.Draw(big).polygon(
    [((x / 2.5 + 1380) * 2, (y / 2.5 + 330) * 2) for x, y in poly], fill=255
)
hm = np.asarray(big.resize((2048, 2048), Image.LANCZOS)).astype(np.float32) / 255
hm = np.clip(cv2.warpAffine(hm, M, (W, H)), 0, 1)
sh = cv2.GaussianBlur(np.roll(hm, (7, -5), (0, 1)), (0, 0), 6) * np.clip((r - R + 4) / 6, 0, 1)
out *= 1 - 0.6 * sh[..., None]
m = (hm * np.clip((r - R + 30) / 14, 0, 1))[..., None]
out = out * (1 - m) + s * m
out = np.clip(out, 0, 1)
im = Image.fromarray((out * 255 + 0.5).astype(np.uint8))
im.save(OUT / "accueil.webp", quality=84, method=6)
ro = 438
al = Image.new("L", (W * 2, H * 2))
ImageDraw.Draw(al).ellipse(
    [(CX - ro + 2) * 2, (CY - ro + 8) * 2, (CX + ro - 2) * 2, (CY + ro - 8) * 2], fill=255
)
e = im.copy()
e.putalpha(al.resize((W, H), Image.LANCZOS))
e.crop((CX - ro, CY - ro, CX + ro, CY + ro)).resize((760, 760), Image.LANCZOS).save(
    OUT / "accueil-medaillon.webp", quality=82, method=6
)
# Titre : le magenta part, son reflet sur les bords aussi.
c = np.asarray(Image.open(SRC / "accueil-titre.jpg").convert("RGB")).astype(np.float32)
pink = np.minimum(c[..., 0], c[..., 2]) - c[..., 1]
al = np.clip((0.62 - np.clip(pink / 255, 0, 1)) / 0.37, 0, 1)
c = c.copy()
c[..., 0] -= np.clip(pink, 0, None) * 0.9
c[..., 2] -= np.clip(pink, 0, None)
t = Image.fromarray(np.dstack([np.clip(c, 0, 255), al * 255]).astype(np.uint8), "RGBA")
t = t.crop(t.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())
t.resize((1500, int(1500 * t.size[1] / t.size[0])), Image.LANCZOS).save(
    OUT / "accueil-titre.webp", quality=88, method=6
)
