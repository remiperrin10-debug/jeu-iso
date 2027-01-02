"""Les peintures du 02/01/2027 : grand décor des trois actes, sols, et lieux des dialogues.

python3 tools/assets/grands_decors.py

tools/assets/sources/grands/acte-{1,2,3}.*, sols.*, lieu-*.* (peints avec Gemini)
  -> images/route/*.webp et src/render/route.json (grand décor),
     images/terrain/sol-*.webp (matières raccordables, reprises par sol_route.py),
     images/ui/menu/lieu-*.webp.
"""

import json
from pathlib import Path

import cv2
import numpy as np

import decoupe
import route

SRC = Path(__file__).resolve().parent / "sources/grands"
IMG = decoupe.ROOT / "public/images"

#: Nom, largeur à l'écran au zoom 1, place du pied dans la hauteur ; dans l'ordre de la planche.
SHEETS = {
    "acte-1": [
        ("butte", 330, 0.86),
        ("arche", 340, 0.84),
        ("chariot-ensable", 190, 0.82),
        ("char-brule", 170, 0.82),
        ("tour-guet", 130, 0.92),
        ("puits-balancier", 150, 0.9),
    ],
    "acte-2": [
        ("piliers-sel", 280, 0.88),
        ("statue-sel", 120, 0.9),
        ("carcasse", 320, 0.84),
        ("barque", 210, 0.84),
        ("mare", 250, 0.55),
        ("mats", 180, 0.92),
    ],
    "acte-3": [
        ("cotes-dieu", 360, 0.88),
        ("crane-dieu", 330, 0.84),
        ("vertebres", 360, 0.8),
        ("arbre-noir", 210, 0.93),
        ("steles", 220, 0.86),
        ("lanternes", 100, 0.96),
    ],
}
SOILS = ["sable", "argile", "sel", "cendre", "galets", "piste"]
PLACES = ["dortoir", "toit", "atelier", "infirmerie", "matin", "marche", "chapelle"]


def source(name):
    found = sorted(SRC.glob(f"{name}.*"))
    assert found, name
    return found[0]


def props():
    path = decoupe.ROOT / "src/render/route.json"
    manifest = json.loads(path.read_text())
    for sheet, items in SHEETS.items():
        rgba = decoupe.key(cv2.imread(str(source(sheet))))
        rgba[..., 3] = np.where(rgba[..., 3] < 0.08, 0, rgba[..., 3])
        for (name, width, foot), s in zip(items, route.grid(rgba, 3, 2, 400)):
            h, w = s.shape[:2]
            route.put(name, route.premul(s), width, (w / 2, h * foot))
    manifest.update(route.MANIFEST)
    path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


def soils():
    img = cv2.imread(str(source("sols"))).astype(np.float32)
    h, w = img.shape[:2]
    for i, name in enumerate(SOILS):
        c, r = i % 3, i // 3
        pad = 0.03 * w / 3
        t = img[
            int(r * h / 2 + pad) : int((r + 1) * h / 2 - pad),
            int(c * w / 3 + pad) : int((c + 1) * w / 3 - pad),
        ]
        s = min(t.shape[:2])
        t = t[(t.shape[0] - s) // 2 :][:s, (t.shape[1] - s) // 2 :][:, :s]
        # Éclairage égalisé : pas de tache qui se répète.
        t = t - cv2.GaussianBlur(t, (0, 0), s / 5) + t.mean(axis=(0, 1))
        t = cv2.resize(decoupe.seamless(t), (384, 384), interpolation=cv2.INTER_AREA)
        cv2.imwrite(
            str(IMG / f"terrain/sol-{name}.webp"),
            np.clip(t, 0, 255).astype(np.uint8),
            [cv2.IMWRITE_WEBP_QUALITY, 90],
        )


def places():
    for name in PLACES:
        img = cv2.imread(str(source(f"lieu-{name}")))
        h, w = img.shape[:2]
        k = min(1, 1920 / w)
        img = cv2.resize(img, (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(IMG / f"ui/menu/lieu-{name}.webp"), img, [cv2.IMWRITE_WEBP_QUALITY, 80])


if __name__ == "__main__":
    props()
    soils()
    places()
