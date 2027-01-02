"""Sols peints de la Route : la terre, la piste, le sel, et des plaques à poser dessus.

python3 tools/assets/sol_route.py

Part des textures peintes de public/images/terrain (boue, herbe, dalles, pierre). Chaque sol est
composé vu de dessus sur un carré de 16 cases qui se raccorde, puis couché en vue isométrique dans un
rectangle de 1024 x 512 qui se raccorde aussi (une case : 64 x 32 pixels ; les nuances : 32 cases). Le jeu les pose en
multiplication sur la couleur de l'acte (render/roadGround.ts) : ils sont donc clairs, autour du blanc.

Écrit public/images/route/sol-*.webp et plaque-*.webp.
"""

from pathlib import Path

import cv2
import numpy as np
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2] / "packages/client/public/images"
SRC = ROOT / "terrain"
OUT = ROOT / "route"
#: Pixels par case, vu de dessus.
PX = 64
rng = np.random.default_rng(1927)


def load(name):
    return cv2.imread(str(SRC / f"{name}.webp")).astype(np.float32) / 255.0


def tiled(tex, cells_per_tile, cells):
    """La texture répétée sur `cells` cases, une copie toutes les `cells_per_tile` cases."""
    side = cells_per_tile * PX
    small = cv2.resize(tex, (side, side), interpolation=cv2.INTER_AREA)
    n = cells // cells_per_tile
    return np.tile(small, (n, n, 1))


def noise(size, beta, seed):
    """Bruit fractal qui se raccorde, entre 0 et 1 (spectre en 1/f^beta)."""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(size)
    fx, fy = np.meshgrid(f, f)
    k = np.sqrt(fx * fx + fy * fy)
    k[0, 0] = 1
    spec = (r.normal(size=(size, size)) + 1j * r.normal(size=(size, size))) / k**beta
    spec[0, 0] = 0
    n = np.real(np.fft.ifft2(spec))
    lo, hi = np.percentile(n, [1, 99])
    return np.clip((n - lo) / (hi - lo), 0, 1).astype(np.float32)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def iso(top, w, h):
    """Couche une image vue de dessus (carrée, qui se raccorde) en vue isométrique."""
    side = top.shape[0]
    sy, sx = np.mgrid[0:h, 0:w].astype(np.float32)
    gx = (sx / 32 + sy / 16) / 2 * PX
    gy = (sy / 16 - sx / 32) / 2 * PX
    return cv2.remap(top, np.mod(gx, side), np.mod(gy, side), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)


def around_white(img, level):
    """Ramène la couleur moyenne au gris clair `level` : la teinte vient du jeu."""
    mean = img.reshape(-1, 3).mean(axis=0)
    return np.clip(img / mean * level, 0, 1)


def save(img, name, quality=88):
    OUT.mkdir(parents=True, exist_ok=True)
    data = np.clip(img * 255, 0, 255).astype(np.uint8)
    cv2.imwrite(str(OUT / f"{name}.webp"), data, [cv2.IMWRITE_WEBP_QUALITY, quality])
    print(f"{name}.webp", data.shape[1], "x", data.shape[0])


def pebbles(img, count, seed, dark=0.55, light=1.18):
    """Des cailloux : une tache claire et son ombre, posés en se raccordant."""
    r = np.random.default_rng(seed)
    side = img.shape[0]
    out = img.copy()
    for _ in range(count):
        x, y = r.integers(0, side, 2)
        rad = int(r.integers(2, 5))
        shade = tuple(float(v) for v in img[y % side, x % side] * dark)
        for dx in (-side, 0, side):
            for dy in (-side, 0, side):
                cv2.ellipse(out, (int(x + dx + 1), int(y + dy + 1)), (rad, max(1, rad - 1)), 0, 0, 360, shade, -1)
        tone = float(r.uniform(0.85, light))
        hue = np.array([0.9, 0.95, 1.0]) * tone
        base = img[y % side, x % side] * 1.25
        for dx in (-side, 0, side):
            for dy in (-side, 0, side):
                cv2.ellipse(out, (int(x + dx), int(y + dy)), (rad, max(1, rad - 1)), 0, 0, 360, tuple(float(v) for v in base * hue), -1)
    return cv2.GaussianBlur(out, (0, 0), 0.6)


def earth(cells=16):
    """La terre hors piste : deux échelles de boue, des touffes d'herbe sèche, des cailloux."""
    side = cells * PX
    boue = load("boue")
    a = tiled(boue, 4, cells)
    b = tiled(cv2.flip(cv2.rotate(boue, cv2.ROTATE_90_CLOCKWISE), 1), 8, cells)
    m = smooth(noise(side, 1.6, 11), 0.35, 0.65)[..., None]
    base = a * (1 - m) + b * m
    herbe = tiled(load("herbe"), 4, cells)
    straw = herbe.mean(axis=2, keepdims=True) * np.array([0.55, 0.86, 1.0]) * 1.5
    g = smooth(noise(side, 2.1, 12), 0.66, 0.8)[..., None] * 0.75
    base = base * (1 - g) + straw * base.mean() / straw.mean() * g
    tone = 0.82 + 0.36 * noise(side, 2.4, 13)[..., None]
    return pebbles(base * tone, 110, 14), side


def track(cells=16):
    """La piste : terre tassée, ornières dans le sens de la marche, gravier."""
    side = cells * PX
    boue = load("boue")
    base = cv2.GaussianBlur(tiled(boue, 4, cells), (0, 0), 1.1)
    base = base * (0.9 + 0.2 * noise(side, 2.2, 21)[..., None])
    yy, xx = np.mgrid[0:side, 0:side].astype(np.float32)
    ruts = np.zeros((side, side), np.float32)
    r = np.random.default_rng(22)
    for row in np.arange(0.5, cells, 1.0):
        width = float(r.uniform(3.5, 7.5))
        depth = float(r.uniform(0.1, 0.24))
        # Une ondulation qui se raccorde d'un bout à l'autre.
        wave = sum(
            float(r.uniform(1.5, 5)) * np.sin(2 * np.pi * k * xx / side + float(r.uniform(0, 6.28)))
            for k in (1, 2, 3)
        )
        d = np.abs(yy - (row * PX + wave))
        d = np.minimum(d, side - d)
        ruts += depth * np.exp(-((d / width) ** 2))
        # Le bourrelet clair à côté de l'ornière.
        ruts -= depth * 0.45 * np.exp(-(((d - width * 1.7) / (width * 0.8)) ** 2))
    base = base * (1 - np.clip(ruts, -0.2, 0.5))[..., None]
    return pebbles(base, 220, 23, dark=0.5, light=1.2), side


def salt(cells=16):
    """Le sel du Miroir : des plaques à cinq ou six côtés, fendues, presque blanches."""
    side = cells * PX
    r = np.random.default_rng(31)
    n = 19
    pts = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1).reshape(-1, 2) + r.uniform(0.1, 0.9, (n * n, 2))) / n * side
    tone = r.uniform(0.88, 1.0, len(pts))
    tiles = np.concatenate([pts + np.array([dx, dy]) for dx in (-side, 0, side) for dy in (-side, 0, side)])
    tree = cKDTree(tiles)
    yy, xx = np.mgrid[0:side, 0:side]
    d, i = tree.query(np.stack([xx.ravel(), yy.ravel()], -1), k=2)
    edge = (d[:, 1] - d[:, 0]).reshape(side, side).astype(np.float32)
    plate = tone[i[:, 0] % len(pts)].reshape(side, side).astype(np.float32)
    wide = cv2.resize(noise(256, 1.8, 33), (side, side), interpolation=cv2.INTER_CUBIC)
    # Le sel se soulève en bourrelets clairs le long des fentes ; la fente elle-même est fine, et ne
    # se voit pas partout.
    ridge = np.exp(-((edge / (3.0 + 3.0 * wide)) ** 2))
    crack = (1 - smooth(edge, 0.2, 1.6)) * (0.35 + 0.65 * smooth(wide, 0.25, 0.7))
    hollow = 1 - 0.17 * np.exp(-(((edge - 8) / 6.0) ** 2))
    grain = load("boue").mean(axis=2)
    grain = np.tile(cv2.resize(grain, (4 * PX, 4 * PX)), (cells // 4, cells // 4))
    grain = grain / grain.mean()
    v = plate * hollow * (0.86 + 0.14 * grain) * (0.88 + 0.2 * noise(side, 2.3, 32))
    v = np.clip(v * (1 + 0.1 * ridge), 0, 1.02) * (1 - 0.42 * crack)
    return np.dstack([v * 1.0, v * 0.985, v * 0.95]), side


def shades(cells=32):
    """De grandes nuances, chaudes et froides, pour que la terre ne se répète pas à l'œil."""
    side = cells * PX // 2
    light = 0.84 + 0.2 * noise(side, 2.6, 41)
    warm = noise(side, 2.8, 42) - 0.5
    img = np.dstack([light * (1 - 0.1 * warm), light, light * (1 + 0.1 * warm)])
    big = cv2.resize(np.clip(img, 0, 1).astype(np.float32), (cells * PX, cells * PX), interpolation=cv2.INTER_CUBIC)
    return big, cells * PX


def patch(tex, cells, seed, tint, cover=0.5, holes=0.0, cells_per_tile=4):
    """Une plaque posée au sol : un morceau de texture peinte, aux bords déchiquetés."""
    side = cells * PX
    top = tiled(tex, cells_per_tile, 16)[:side, :side] * np.array(tint, np.float32)
    yy, xx = np.mgrid[0:side, 0:side].astype(np.float32)
    rad = np.hypot((xx - side / 2) / (side / 2), (yy - side / 2) / (side / 2))
    n = cv2.resize(noise(256, 1.9, seed), (side, side), interpolation=cv2.INTER_CUBIC)
    shape = smooth(1 - rad + (n - 0.5) * 0.9, 1 - cover - 0.12, 1 - cover + 0.16) * smooth(1 - rad, 0.03, 0.3)
    if holes:
        gaps = cv2.resize(noise(256, 1.3, seed + 1), (side, side), interpolation=cv2.INTER_CUBIC)
        shape = shape * smooth(gaps, holes - 0.08, holes + 0.08)
    # On couche le carré en losange : (x, y) -> ((x - y) / 2 + côté / 2, (x + y) / 4).
    w, h = side, side // 2
    sy, sx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = sx - w / 2
    gx = u + 2 * sy
    gy = 2 * sy - u
    inside = (gx >= 0) & (gx < side - 1) & (gy >= 0) & (gy < side - 1)
    rgb = cv2.remap(top, gx, gy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    alpha = cv2.remap(shape, gx, gy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0) * inside
    return np.dstack([rgb, alpha])


def save_patch(rgba, name, quality=86):
    data = np.clip(rgba * 255, 0, 255).astype(np.uint8)
    cv2.imwrite(str(OUT / f"{name}.webp"), data, [cv2.IMWRITE_WEBP_QUALITY, quality])
    print(f"{name}.webp", data.shape[1], "x", data.shape[0])


def main():
    top, _ = earth()
    save(iso(around_white(top, 0.86), 1024, 512), "sol-terre")
    top, _ = track()
    save(iso(around_white(top, 0.86), 1024, 512), "sol-piste")
    top, _ = salt()
    save(iso(np.clip(top, 0, 1).astype(np.float32), 1024, 512), "sol-sel")
    top, _ = shades()
    save(iso(top.astype(np.float32), 2048, 1024), "sol-nuances", 80)

    herbe, dalles, pierre, boue = load("herbe"), load("dalles"), load("pierre"), load("boue")
    straw = np.repeat(herbe.mean(axis=2, keepdims=True), 3, 2) * 1.9
    save_patch(patch(straw, 8, 51, (0.42, 0.8, 1.0), cover=0.6, holes=0.36), "plaque-herbe-1")
    save_patch(patch(herbe * 1.5, 6, 52, (0.55, 0.8, 0.85), cover=0.5, holes=0.5), "plaque-herbe-2")
    save_patch(patch(dalles * 1.25, 8, 53, (0.78, 0.9, 1.0), cover=0.5, holes=0.45), "plaque-dalles-1")
    save_patch(patch(dalles * 1.2, 5, 54, (0.72, 0.86, 1.0), cover=0.55, holes=0.38), "plaque-dalles-2")
    save_patch(patch(pierre * 1.1, 6, 55, (0.7, 0.82, 0.95), cover=0.42, holes=0.5), "plaque-pierre")
    save_patch(patch(boue * 0.95, 9, 56, (0.8, 0.85, 0.95), cover=0.5), "plaque-terre-sombre")
    sel, _ = salt()
    save_patch(patch(sel[: 16 * PX, : 16 * PX].astype(np.float32), 9, 57, (1, 1, 1), cover=0.55, holes=0.3, cells_per_tile=16), "plaque-sel")


if __name__ == "__main__":
    main()
