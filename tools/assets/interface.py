"""Matières de l'interface (cadre, parchemin), dessinées par programme.

python3 tools/assets/interface.py
    images/ui : cadre de bois et de laiton (découpe en 9), parchemin raccordable.
"""
from pathlib import Path

import cairosvg
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'packages/client'
UI = ROOT / 'public/images/ui'

GOLD = '''<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9ae"/>
<stop offset=".45" stop-color="#cf9f4c"/><stop offset="1" stop-color="#7a5524"/></linearGradient>
<radialGradient id="b"><stop offset="0" stop-color="#3b2c1c"/><stop offset="1" stop-color="#0f0b08"/>
</radialGradient></defs>'''


def svg(body, w, h, scale=1):
    raw = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{GOLD}{body}</svg>'
    png = cairosvg.svg2png(raw.encode(), output_width=w * scale, output_height=h * scale)
    return cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_UNCHANGED)


def save(path, img, q=92):
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(path), img, [cv2.IMWRITE_WEBP_QUALITY, q])


def frame():
    corner = '''<path d="M1 1h24l-5 7h-8l-4 4v8l-7 5z" fill="url(#g)" stroke="#1a1008"/>
<circle cx="7" cy="7" r="2.6" fill="#ffe7a6" stroke="#4a3010"/>
<path d="M14 14l5-1-1 5-5 1z" fill="url(#g)" stroke="#2a1a0a" stroke-width=".7"/>'''
    turns = ''.join(f'<g transform="rotate({a} 48 48)">{corner}</g>' for a in (0, 90, 180, 270))
    body = f'''<rect x="1" y="1" width="94" height="94" fill="none" stroke="#0b0704" stroke-width="2"/>
<rect x="4.5" y="4.5" width="87" height="87" fill="none" stroke="#3a2614" stroke-width="6"/>
<rect x="3" y="3" width="90" height="90" fill="none" stroke="#6a4a28" stroke-width="1"/>
<rect x="8.5" y="8.5" width="79" height="79" fill="none" stroke="#b98d45" stroke-width="1.4"/>
<rect x="10" y="10" width="76" height="76" fill="none" stroke="#1a1008" stroke-width="1"/>{turns}'''
    save(UI / 'cadre.webp', svg(body, 96, 96), 100)
    save(UI / 'cadre-2x.webp', svg(body, 96, 96, 2), 100)


def parchment(n=512):
    rng = np.random.default_rng(7)
    fx, fy = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    def noise(power):
        # Bruit filtré par transformée de Fourier : raccordable par construction.
        z = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) / f**power).real
        return (z - z.mean()) / z.std()
    v = 0.55 * noise(1.5) + 0.28 * noise(0.7)
    base = np.array([138, 180, 208], np.float32)  # bleu, vert, rouge
    dark = np.array([84, 124, 158], np.float32)
    t = np.clip(0.36 + 0.16 * v, 0, 1)[..., None]
    save(UI / 'parchemin.webp', np.clip(base * (1 - t) + dark * t, 0, 255).astype(np.uint8), 86)


if __name__ == '__main__':
    frame()
    parchment()
