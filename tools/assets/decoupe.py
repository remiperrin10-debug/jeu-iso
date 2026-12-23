"""Découpe les planches générées avec Gemini en images du jeu.

python3 tools/assets/decoupe.py figurines planche.png kael:74 fenn:76 lyra:72
    fond magenta retiré, une figurine par colonne ; nombre = hauteur affichée au zoom 1 (px),
    suivi au besoin de la taille du fichier (boss-karnoth:118:448 ; 256 par défaut), puis, pour un
    engin posé sur sa case, de la distance entre le bas de l'image et le centre de la case et de
    la place de ce centre dans la largeur, en % (belier:63:256:13:39).
python3 tools/assets/decoupe.py decor planche.png palissade:66:16:c22 porte-ouverte:44:12:m
    objets de décor : largeur affichée au zoom 1, distance entre le bas de l'image et le centre de
    la case ; options : m (miroir), cN (retire N pixels de hauteur dans le bas d'un bloc carré, dont
    les angles restent d'aplomb), hN (écrase la hauteur à N %),
    p (ancré au milieu du pied : tronc, poteau), v (feuillage : retire les reflets roses).
python3 tools/assets/decoupe.py effets planche.png feu flamme glace ... fumee+
    grille de 4 x 2 effets sur fond noir, affichés en lumière ajoutée ; « + » : image opaque
    (fumée, lianes…), transparence tirée de la luminosité.
python3 tools/assets/decoupe.py icones planche.png heal bless sleep ... (24 noms)
    grille de 6 x 4 icônes ; une icône peinte remplace l'icône provisoire du même nom.
python3 tools/assets/decoupe.py objets planche.png 6x4 longsword shortsword dagger ...
    grille d'objets du sac sur fond magenta (colonnes x lignes) ; « - » saute une case ; un nom
    suivi de « + » garde les teintes violettes du cœur de l'objet (runes).
python3 tools/assets/decoupe.py portraits planche.png kael fenn lyra bram sora isaure elio ysolde
    grille de 4 x 2 bustes.
python3 tools/assets/decoupe.py evenements planche.png refugies marchand deserteur ... (16 noms)
    grille de 4 x 4 scènes, sans les traits noirs.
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


def sujets(path, count):
    """Un masque par sujet de la planche, de gauche à droite."""
    img = cv2.imread(path)
    img = img[3:-3, 3:-3]  # liseré des captures d'écran
    rgba = key(img)
    solid = (rgba[..., 3] > 0.35).astype(np.uint8)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(solid, connectivity=8)
    big = sorted(range(1, n), key=lambda i: -stats[i, 4])[:count]
    big.sort(key=lambda i: cent[i][0])
    return rgba, lab, stats, big


def figurines(path, specs):
    rgba, lab, stats, big = sujets(path, len(specs))
    manifest_path = ROOT / 'src/render/figurines.json'
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    out_dir = ROOT / 'public/images/figurines'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, spec in zip(big, specs):
        name, height, *more = spec.split(':')
        size = int(more[0]) if more else SIZE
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
        k = min((size - 2 * MARGIN) / crop.shape[0], (size - 2 * MARGIN) / crop.shape[1])
        w, h = round(crop.shape[1] * k), round(crop.shape[0] * k)
        small = cv2.resize(crop, (w, h), interpolation=cv2.INTER_AREA)
        # Pieds : milieu de ce qui touche le bas du sujet.
        low = small[int(h * 0.88) :, :, 3].sum(axis=0)
        foot = float((low * np.arange(w)).sum() / max(low.sum(), 1e-6))
        a = small[..., 3:]
        small[..., :3] = np.where(a > 1e-3, small[..., :3] / np.maximum(a, 1e-3), 0)
        canvas = np.zeros((size, size, 4), np.float32)
        ox, oy = (size - w) // 2, size - MARGIN - h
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
            'footY': size - MARGIN - 4,
        }
        if len(more) > 1:
            manifest[name]['footX'] = round(ox + w * int(more[2]) / 100, 1)
            manifest[name]['footY'] = round(size - MARGIN - int(more[1]) * h / int(height), 1)
        if size != SIZE:
            manifest[name]['size'] = size
        print(name, w, h)
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')


def decor(path, specs):
    """Objets de décor : image serrée autour du sujet, ancrée au centre de sa case."""
    img = cv2.imread(path)[3:-3, 3:-3]
    rgba = key(img)
    solid = (rgba[..., 3] > 0.35).astype(np.uint8)
    # Morceaux proches (éclats, pointes séparées) réunis avant de compter les sujets.
    _, lab, stats, cent = cv2.connectedComponentsWithStats(cv2.dilate(solid, np.ones((9, 9))))
    big = sorted(range(1, len(stats)), key=lambda i: -stats[i, 4])[: len(specs)]
    big.sort(key=lambda i: cent[i][0])
    manifest_path = ROOT / 'src/render/decor.json'
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    out_dir = ROOT / 'public/images/decor'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, spec in zip(big, specs):
        name, width, base, *opts = spec.split(':')
        width, base = int(width), int(base)
        mask = (lab == i).astype(np.float32)
        ys, xs = np.where((rgba[..., 3] * mask) > 0.1)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = rgba[y0:y1, x0:x1].copy()
        crop[..., 3] *= mask[y0:y1, x0:x1]
        crop[..., :3] *= crop[..., 3:]
        k = crop.shape[1] / width
        for o in opts:
            if o == 'v':
                # Feuillage : le rouge ne dépasse pas le vert (reste de fond magenta).
                crop[..., 2] = np.minimum(crop[..., 2], crop[..., 1] * 0.95)
                crop[..., 0] = np.minimum(crop[..., 0], crop[..., 1] * 0.8)
            elif o == 'm':
                crop = crop[:, ::-1]
            elif o[0] == 'h':
                crop = cv2.resize(crop, (crop.shape[1], round(crop.shape[0] * int(o[1:]) / 100)),
                                  interpolation=cv2.INTER_AREA)
            elif o[0] == 'c':
                # Coupe en V, parallèle aux arêtes du bas : on retire une bande de chaque face.
                cut, (h, w) = round(int(o[1:]) * k), crop.shape[:2]
                out = np.zeros_like(crop)
                for x in range(w):
                    low = int(h - 0.45 * abs(x - w / 2) - 0.11 * w)
                    out[low:, x] = crop[low:, x]
                    out[cut:low, x] = crop[: low - cut, x]
                crop = out[cut:]
        h, w = crop.shape[:2]
        # 2,6 pixels d'image par pixel au zoom 1 au plus.
        q = min(1, 2.6 * width / w)
        crop = cv2.resize(crop, (round(w * q), round(h * q)), interpolation=cv2.INTER_AREA)
        a = crop[..., 3:]
        crop = np.dstack([np.where(a > 1e-3, crop[..., :3] / np.maximum(a, 1e-3), 0), a])
        crop = cv2.copyMakeBorder(crop.astype(np.float32), 2, 2, 2, 2, cv2.BORDER_CONSTANT)
        cv2.imwrite(str(out_dir / f'{name}.webp'),
                    (np.clip(crop, 0, 1) * 255).round().astype(np.uint8),
                    [cv2.IMWRITE_WEBP_QUALITY, 92])
        h, w = crop.shape[:2]
        scale = width / (w - 4)
        # Pieds : pour un tronc ou un poteau (option p), le milieu de ce qui touche le sol.
        foot = w / 2
        if 'p' in opts:
            low = crop[int(h * 0.88) :, :, 3].sum(axis=0)
            foot = float((low * np.arange(w)).sum() / low.sum())
        manifest[name] = {
            'scale': round(scale, 4),
            'originX': round(foot / w, 4),
            'originY': round(1 - (2 + base / scale) / h, 4),
            'top': round((h - 4) * scale - base, 1),
        }
        print(name, w, h, manifest[name])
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


def effets(path, names):
    """Planche de 4 x 2 effets lumineux sur fond noir."""
    img = cv2.imread(path)[2:-2, 2:-2].astype(np.float32)
    h, w = img.shape[:2]
    out_dir = ROOT / 'public/images/effets'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(names):
        c, r = i % 4, i // 4
        cell = img[round(r * h / 2) : round((r + 1) * h / 2), round(c * w / 4) : round((c + 1) * w / 4)]
        ch, cw = cell.shape[:2]
        cell = np.clip((cell - 9) * 255 / 246, 0, 255)
        # Bords éteints : aucun carré visible autour de l'effet.
        dx = np.minimum(np.arange(cw), np.arange(cw)[::-1]) / 9
        dy = np.minimum(np.arange(ch), np.arange(ch)[::-1]) / 9
        fade = np.clip(np.minimum(dx[None, :], dy[:, None]), 0, 1)
        if name.endswith('+'):
            lum = cell.max(axis=2) / 255
            # Les lianes sont mates : plus opaques et un peu éclaircies.
            gain, light = (9, 2.6) if name == 'lianes+' else (3.2, 1)
            a = np.clip(lum * gain, 0, 1)
            rgb = light * cell / np.maximum(a, 0.05)[..., None]
            a = a * fade
            cell = np.dstack([np.clip(rgb, 0, 255), a * 255])
        else:
            cell = cell * fade[..., None]
        cv2.imwrite(str(out_dir / f"{name.rstrip('+')}.webp"), cell.round().astype(np.uint8),
                    [cv2.IMWRITE_WEBP_QUALITY, 92])


def icones(path, names):
    """Planche de 6 x 4 icônes : un carré par cellule, sans les traits noirs."""
    img = cv2.imread(path)[1:-1, 1:-1]
    h, w = img.shape[:2]
    out_dir = ROOT / 'public/images/icones'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(names):
        c, r = i % 6, i // 6
        y0, y1 = round(r * h / 4) + 3, round((r + 1) * h / 4) - 3
        side = y1 - y0
        mid = round((c + 0.5) * w / 6)
        cell = img[y0:y1, mid - side // 2 : mid - side // 2 + side]
        cv2.imwrite(str(out_dir / f'{name}.webp'), cell, [cv2.IMWRITE_WEBP_QUALITY, 92])
    known = sorted(p.stem for p in out_dir.glob('*.webp'))
    (ROOT / 'src/render/icones.json').write_text(json.dumps(known, indent=2) + '\n')
    print(len(known), 'icônes')


def objets(path, grid, names):
    """Grille d'objets détourés pour le sac : un carré transparent par objet."""
    cols, rows = (int(n) for n in grid.split('x'))
    img = cv2.imread(path)[3:-3, 3:-3]
    rgba = key(img)
    solid = (rgba[..., 3] > 0.16).astype(np.uint8)  # bas : une corde d'arc est très fine
    core = cv2.erode((rgba[..., 3] > 0.35).astype(np.uint8), np.ones((9, 9)))
    plain = np.dstack([img.astype(np.float32) / 255, np.ones(solid.shape, np.float32)])
    n, lab, stats, cent = cv2.connectedComponentsWithStats(solid, connectivity=8)
    ch, cw = solid.shape[0] / rows, solid.shape[1] / cols
    out_dir = ROOT / 'public/images/objets'
    size, margin = 128, 3
    for i, name in enumerate(names):
        if name == '-':
            continue
        ids = [
            j
            for j in range(1, n)
            if stats[j, 4] > 14 and int(cent[j][0] // cw) == i % cols and int(cent[j][1] // ch) == i // cols
        ]
        mask = cv2.dilate(np.isin(lab, ids).astype(np.uint8), np.ones((5, 5)))
        ys, xs = np.where(mask)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        whole = np.where(core[..., None] > 0, plain, rgba) if name.endswith('+') else rgba
        name = name.rstrip('+')
        crop = whole[y0:y1, x0:x1].copy()
        crop[..., 3] *= mask[y0:y1, x0:x1]
        crop[..., :3] *= crop[..., 3:]
        k = (size - 2 * margin) / max(crop.shape[:2])
        w, h = round(crop.shape[1] * k), round(crop.shape[0] * k)
        small = cv2.resize(crop, (w, h), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        a = np.clip(small[..., 3:], 0, 1)
        small[..., :3] = np.where(a > 1e-3, small[..., :3] / np.maximum(a, 1e-3), 0)
        small[..., 3:] = a
        canvas = np.zeros((size, size, 4), np.float32)
        ox, oy = (size - w) // 2, (size - h) // 2
        canvas[oy : oy + h, ox : ox + w] = small
        cv2.imwrite(
            str(out_dir / f'{name}.webp'),
            (np.clip(canvas, 0, 1) * 255).round().astype(np.uint8),
            [cv2.IMWRITE_WEBP_QUALITY, 92],
        )
        print(name, w, h)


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


def evenements(path, names):
    """Planche de 4 x 4 scènes : une image par cellule, sans les traits noirs."""
    img = cv2.imread(path)[1:-1, 1:-1]
    h, w = img.shape[:2]
    out_dir = ROOT / 'public/images/evenements'
    out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(names):
        c, r = i % 4, i // 4
        cell = img[round(r * h / 4) + 4 : round((r + 1) * h / 4) - 4, round(c * w / 4) + 4 : round((c + 1) * w / 4) - 4]
        cv2.imwrite(str(out_dir / f'{name}.webp'), cell, [cv2.IMWRITE_WEBP_QUALITY, 92])
        print(name, cell.shape[1], cell.shape[0])


if __name__ == '__main__':
    if sys.argv[1] == 'figurines':
        figurines(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'decor':
        decor(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'effets':
        effets(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'icones':
        icones(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'objets':
        objets(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif sys.argv[1] == 'evenements':
        evenements(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == 'portraits':
        portraits(sys.argv[2], sys.argv[3:])
    else:
        terrain(sys.argv[2])
