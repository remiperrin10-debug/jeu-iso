#!/usr/bin/env python3
"""Fenêtre de dialogue, dé et roue (peints avec Gemini, sources/janvier).

    python3 tools/assets/talk.py

Écrit public/images/ui/talk/{fond,face,roue}.webp : le fond de la fenêtre, une face du d20 (os et
fer, triangle qui remplit l'image, pointe en haut) et le cercle de la roue, centré.
"""

from pathlib import Path

import cv2
import numpy as np

import decoupe
import route

HERE = Path(__file__).resolve().parent
SRC = HERE / "sources/janvier"
OUT = decoupe.ROOT / "public/images/ui/talk"


def save(rgba, name, quality=90):
    OUT.mkdir(parents=True, exist_ok=True)
    img = (np.clip(rgba, 0, 1) * 255).round().astype(np.uint8)
    cv2.imwrite(str(OUT / f"{name}.webp"), img, [cv2.IMWRITE_WEBP_QUALITY, quality])


def subject(rgba, left):
    """Le plus gros sujet de cette moitié de planche, serré."""
    w = rgba.shape[1] // 2
    half = rgba[:, :w] if left else rgba[:, w:]
    solid = (half[..., 3] > 0.4).astype(np.uint8)
    _, lab, stats, _ = cv2.connectedComponentsWithStats(solid)
    i = 1 + int(np.argmax(stats[1:, 4]))
    mask = cv2.dilate((lab == i).astype(np.uint8), np.ones((3, 3)))
    ys, xs = np.where(mask)
    crop = half[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1].copy()
    crop[..., 3] *= mask[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    return crop


def pegs(wheel, count=20, rim=236):
    """La planche a vingt-quatre chevilles : on garde celle du haut, et on en remet vingt."""
    size = wheel.shape[0]
    mid = (size - 1) / 2
    yy, xx = np.mgrid[0:size, 0:size]
    far = np.hypot(xx - mid, yy - mid)
    pre = wheel.copy()
    pre[..., :3] *= pre[..., 3:]
    peg = pre * ((far > rim - 3) & (np.abs(xx - mid) < 20) & (yy < mid))[..., None]
    out = np.zeros_like(pre)
    for i in range(count):
        m = cv2.getRotationMatrix2D((mid, mid), 360 / count * i, 1)
        turned = cv2.warpAffine(peg, m, (size, size), flags=cv2.INTER_LINEAR)
        out = turned + out * (1 - turned[..., 3:])
    disc = pre * np.clip(rim + 0.5 - far, 0, 1)[..., None]
    out = disc + out * (1 - disc[..., 3:])
    a = np.maximum(out[..., 3:], 1e-3)
    out[..., :3] = np.where(out[..., 3:] > 1e-3, out[..., :3] / a, 0)
    return out


def main():
    ground = cv2.imread(str(SRC / "fond-dialogue.png")).astype(np.float32) / 255
    save(cv2.resize(ground[4:-4, 4:-4], (1200, 660), interpolation=cv2.INTER_CUBIC), "fond", 84)
    sheet = decoupe.key(cv2.imread(str(SRC / "de-roue.png"))[3:-3, 3:-3])
    face = subject(sheet, True)
    save(cv2.resize(face, (320, 277), interpolation=cv2.INTER_AREA), "face", 92)
    ring = subject(sheet, False)
    side = max(ring.shape[:2])
    square = np.zeros((side, side, 4), np.float32)
    y, x = (side - ring.shape[0]) // 2, (side - ring.shape[1]) // 2
    square[y : y + ring.shape[0], x : x + ring.shape[1]] = ring
    save(
        pegs(route.unpink(cv2.resize(square, (560, 560), interpolation=cv2.INTER_CUBIC))),
        "roue",
        92,
    )


if __name__ == "__main__":
    main()
