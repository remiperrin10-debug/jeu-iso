#!/usr/bin/env python3
"""Portraits des engins de siège (bélier, catapulte), tirés de leurs figurines : pas de peinture à
refaire. Fond sombre éclairé derrière l'engin, comme les autres portraits (183 × 206).

    python3 tools/assets/portraits_engins.py
"""
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

IMAGES = Path(__file__).resolve().parents[2] / "packages/client/public/images"
W, H = 183, 206
# Engin : agrandissement, puis place du centre de la figurine dans le cadre.
ENGINS = {"belier": (0.95, 0.52, 0.56), "catapulte": (0.92, 0.5, 0.54)}


def fond() -> Image.Image:
    """Pierre sombre, plus claire derrière l'engin."""
    im = Image.new("RGB", (W, H), (23, 20, 18))
    halo = Image.new("L", (W, H), 0)
    ImageDraw.Draw(halo).ellipse((-10, 10, W + 10, H - 20), fill=150)
    halo = halo.filter(ImageFilter.GaussianBlur(38))
    im.paste(Image.new("RGB", (W, H), (92, 78, 60)), (0, 0), halo)
    bruit = Image.effect_noise((W, H), 26).filter(ImageFilter.GaussianBlur(1.2)).convert("RGB")
    return ImageChops.soft_light(im, bruit)


for nom, (echelle, cx, cy) in ENGINS.items():
    fig = Image.open(IMAGES / f"figurines/{nom}.webp").convert("RGBA")
    fig = fig.crop(fig.getbbox())
    k = echelle * max(W / fig.width, 0.8)
    fig = fig.resize((round(fig.width * k), round(fig.height * k)), Image.LANCZOS)
    im = fond()
    x, y = round(W * cx - fig.width / 2), round(H * cy - fig.height / 2)
    ombre = Image.new("L", (W, H), 0)
    ombre.paste(fig.getchannel("A"), (x + 5, y + 8))
    ombre = ombre.filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.65))
    im.paste(Image.new("RGB", (W, H), (8, 6, 5)), (0, 0), ombre)
    im.paste(fig.convert("RGB"), (x, y), fig.getchannel("A"))
    im.save(IMAGES / f"portraits/{nom}.webp", quality=88)
    print(nom, im.size)
