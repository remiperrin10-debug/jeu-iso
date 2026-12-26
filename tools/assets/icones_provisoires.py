"""Icônes provisoires des reliques et pactes du 26/12/2026, en attendant leur peinture (Gemini) :
une icône existante reteintée, et une petite vignette d'une autre dans le coin."""
import colorsys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

D = Path(__file__).resolve().parents[2] / 'packages/client/public/images/icones'
# nom : (fond, vignette, décalage de teinte)
MIX = {
    'relique-verbe': ('relique-grimoire', 'sureStrike', 0.55),
    'relique-bombe': ('summonElemental', 'fireball', 0.0),
    'relique-ressort': ('ouvrage-fosse', 'recharger', 0.08),
    'relique-onde': ('forceBolt', 'noiseBlast', 0.1),
    'relique-linceul': ('sanctuary', 'bouclier', 0.5),
    'relique-fond': ('ouvrage-chaudron', 'maintenir', 0.05),
    'relique-stupeur': ('daze', 'bracelet', 0.15),
    'relique-avarice': ('or', 'relique-de', 0.95),
    'relique-epines': ('relique-ronces', 'relique-gemme', 0.45),
    'relique-metronome': ('relique-sablier', 'relique-cloche', 0.6),
    'pacte-encre': ('pacte-page', 'vampiricFeast', 0.9),
    'pacte-legion': ('pacte-horde', 'pacte-desertion', 0.55),
    'pacte-ermite': ('cacher', 'accelerer', 0.7),
    'pacte-talion': ('pacte-lames', 'frapper', 0.95),
    'pacte-paille': ('pacte-vermoulu', 'reparer', 0.05),
}


def shift(im, dh):
    a = np.asarray(im.convert('HSV')).copy()
    a[..., 0] = (a[..., 0].astype(int) + int(dh * 255)) % 256
    return Image.fromarray(a, 'HSV').convert('RGB')


for name, (base, corner, dh) in MIX.items():
    im = shift(Image.open(D / f'{base}.webp').convert('RGB').resize((126, 126), Image.LANCZOS), dh)
    small = Image.open(D / f'{corner}.webp').convert('RGB').resize((50, 50), Image.LANCZOS)
    im.paste(small, (72, 72))
    ImageDraw.Draw(im).rectangle((71, 71, 121, 121), outline=(196, 152, 74), width=2)
    im.save(D / f'{name}.webp', quality=90)
print(len(MIX), 'icônes')
