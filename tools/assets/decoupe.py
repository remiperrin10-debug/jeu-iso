"""Découpe les planches générées avec Gemini en images du jeu.

python3 tools/assets/decoupe.py figurines planche.png kael:74 fenn:76 lyra:72
    fond magenta retiré, une figurine par colonne ; nombre = hauteur affichée au zoom 1 (px).
python3 tools/assets/decoupe.py portraits planche.png kael fenn lyra bram sora isaure elio ysolde
    grille de 4 x 2 bustes.
python3 tools/assets/decoupe.py terrain planche.png
    grille de 4 x 2 textures, rendues raccordables.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'packages/client'
SIZE, MARGIN = 256, 6
TERRAIN = ['herbe', 'boue', 'dalles', 'planches', 'pierre', 'rondins', 'eau', 'ronces']


def key(img):
    """Transparence depuis le fond magenta, et retrait du reflet magenta sur les bords."""
    f = img.astype(np.float32) / 255
    b, g, r = f[..., 0], f[..., 1], f[..., 2]
    # Part de magenta : ce que le rouge ET le bleu ont de plus que le vert.
    mag = np.clip(np.minimum(r, b) - g, 0, 1)
    ref = np.median(np.concatenate([mag[:8].ravel(), mag[-8:].ravel()]))
    alpha = 1 - np.clip((mag / ref - 0.06) / 0.80, 0, 1)
    spill = mag * 1.0
    r2, b2 = r - spill, b - spill
    a = np.maximum(alpha, 1e-3)
    out = np.dstack([b2 / a, g / a, r2 / a])
    out = np.where(alpha[..., None] > 0.98, np.dstack([b - spill, g, r - spill]), out)
    # Une lueur bleutée légitime perd un peu de rouge et de bleu : acceptable.
    return np.dstack([np.clip(out, 0, 1), alpha])


def figurines(path, specs):
    img = cv2.imread(path)
    img = img[3:-3, 3:-3]  # liseré des captures d'écran
    rgba = key(img)
    solid = (rgba[..., 3] > 0.35).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(solid, connectivity=8)
    big = sorted(range(1, n), key=lambda i: -stats[i, 4])[: len(specs)]
    big.sort(key=lambda i: cent[i][0])
    manifest_path = ROOT / 'src/render/figurines.json'
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    out_dir = ROOT / 'public/images/figurines'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, spec in zip(big, specs):
        name, height = spec.split(':')
        # Le sujet et les petits morceaux qui le touchent presque (flamme, corde…).
        near = cv2.dilate((lab == i).astype(np.uint8), np.ones((25, 25)))
        ids = set(np.unique(lab[near > 0])) - {0} - (set(big) - {i})
        ids = {j for j in ids if j == i or stats[j, 4] > 25}
        mask = cv2.dilate(np.isin(lab, list(ids)).astype(np.uint8), np.ones((5, 5)))
        ys, xs = np.where(mask)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = rgba[y0:y1, x0:x1].copy()
        crop[..., 3] *= mask[y0:y1, x0:x1]
        crop[..., :3] *= crop[..., 3:]  # prémultiplié pour réduire sans liseré
        k = min((SIZE - 2 * MARGIN) / crop.shape[0], (SIZE - 2 * MARGIN) / crop.shape[1])
        w, h = round(crop.shape[1] * k), round(crop.shape[0] * k)
        small = cv2.resize(crop, (w, h), interpolation=cv2.INTER_AREA)
        # Pieds : milieu de ce qui touche le bas du sujet.
        low = small[int(h * 0.88) :, :, 3].sum(axis=0)
        foot = float((low * np.arange(w)).sum() / max(low.sum(), 1e-6))
        a = small[..., 3:]
        small[..., :3] = np.where(a > 1e-3, small[..., :3] / np.maximum(a, 1e-3), 0)
        canvas = np.zeros((SIZE, SIZE, 4), np.float32)
        ox, oy = (SIZE - w) // 2, SIZE - MARGIN - h
        canvas[oy : oy + h, ox : ox + w] = small
        cv2.imwrite(
            str(out_dir / f'{name}.webp'),
            (np.clip(canvas, 0, 1) * 255).round().astype(np.uint8),
            [cv2.IMWRITE_WEBP_QUALITY, 92],
        )
        manifest[name] = {
            'height': int(height),
            'contentH': h,
            'footX': round(ox + foot, 1),
            'footY': SIZE - MARGIN - 4,
        }
        print(name, w, h)
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')


def seamless(t):
    """Raccorde les bords : fondu entre la texture et sa copie décalée d'une demi-largeur."""
    for axis in (0, 1):
        n = t.shape[axis]
        d = np.abs(np.arange(n) - (n - 1) / 2) / (n / 2)
        w = np.clip((d - 0.62) / 0.33, 0, 1)
        w = (w * w * (3 - 2 * w)).reshape((-1, 1, 1) if axis == 0 else (1, -1, 1))
        t = t * (1 - w) + np.roll(t, n // 2, axis=axis) * w
    return t


def terrain(path):
    img = cv2.imread(path).astype(np.float32)
    h, w = img.shape[:2]
    out_dir = ROOT / 'public/images/terrain'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(TERRAIN):
        c, r = i % 4, i // 4
        pad = 0.035 * w / 4
        x0, x1 = int(c * w / 4 + pad), int((c + 1) * w / 4 - pad)
        y0, y1 = int(r * h / 2 + pad), int((r + 1) * h / 2 - pad)
        t = img[y0:y1, x0:x1]
        s = min(t.shape[:2])
        t = t[(t.shape[0] - s) // 2 :][:s, (t.shape[1] - s) // 2 :][:, :s]
        # Éclairage égalisé : pas de tache qui se répète.
        t = t - cv2.GaussianBlur(t, (0, 0), s / 5) + t.mean(axis=(0, 1))
        # Un peu plus clair : le jeu assombrit déjà (pénombre, faces des murs).
        t = 255 * (np.clip(t, 0, 255) / 255) ** 0.80
        t = cv2.resize(seamless(t), (384, 384), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(out_dir / f'{name}.webp'), np.clip(t, 0, 255).astype(np.uint8),
                    [cv2.IMWRITE_WEBP_QUALITY, 90])


def portraits(path, names):
    """Planche de 4 x 2 bustes : une image par cellule, sans les traits noirs."""
    img = cv2.imread(path)
    h, w = img.shape[:2]
    out_dir = ROOT / 'public/images/portraits'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(names):
        c, r = i % 4, i // 4
        cell = img[int(r * h / 2) + 4 : int((r + 1) * h / 2) - 4, int(c * w / 4) + 4 : int((c + 1) * w / 4) - 4]
        cv2.imwrite(str(out_dir / f'{name}.webp'), cell, [cv2.IMWRITE_WEBP_QUALITY, 92])
    known = sorted(p.stem for p in out_dir.glob('*.webp'))
    (ROOT / 'src/render/portraits.json').write_text(json.dumps(known, indent=2) + '\n')
    print(len(known), 'portraits')


if __name__ == '__main__':
    if sys.argv[1] == 'figurines':
        figurines(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'portraits':
        portraits(sys.argv[2], sys.argv[3:])
    else:
        terrain(sys.argv[2])
