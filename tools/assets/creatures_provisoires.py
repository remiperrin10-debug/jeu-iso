"""Créatures provisoires : figurines et portraits peints, reteintés et agrandis, en attendant Gemini.

python3 tools/assets/creatures_provisoires.py

Chaque entrée : image de départ, hauteur en jeu, puis des retouches dans l'ordre :
  ('peau', teinte min, max, saturation min, nouvelle teinte, × saturation, × valeur) (teintes 0-179)
  ('voile', (R, V, B), force) : colorise en gardant les ombres.
"""
import json
from pathlib import Path

import cv2
import numpy as np

ART = Path(__file__).resolve().parents[2] / 'packages/client/public/images'
SRC = Path(__file__).resolve().parents[2] / 'packages/client/src/render'
OGRE = ('peau', 28, 95, 20, 13, 1.25, 1.05)
CREATURES = {
    'ogre': ('orc-scrapper', 112, [OGRE]),
    'ogre-boss': ('orc-veteran', 122, [OGRE, ('voile', (150, 110, 90), 0.12)]),
    'boss-morgash': ('orc-veteran', 134, [('peau', 28, 95, 20, 6, 1.5, 0.95), ('voile', (170, 80, 60), 0.18)]),
    'troll': ('zombie-shambler', 116, [('voile', (82, 128, 92), 0.72)]),
    'boss-vorgul': ('plague-zombie', 140, [('voile', (52, 96, 78), 0.7)]),
    'wyvern': ('gargoyle', 96, [('voile', (96, 122, 62), 0.75)]),
    'boss-skarn': ('boss-karnoth', 132, [('voile', (132, 74, 110), 0.7)]),
    'hill-giant': ('orc-warchief', 130, [('peau', 28, 95, 20, 11, 1.35, 1.2), ('voile', (178, 138, 98), 0.22)]),
    'stone-giant': ('orc-scrapper', 134, [('voile', (148, 148, 152), 0.88)]),
    'frost-giant': ('bram', 134, [('voile', (134, 178, 214), 0.72)]),
    'boss-hrimgar': ('bram', 146, [('voile', (150, 204, 240), 0.85)]),
    'fire-giant': ('bram', 138, [('peau', 0, 20, 90, 7, 1.35, 1.25), ('voile', (120, 44, 30), 0.35)]),
    'zombie-brute': ('plague-zombie', 104, [('voile', (140, 128, 110), 0.45)]),
    'skeletal-giant': ('skeleton-guard', 118, [('voile', (178, 168, 140), 0.3)]),
    'grizzly': ('wolf', 84, [('voile', (126, 84, 52), 0.75)]),
    'tiger': ('wolf', 74, [('voile', (206, 122, 44), 0.75)]),
    'living-boulder': ('earth-scamp', 74, [('voile', (134, 124, 112), 0.6)]),
    'cinder-rat': ('giant-rat', 54, [('voile', (206, 78, 28), 0.75)]),
    'living-wildfire': ('fire-scamp', 96, []),
    'living-whirlwind': ('air-scamp', 98, []),
    'boss-surtha': ('ysolde', 148, [('peau', 85, 125, 30, 2, 2.2, 1.35), ('voile', (196, 66, 30), 0.42)]),
}


def retouch(img, ops):
    bgr, alpha = img[..., :3], img[..., 3:] if img.shape[2] == 4 else None
    for op in ops:
        if op[0] == 'peau':
            _, lo, hi, smin, hue, ks, kv = op
            hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
            m = ((hsv[..., 0] >= lo) & (hsv[..., 0] <= hi) & (hsv[..., 1] >= smin)).astype(np.float32)
            m = cv2.GaussianBlur(m, (0, 0), 1.2)[..., None]
            new = hsv.copy()
            new[..., 0] = hue
            new[..., 1] = np.clip(new[..., 1] * ks, 0, 255)
            new[..., 2] = np.clip(new[..., 2] * kv, 0, 255)
            out = cv2.cvtColor(new.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
            bgr = np.clip(bgr * (1 - m) + out * m, 0, 255).astype(np.uint8)
        else:
            _, (r, g, b), k = op
            gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)[..., None] / 118
            tone = np.array([b, g, r], np.float32) * gray
            # Les reflets restent clairs.
            tone = np.where(gray > 1.35, tone + (gray - 1.35) * 90, tone)
            bgr = np.clip(bgr * (1 - k) + tone * k, 0, 255).astype(np.uint8)
    return bgr if alpha is None else np.dstack([bgr, alpha])


def main():
    figures = json.loads((SRC / 'figurines.json').read_text())
    portraits = json.loads((SRC / 'portraits.json').read_text())
    for name, (base, height, ops) in CREATURES.items():
        for kind in ('figurines', 'portraits'):
            img = cv2.imread(str(ART / kind / f'{base}.webp'), cv2.IMREAD_UNCHANGED)
            cv2.imwrite(str(ART / kind / f'{name}.webp'), retouch(img, ops), [cv2.IMWRITE_WEBP_QUALITY, 86])
        figures[name] = {**figures[base], 'height': height}
    figures = dict(sorted(figures.items()))
    (SRC / 'figurines.json').write_text(json.dumps(figures, indent=2, ensure_ascii=False) + '\n')
    portraits = sorted(set(portraits) | set(CREATURES))
    (SRC / 'portraits.json').write_text(json.dumps(portraits, indent=2, ensure_ascii=False) + '\n')
    print(len(CREATURES), 'créatures provisoires')


if __name__ == '__main__':
    main()
