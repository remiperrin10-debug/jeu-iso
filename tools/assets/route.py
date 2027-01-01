"""Images de la Route : paysages, sujets du premier plan, décor qui défile, montures et engins.

python3 tools/assets/route.py          (planches : tools/assets/sources/route/ et janvier/)

Écrit images/sujets/*.webp (fenêtres), images/route/*.webp et src/render/route.json (carte), et trois
ouvrages dans images/decor (voir decoupe.py). Les vues de profil sont redressées : tout roule vers
l'ouest, donc vers le haut à gauche de l'écran (un pixel de haut pour deux de large).
"""

import json
from pathlib import Path

import cv2
import numpy as np

import decoupe

SRC = Path(__file__).resolve().parent / "sources/route"
IMG = decoupe.ROOT / "public/images"
#: Pente du flanc d'un véhicule à l'écran, un peu adoucie : les bêtes sont peintes d'un peu plus haut.
SLOPE = 0.42


def load(name):
    rgba = decoupe.key(cv2.imread(str(SRC / f"{name}.png")))
    rgba[..., 3] = np.where(rgba[..., 3] < 0.08, 0, rgba[..., 3])
    return rgba


def premul(a):
    a = a.copy()
    a[..., :3] *= a[..., 3:]
    return a


def save(pre, path, quality=90):
    a = pre[..., 3:]
    out = np.dstack([np.where(a > 1e-3, pre[..., :3] / np.maximum(a, 1e-3), 0), a])
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(
        str(path),
        (np.clip(out, 0, 1) * 255).round().astype(np.uint8),
        [cv2.IMWRITE_WEBP_QUALITY, quality],
    )


def unpink(rgba, band=5, k=1.45):
    """Le reflet rose du fond magenta : partout où le vert manque, et surtout au bord."""
    rgba = rgba.copy()
    b, g, r = rgba[..., 0], rgba[..., 1], rgba[..., 2]
    spill = np.maximum(0, np.minimum(r, b * 1.05) - g)
    solid = cv2.copyMakeBorder(
        (rgba[..., 3] > 0.5).astype(np.uint8), 1, 1, 1, 1, cv2.BORDER_CONSTANT
    )
    deep = cv2.distanceTransform(solid, cv2.DIST_L2, 3)[1:-1, 1:-1]
    edge = np.clip(1.6 - deep / band, 0, 1)
    pink = np.clip((b - g * 0.72) / (g * 0.2 + 0.02), 0, 1) * edge
    rgba[..., 2] = r - spill - pink * np.maximum(0, r - spill - g * k * 0.8)
    rgba[..., 0] = b - spill - pink * np.maximum(0, b - spill - g * 0.85)
    return rgba


def cells(name, cols, rows):
    """Les sujets d'une grille, dans l'ordre de lecture, chacun détouré avec ses petits morceaux."""
    rgba = load(name)
    h, w = rgba.shape[:2]
    solid = cv2.dilate((rgba[..., 3] > 0.3).astype(np.uint8), np.ones((7, 7)))
    _, lab, stats, cent = cv2.connectedComponentsWithStats(solid)
    out = []
    for r in range(rows):
        for c in range(cols):
            ids = [
                i
                for i in range(1, len(stats))
                if int(cent[i][0] * cols / w) == c and int(cent[i][1] * rows / h) == r
            ]
            # Le sujet, et ce qui flotte tout près : pas les poussières de la planche.
            x, y, bw, bh, _ = stats[max(ids, key=lambda i: stats[i, 4])]
            ids = [
                i
                for i in ids
                if x - 25 < cent[i][0] < x + bw + 25 and y - 25 < cent[i][1] < y + bh + 25
            ]
            mask = np.isin(lab, ids)
            ys, xs = np.where(mask & (rgba[..., 3] > 0.35))
            crop = rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()
            crop[..., 3] *= mask[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
            out.append(unpink(crop))
    return out


def wood(rgba, k):
    """Branches et rayons trop fins : le rouge laissé par le fond magenta."""
    rgba = rgba.copy()
    rgba[..., 2] = np.minimum(rgba[..., 2], rgba[..., 1] * k + 0.02)
    return rgba


def shear(pre, k=SLOPE):
    """Redresse un profil : la gauche monte."""
    h, w = pre.shape[:2]
    m = np.float32([[1, 0, 0], [k, 1, 0]])
    return cv2.warpAffine(pre, m, (w, h + int(np.ceil(k * w))), flags=cv2.INTER_LINEAR)


def resize(pre, k):
    h, w = pre.shape[:2]
    size = (max(1, round(w * k)), max(1, round(h * k)))
    return cv2.resize(pre, size, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)


MANIFEST = {}


def put(name, pre, width, anchor, **more):
    """Range une image de la carte : `width` à l'écran au zoom 1, `anchor` en pixels de l'image."""
    h, w = pre.shape[:2]
    k = min(1, 2.2 * width / w)
    save(resize(pre, k), IMG / f"route/{name}.webp")
    scale = width / (w * k)
    MANIFEST[name] = {
        "scale": round(scale, 4),
        "x": round(anchor[0] / w, 4),
        "y": round(anchor[1] / h, 4),
        **{n: [round(p[0] / w, 4), round(p[1] / h, 4)] for n, p in more.items()},
    }


def sheared(p, k=SLOPE):
    return (p[0], p[1] + k * p[0])


def frames(sheet, prefix, box, offsets, width, foot, seat):
    """Les poses d'une bête : même cadre, calé sur la selle, donc rien ne tremble."""
    rgba = premul(load(sheet))
    x0, y0, x1, y1 = box
    big = cv2.copyMakeBorder(rgba, 40, 40, 40, 40, cv2.BORDER_CONSTANT)
    for i, (dx, dy) in enumerate(offsets):
        cut = big[y0 + dy + 40 : y1 + dy + 40, x0 + dx + 40 : x1 + dx + 40]
        # Rien de la pose voisine.
        n, lab, stats, _ = cv2.connectedComponentsWithStats((cut[..., 3] > 0.2).astype(np.uint8))
        main = 1 + int(np.argmax(stats[1:, 4]))
        near = cv2.dilate((lab == main).astype(np.uint8), np.ones((9, 9)))
        cut = cut * near[..., None]
        put(
            f"{prefix}-{i}",
            shear(cut),
            width,
            sheared((foot[0] - x0, foot[1] - y0)),
            seat=sheared((seat[0] - x0, seat[1] - y0)),
        )


def sand():
    """Le grain du sol, en ombre et lumière seulement : la couleur reste celle de l'acte."""
    t = cv2.imread(str(IMG / "terrain/boue.webp"), cv2.IMREAD_GRAYSCALE).astype(np.float32)
    t = cv2.resize(t, (256, 256), interpolation=cv2.INTER_AREA)
    t -= cv2.GaussianBlur(np.tile(t, (3, 3)), (0, 0), 40)[256:512, 256:512]
    t /= t.std()
    # Projection : 16 cases font un motif de 1024 × 512 qui se répète dans les deux sens.
    p, w, h = 16, 1024, 512
    sy, sx = np.mgrid[0:h, 0:w].astype(np.float32)
    gx, gy = sx / 64 + sy / 32, sy / 32 - sx / 64
    u, v = (gx * 32) % 256, (gy * 32) % 256
    d = cv2.remap(np.tile(t, (2, 2)), u, v, cv2.INTER_LINEAR)
    # Des creux marqués, des crêtes à peine éclairées : du sable, pas des flaques.
    a = np.where(d > 0, np.clip(d * 0.03, 0, 0.09), np.clip(-d * 0.085, 0, 0.24))
    out = np.dstack([(d > 0).astype(np.float32) * 0.92] * 3 + [a])
    out[..., :3] *= a[..., None]
    save(out, IMG / "route/sable.webp", 80)


#: Flancs peints (janvier 2027) : du haut en bas de la planche.
STRIPS = "planches boucliers pierre pillards plaques bande".split()
#: Hauteur d'un flanc à l'écran, et largeur idéale d'un panneau.
SIDE_H, PANEL_W = 31, 50
#: Ce que les véhicules demandent : longueur vue du sud, puis largeur vue de l'est, en cases.
SIDES = {
    "planches": ((5, 6), (4,)),
    "boucliers": ((6,), (4,)),
    "pierre": ((6,), (4,)),
    "plaques": ((5, 6), (3, 4)),
    "bande": ((3, 6), (2, 4)),
    "pillards": ((4, 5), (2, 3)),
}


def flanks():
    """Un flanc par longueur : des panneaux entiers, puis le plan du côté (un pixel de haut pour deux)."""
    img = cv2.imread(str(SRC.parent / "janvier/flancs.png")).astype(np.float32) / 255
    pink = (img[..., 0] > 0.6) & (img[..., 2] > 0.6) & (img[..., 1] < 0.35)
    rows = np.where(pink.mean(1) < 0.4)[0]
    bands = np.split(rows, np.where(np.diff(rows) > 1)[0] + 1)
    bands = [b for b in bands if len(b) > 40]
    assert len(bands) == len(STRIPS), len(bands)
    for name, band in zip(STRIPS, bands):
        strip = img[band[0] + 3 : band[-1] - 2]
        period = strip.shape[1] / 8
        for which, cells_ in zip(("flanc", "bout"), SIDES[name]):
            for n in cells_:
                wide = n * 32
                k = max(1, min(8, round(wide / PANEL_W)))
                cut = strip[:, : round(k * period)]
                cut = cv2.resize(cut, (wide * 2, SIDE_H * 2), interpolation=cv2.INTER_AREA)
                # Plus sombre vers le bas, et le bout tourne le dos à la lumière.
                fall = np.linspace(1.55, 0.95, cut.shape[0])[:, None, None]
                cut = np.clip(cut * fall * (1 if which == "flanc" else 0.62), 0, 1)
                pre = np.dstack([cut, np.ones(cut.shape[:2], np.float32)])
                down = which == "flanc"
                pre = shear(pre, 0.5) if down else shear(pre[:, ::-1], 0.5)[:, ::-1]
                put(f"{which}-{name}-{n}", pre, wide, (0, 0 if down else wide))


def objects():
    """Éperons et barbelés ; la fosse, le baril et l'étendard, posés sur une case ; l'ombre de la raie."""
    rgba = decoupe.key(cv2.imread(str(SRC.parent / "janvier/objets.png")))
    rgba[..., 3] = np.where(rgba[..., 3] < 0.08, 0, rgba[..., 3])
    h, w = rgba.shape[:2]
    out = []
    for i in range(8):
        x0, y0 = (i % 4) * w // 4, (i // 4) * h // 2
        part = rgba[y0 : y0 + h // 2, x0 : x0 + w // 4]
        _, lab, stats, _ = cv2.connectedComponentsWithStats(
            cv2.dilate((part[..., 3] > 0.3).astype(np.uint8), np.ones((9, 9)))
        )
        mask = lab == 1 + int(np.argmax(stats[1:, 4]))
        ys, xs = np.where(mask & (part[..., 3] > 0.35))
        cut = part[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()
        cut[..., 3] *= mask[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
        out.append(premul(unpink(cut)))
    _, wire, ram, raider, flag, barrel, pit, ray = out
    h, w = wire.shape[:2]
    put("barbeles", shear(wire, 0.5), 66, (0, h * 0.94))
    for name, pre, width in (("eperon-fer", ram, 104), ("eperon-pillard", raider, 104)):
        h, w = pre.shape[:2]
        put(name, shear(pre), width, sheared((w * 0.86, h * 0.62)))
    h, w = ray.shape[:2]
    put("raie", ray, 900, (w / 2, h / 2))
    path = decoupe.ROOT / "src/render/decor.json"
    manifest = json.loads(path.read_text())
    for n, pre, width, base in (("fosse", pit, 62, 15), ("baril", barrel, 30, 6), ("etendard", flag, 30, 4)):
        h, w = pre.shape[:2]
        k = min(1, 2.6 * width / w)
        pre = cv2.copyMakeBorder(resize(pre, k), 2, 2, 2, 2, cv2.BORDER_CONSTANT)
        save(pre, IMG / f"decor/{n}.webp", 92)
        h, w = pre.shape[:2]
        scale = width / (w - 4)
        manifest[n] = {
            "scale": round(scale, 4),
            "originX": 0.5,
            "originY": round(1 - (2 + base / scale) / h, 4),
            "top": round((h - 4) * scale - base, 1),
        }
    path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


def main():
    names = "homme foule table caisse puits borne tentes feu".split()
    names += "machine tombe armures os eclat bottes chaise cloche".split()
    subjects = cells("sujets-1", 4, 2) + cells("sujets-2", 4, 2)
    names += "convoi char wagon bete".split()
    subjects += cells("sujets-3", 2, 2)
    for n, s in zip(names, subjects):
        if n in ("chaise", "cloche", "machine", "table", "homme", "puits", "convoi", "wagon"):
            s = wood(s, 1.42)
        save(premul(s), IMG / f"sujets/{n}.webp")

    for n, s, width in zip(
        "rocher rochers cotes buisson crane arbre sel roue-cassee".split(),
        cells("decor", 4, 2),
        (92, 84, 96, 62, 66, 96, 78, 60),
    ):
        h, w = s.shape[:2]
        s = wood(s, {"buisson": 1.25, "arbre": 1.3, "roue-cassee": 1.45}.get(n, 9))
        put(n, premul(s), width, (w / 2, h * 0.9))

    frames(
        "chevaux",
        "cheval-blanc",
        (18, 60, 240, 250),
        [(0, 0), (245, -2), (486, -2), (734, 1)],
        138,
        (146, 230),
        (147, 100),
    )
    frames(
        "chevaux",
        "cheval-brun",
        (18, 336, 240, 526),
        [(0, 0), (245, -2), (486, -3), (734, 0)],
        138,
        (146, 506),
        (147, 375),
    )
    frames(
        "grand-mere",
        "grand-mere",
        (20, 14, 466, 272),
        [(0, 0), (489, 0), (0, 276), (489, 275)],
        268,
        (260, 262),
        (303, 84),
    )
    bike, worm = cells("sidecar-ver", 2, 1)
    h, w = bike.shape[:2]
    put(
        "sidecar",
        shear(premul(bike)),
        150,
        sheared((w * 0.5, h * 0.97)),
        seat=sheared((w * 0.62, h * 0.42)),
    )
    h, w = worm.shape[:2]
    put("ver", premul(worm), 330, (w / 2, h))
    leg = premul(load("patte"))
    _, lab, stats, _ = cv2.connectedComponentsWithStats((leg[..., 3] > 0.5).astype(np.uint8))
    leg = leg * (lab == 1 + int(np.argmax(stats[1:, 4])))[..., None]
    ys, xs = np.where(leg[..., 3] > 0.3)
    leg = leg[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    put("patte", leg, 170, (leg.shape[1] * 0.45, leg.shape[0] * 0.93))

    moto, wasp, arm, wheel, harpoon, ramp, flamer, shelf = cells("engins", 4, 2)
    h, w = wasp.shape[:2]
    put("guepe", shear(premul(wasp)), 128, sheared((w * 0.5, h * 0.97)))
    h, w = arm.shape[:2]
    put("mangonneau", shear(premul(arm)), 92, sheared((w * 0.5, h * 0.97)))
    # Une ombre entre les rayons, pour que la roue se lise de loin.
    face = premul(wood(wheel, 1.4))
    wy, wx = np.mgrid[0 : face.shape[0], 0 : face.shape[1]].astype(np.float32)
    far = np.hypot(wx / face.shape[1] - 0.5, wy / face.shape[0] - 0.5)
    disc = np.clip((0.485 - far) * 60, 0, 1)[..., None] * 0.72
    shade = np.dstack([np.full_like(disc, c) for c in (0.03, 0.045, 0.07)] + [np.ones_like(disc)])
    face[..., :3] *= (0.8, 0.95, 1.05)
    face = np.clip(face, 0, 1) + shade * disc * (1 - face[..., 3:])
    put("roue", face, 64, (wheel.shape[1] / 2, wheel.shape[0] / 2))
    put("harpon", premul(harpoon), 58, (harpoon.shape[1] / 2, harpoon.shape[0] * 0.9))
    put("tremplin", premul(ramp), 74, (ramp.shape[1] / 2, ramp.shape[0] * 0.75))
    sand()
    flanks()
    objects()
    (decoupe.ROOT / "src/render/route.json").write_text(
        json.dumps(MANIFEST, indent=2, sort_keys=True) + "\n"
    )

    # Ouvrages posés sur une case : même format que decoupe.py decor.
    path = decoupe.ROOT / "src/render/decor.json"
    manifest = json.loads(path.read_text())
    for n, s, width, base in (
        ("lance-flammes", flamer, 60, 14),
        ("catapulte", arm[:, ::-1], 66, 10),
        ("etagere", shelf, 58, 13),
    ):
        pre = premul(s)
        h, w = pre.shape[:2]
        k = min(1, 2.6 * width / w)
        pre = cv2.copyMakeBorder(resize(pre, k), 2, 2, 2, 2, cv2.BORDER_CONSTANT)
        save(pre, IMG / f"decor/{n}.webp", 92)
        h, w = pre.shape[:2]
        scale = width / (w - 4)
        manifest[n] = {
            "scale": round(scale, 4),
            "originX": 0.5,
            "originY": round(1 - (2 + base / scale) / h, 4),
            "top": round((h - 4) * scale - base, 1),
        }
    path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
