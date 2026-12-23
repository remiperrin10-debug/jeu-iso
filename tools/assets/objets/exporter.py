"""Range les rendus d'objets.c : une icône de 96 × 96 par objet du sac.

gcc -O3 -ffast-math -o /tmp/objets tools/assets/objets/objets.c -lm
python3 tools/assets/objets/exporter.py /tmp/objets   (depuis la racine du dépôt)
"""
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

W, SIZE, OUT = 288, 96, 'packages/client/public/images/objets/'
GREY = (0.5, 0.5, 0.5)
# Objet du jeu : modèle, couleur (liquide, étoffe, gemme…).
MODELS = {
    **{
        n: (n, GREY)
        for n in (
            'longsword shortsword dagger rapier scimitar dogslicer greataxe battleAxe mace warhammer '
            'flail pick spear club shortbow longbow steelShield leather hide chainMail lanterne torche '
            'bottes-bond ceinture-levage'
        ).split()
    },
    'staff': ('staff', (0.2, 0.5, 0.95)),
    'clothing': ('clothing', (0.2, 0.27, 0.42)),
    'potion-soins-mineure': ('potion1', (0.8, 0.08, 0.1)),
    'potion-soins-inferieure': ('potion2', (0.8, 0.08, 0.1)),
    'potion-soins-moderee': ('potion3', (0.85, 0.06, 0.14)),
    'potion-invisibilite': ('potion2', (0.5, 0.72, 0.95)),
    'elixir-vie-mineur': ('elixir', (0.35, 0.62, 0.22)),
    'elixir-vie-inferieur': ('elixir', (0.12, 0.72, 0.42)),
    'elixir-vision-noir': ('elixir', (0.45, 0.2, 0.75)),
    'antidote-inferieur': ('antidote', (0.7, 0.72, 0.15)),
    'parchemin': ('parchemin', (0.45, 0.07, 0.07)),
    'baguette': ('baguette', (0.95, 0.42, 0.12)),
    'bracelets-deviation': ('bracelets-deviation', (0.2, 0.55, 0.9)),
    'bracelet-vitesse': ('bracelet-vitesse', (0.2, 0.75, 0.68)),
    'gants-guerisseur': ('gants-guerisseur', (0.72, 0.68, 0.58)),
    'masque-demon': ('masque-demon', (0.5, 0.06, 0.05)),
    'amulette-mira': ('amulette-mira', (0.15, 0.4, 0.9)),
    'bague-cuivre': ('bague', (0.2, 0.6, 0.3)),
}
# Signe et couleur de chaque rune (tracés dans un carré de −1 à 1, y vers le bas).
RUNES = {
    'rune-puissance-arme-1': ((255, 196, 84), [[(0, 1), (0, -1)], [(-0.7, -0.3), (0, -1), (0.7, -0.3)]]),
    'rune-puissance-arme-2': (
        (255, 196, 84),
        [[(0, 1), (0, -1)], [(-0.7, -0.4), (0, -1), (0.7, -0.4)], [(-0.7, 0.3), (0, -0.3), (0.7, 0.3)]],
    ),
    'rune-frappe': ((255, 142, 62), [[(-0.5, -1), (-0.5, 1)], [(-0.5, -0.55), (0.6, 0), (-0.5, 0.55)]]),
    'rune-puissance-armure-1': ((132, 190, 255), [[(0, 1), (0, -1)], [(-0.8, -0.9), (0, 0), (0.8, -0.9)]]),
    'rune-puissance-armure-2': (
        (132, 190, 255),
        [[(0, 1), (0, -1)], [(-0.8, -0.9), (0, -0.1), (0.8, -0.9)], [(-0.8, 0.9), (0, 0.1), (0.8, 0.9)]],
    ),
    'rune-resilience': (
        (92, 150, 255),
        [[(-0.8, 1), (0.6, -0.3), (0, -1), (-0.6, -0.3), (0.8, 1)]],
    ),
    'rune-enflammee': ((255, 92, 40), [[(0.6, -1), (-0.6, 0), (0.6, 1)]]),
    'rune-glaciale': ((120, 226, 255), [[(0, -1), (0, 1)], [(-0.8, -0.5), (0.8, 0.5)], [(-0.8, 0.5), (0.8, -0.5)]]),
    'rune-electrique': ((255, 236, 96), [[(-0.5, -1), (-0.5, 0.15), (0.5, -0.15), (0.5, 1)]]),
    'rune-tonnerre': ((188, 132, 255), [[(-0.6, -1), (-0.6, 1)], [(0.6, -1), (0.6, 1)], [(-0.6, -0.4), (0.6, 0.4)]]),
    'rune-corrosive': ((150, 230, 62), [[(-0.3, 1), (-0.3, -1), (0.6, -0.2)]]),
    'rune-effroyable': ((214, 92, 226), [[(0, -1), (0, 1)], [(-0.65, -0.35), (0.65, 0.35)]]),
    'rune-vitalisante': ((255, 246, 200), [[(0, -1), (0.7, 0), (0, 1), (-0.7, 0), (0, -1)]]),
    'rune-sanglante': ((232, 36, 48), [[(-0.6, 1), (-0.6, -1), (0.6, -0.3), (0.6, 1)]]),
    'rune-ombre': ((160, 150, 196), [[(0.6, -1), (0.1, -0.5), (-0.6, -1), (-0.6, 1), (0.1, 0.5), (0.6, 1)]]),
    'rune-glissante': (
        (76, 226, 196),
        [[(0.1, -0.9), (-0.7, -0.35), (0.1, 0.2)], [(-0.1, -0.2), (0.7, 0.35), (-0.1, 0.9)]],
    ),
    'rune-resistance-energie': (
        (232, 240, 255),
        [[(-0.8, -0.8), (-0.8, 0.8), (0.8, -0.8), (0.8, 0.8), (-0.8, -0.8)]],
    ),
}


def render(model, tint):
    raw = subprocess.run([sys.argv[1], model, *map(str, tint)], capture_output=True, check=True).stdout
    im = Image.frombytes('RGBA', (W, W), raw)
    # Retire les pixels égarés, loin de l'objet.
    a = np.array(im.getchannel('A'))
    _, labels, stats, _ = cv2.connectedComponentsWithStats(a, connectivity=8)
    small = [i for i in range(1, len(stats)) if stats[i, cv2.CC_STAT_AREA] < 40]
    a[np.isin(labels, small)] = 0
    alpha = Image.fromarray(a)
    im = ImageEnhance.Color(ImageEnhance.Brightness(im.convert('RGB')).enhance(0.88)).enhance(0.84)
    im.putalpha(alpha)
    return im


def engrave(im, color, lines):
    """Signe creusé dans la pierre, qui luit."""
    cx, cy, kx, ky = W / 2 - 2, W / 2, 36, 50
    sign = Image.new('L', (W, W))
    d = ImageDraw.Draw(sign)
    for line in lines:
        pts = [(cx + x * kx, cy + y * ky) for x, y in line]
        d.line(pts, fill=255, width=13, joint='curve')
        for x, y in pts:
            d.ellipse((x - 6.5, y - 6.5, x + 6.5, y + 6.5), fill=255)
    halo = ImageChops.multiply(sign.filter(ImageFilter.GaussianBlur(13)).point(lambda v: min(255, v * 2)), im.getchannel('A'))
    out = im.copy()
    out.paste(Image.new('RGBA', im.size, (*color, 255)), (0, 0), halo.point(lambda v: v * 6 // 10))
    groove = ImageChops.offset(sign, -3, -3)
    out.paste((18, 14, 12, 255), (0, 0, W, W), groove)
    out.paste((*color, 255), (0, 0, W, W), sign)
    core = sign.filter(ImageFilter.GaussianBlur(3)).point(lambda v: max(0, v - 190) * 3)
    out.paste((255, 255, 255, 255), (0, 0, W, W), core.point(lambda v: v * 6 // 10))
    return out


def save(name, im):
    """Réduite, avec une ombre portée qui la détache du fond."""
    im = im.resize((SIZE, SIZE), Image.LANCZOS)
    shade = Image.new('RGBA', im.size)
    shade.putalpha(ImageChops.offset(im.getchannel('A'), 2, 3).filter(ImageFilter.GaussianBlur(2.2)).point(lambda v: v * 8 // 10))
    shade.alpha_composite(im)
    shade.save(f'{OUT}{name}.webp', quality=88)


os.makedirs(OUT, exist_ok=True)
for name, (model, tint) in MODELS.items():
    save(name, render(model, tint))
stone = render('rune', GREY)
for name, (color, lines) in RUNES.items():
    save(name, engrave(stone, color, lines))
