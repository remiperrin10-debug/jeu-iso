"""Décors provisoires dessinés (fosse à pieux, baril incendiaire, étendard), en attendant Gemini.

python3 tools/assets/decor_provisoire.py
"""
import subprocess
from pathlib import Path

import cv2
import numpy as np

OUT = Path(__file__).resolve().parents[2] / 'packages/client/public/images/decor'
Z = 4
WOOD = '<linearGradient id="w" x1="0" x2="1"><stop offset="0" stop-color="#8a5e38"/><stop offset=".35" stop-color="#7a4f2d"/><stop offset="1" stop-color="#321d10"/></linearGradient>'
IRON = '<linearGradient id="i" x1="0" x2="1"><stop offset="0" stop-color="#7d7f86"/><stop offset=".4" stop-color="#54565e"/><stop offset="1" stop-color="#1f2025"/></linearGradient>'


def stake(x, y, h):
    w = 5
    return (
        f'<path d="M{x-w} {y} L{x-w+1} {y-h*.68} L{x} {y-h} L{x+w-1} {y-h*.68} L{x+w} {y} Z" fill="url(#w)" stroke="#140b06" stroke-width="1.2"/>'
        f'<path d="M{x-w+1} {y-h*.68} L{x} {y-h} L{x+w-1} {y-h*.68} Z" fill="#c09a68" stroke="#140b06" stroke-width=".8"/>'
    )


def pit():
    c, r = (66, 46), (60, 31)
    ring = f'{c[0]-r[0]},{c[1]} {c[0]},{c[1]-r[1]} {c[0]+r[0]},{c[1]} {c[0]},{c[1]+r[1]}'
    a, b = 50, 25
    hole = f'M{c[0]-a} {c[1]} Q{c[0]-a*.45} {c[1]-b*.75} {c[0]} {c[1]-b} Q{c[0]+a*.55} {c[1]-b*.6} {c[0]+a} {c[1]} Q{c[0]+a*.5} {c[1]+b*.7} {c[0]} {c[1]+b} Q{c[0]-a*.55} {c[1]+b*.6} {c[0]-a} {c[1]} Z'
    stakes = ''.join(stake(x, y, h) for x, y, h in [(66, 40, 26), (46, 47, 25), (86, 47, 26), (66, 54, 28), (30, 53, 18), (102, 53, 18), (52, 62, 25), (80, 62, 26)])
    return 132, 82, (
        f'<defs>{WOOD}<radialGradient id="h"><stop offset="0" stop-color="#050302"/><stop offset=".8" stop-color="#1a100a"/><stop offset="1" stop-color="#3a2616"/></radialGradient></defs>'
        f'<polygon points="{ring}" fill="#4a3523" fill-opacity=".9" stroke="#1b120b" stroke-width="2" stroke-linejoin="round"/>'
        f'<path d="{hole}" fill="url(#h)" stroke="#120a05" stroke-width="2"/>'
        f'<clipPath id="k"><path d="{hole} M0 0 H132 V46 H0 Z"/></clipPath><g clip-path="url(#k)">{stakes}</g>'
        f'<path d="M{c[0]-a} {c[1]} Q{c[0]-a*.55} {c[1]+b*.6} {c[0]} {c[1]+b} Q{c[0]+a*.5} {c[1]+b*.7} {c[0]+a} {c[1]}" fill="none" stroke="#7a5a3a" stroke-width="3" stroke-linecap="round"/>'
    )


def barrel():
    body = 'M17 24 Q8 60 17 98 A29 13 0 0 0 75 98 Q84 60 75 24 Z'
    staves = ''.join(f'<path d="M{46+d*.95} {31+(1-(d/29)**2)**.5*7} Q{46+d*1.3} 62 {46+d*.95} {99+(1-(d/29)**2)**.5*11}" fill="none" stroke="#1d1009" stroke-width="1.3" opacity=".75"/>' for d in (-22, -13, -4, 5, 14, 23))
    hoops = ''.join(f'<path d="M{46-w} {y} A{w} 13 0 0 0 {46+w} {y} l0 8 A{w} 13 0 0 1 {46-w} {y+8} Z" fill="url(#i)" stroke="#0e0e10" stroke-width="1"/>' for y, w in ((32, 31), (52, 34), (84, 32)))
    return 92, 118, (
        f'<defs>{WOOD}{IRON}<radialGradient id="p"><stop offset="0" stop-color="#ffd36a"/><stop offset=".45" stop-color="#e2581c"/><stop offset="1" stop-color="#7a1608" stop-opacity="0"/></radialGradient></defs>'
        f'<path d="{body}" fill="url(#w)" stroke="#120a05" stroke-width="2"/>{staves}{hoops}'
        '<ellipse cx="46" cy="24" rx="29" ry="13" fill="#6d4627" stroke="#120a05" stroke-width="2"/><ellipse cx="46" cy="24" rx="24" ry="10" fill="#543319" stroke="#23130a" stroke-width="1"/>'
        '<path d="M46 24 q-3 -9 5 -14" fill="none" stroke="#cbb58a" stroke-width="2.6"/><circle cx="51" cy="10" r="9" fill="url(#p)"/><circle cx="51" cy="10" r="2.4" fill="#fff2b8"/>'
        '<path d="M46 59 c9 8 11 14 9 20 c-2 6 -7 8 -10 8 c-6 0 -10 -4 -10 -10 c0 -5 4 -6 5 -11 c3 2 4 5 4 7 c3 -4 4 -9 2 -14 Z" fill="#c23a14" stroke="#3a0d04" stroke-width="1.4"/><path d="M46 73 c4 4 4 11 -1 11 c-5 0 -5 -5 -2 -8 Z" fill="#f0a53a"/>'
    )


def standard():
    return 74, 168, (
        f'<defs>{WOOD}{IRON}<linearGradient id="r" x1="0" x2="1" y2=".7"><stop offset="0" stop-color="#b3302a"/><stop offset=".45" stop-color="#7f1a18"/><stop offset=".6" stop-color="#9c2622"/><stop offset="1" stop-color="#3d0b0c"/></linearGradient></defs>'
        '<path d="M16 162 L36 146 L56 162" fill="none" stroke="#160d07" stroke-width="7" stroke-linecap="round"/><path d="M16 162 L36 146 L56 162" fill="none" stroke="#6b4526" stroke-width="4.4" stroke-linecap="round"/>'
        '<rect x="33" y="14" width="6" height="148" fill="url(#w)" stroke="#140b06" stroke-width="1.2"/>'
        '<path d="M36 0 L42 12 L36 19 L30 12 Z" fill="url(#i)" stroke="#0e0e10" stroke-width="1"/>'
        '<rect x="7" y="22" width="60" height="5.4" rx="2" fill="url(#w)" stroke="#140b06" stroke-width="1.2"/>'
        '<path d="M11 27 L63 27 Q60 60 63 104 L50 94 L37 110 L24 94 L11 104 Q14 60 11 27 Z" fill="url(#r)" stroke="#1d0506" stroke-width="1.8" stroke-linejoin="round"/>'
        '<path d="M14.500 31 L59.500 31 Q57 62 59.500 97 L50 89 L37 104 L24 89 L14.500 97 Q17 62 14.500 31 Z" fill="none" stroke="#c99b45" stroke-width="1.6"/>'
        '<path d="M37 42 L52 48 Q52 68 37 78 Q22 68 22 48 Z" fill="#c99b45" stroke="#4c3410" stroke-width="1.4"/><path d="M37 48 L47 52 Q46 65 37 72 Q28 65 27 52 Z" fill="#5a1312"/><path d="M37 51 V69 M30 57 H44" stroke="#e8c777" stroke-width="2.4"/>'
        '<path d="M22 28 Q26 62 23 92 M50 28 Q46 60 50 90" stroke="#2a0708" stroke-width="3" opacity=".35" fill="none"/>'
    )


def wall(worn=False):
    # Bloc de pierre d'une case, à la hauteur d'un mur de 15 ft.
    top, left, right = '#8b8880', '#6a675f', '#474540'
    w, h, r = 132, 150, 33
    y = 34 if not worn else 62
    cx = 66
    t = f'{cx},{y-r} {w-1},{y} {cx},{y+r} 1,{y}'
    lpoly = f'1,{y} {cx},{y+r} {cx},{h-1} 1,{h-1-r}'
    rpoly = f'{w-1},{y} {cx},{y+r} {cx},{h-1} {w-1},{h-1-r}'
    lines = ''
    for k in range(1, 4):
        yy = y + k * (h - 1 - r - y) / 4
        lines += f'<path d="M1 {yy} L{cx} {yy+r} L{w-1} {yy}" fill="none" stroke="#22201d" stroke-width="2"/>'
        off = 16 if k % 2 else 34
        for x in (off, off + 32):
            if x < cx:
                a = yy + r * x / cx
                b = a - (h - 1 - r - y) / 4
                lines += f'<path d="M{x} {a} L{x} {b}" stroke="#22201d" stroke-width="1.8"/><path d="M{w-x} {a} L{w-x} {b}" stroke="#22201d" stroke-width="1.8"/>'
    chips = '<path d="M30 60 l12 16 l-6 14 M96 70 l-12 12 l8 18" stroke="#191815" stroke-width="2.4" fill="none"/>' if worn else ''
    return w, h, (
        f'<polygon points="{lpoly}" fill="{left}" stroke="#1a1916" stroke-width="2"/><polygon points="{rpoly}" fill="{right}" stroke="#1a1916" stroke-width="2"/>'
        f'<polygon points="{t}" fill="{top}" stroke="#2a2925" stroke-width="2"/>{lines}{chips}'
    )


def cradle():
    return (
        '<path d="M8 86 L66 57 L124 86 L66 115 Z" fill="#5d5952" stroke="#1a1916" stroke-width="2"/>'
        '<path d="M20 84 L66 61 L112 84 L66 107 Z" fill="#2b2925"/>'
        '<path d="M14 80 l0 14 l10 5 l0 -14 Z M108 85 l0 14 l10 -5 l0 -14 Z" fill="url(#w)" stroke="#140b06" stroke-width="1.6"/>'
    )


def ball(gone=False):
    defs = (
        f'<defs>{WOOD}{IRON}<radialGradient id="b" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#b9b3a6"/>'
        '<stop offset=".45" stop-color="#7d786e"/><stop offset="1" stop-color="#24221f"/></radialGradient></defs>'
    )
    stone = '' if gone else (
        '<ellipse cx="66" cy="92" rx="38" ry="15" fill="#000" opacity=".5"/>'
        '<circle cx="66" cy="50" r="46" fill="url(#b)" stroke="#151412" stroke-width="2.4"/>'
        '<path d="M22 40 Q66 66 110 40 M22 58 Q66 84 110 58" fill="none" stroke="#23211d" stroke-width="2.6"/>'
        '<path d="M34 47 l6 6 l7 -4 l6 7 l7 -3 l6 5 l7 -5 l7 3 l6 -7 l7 3 l6 -6" fill="none" stroke="#c2a15a" stroke-width="2.6"/>'
        '<path d="M44 20 l9 9 l-4 8 M88 78 l-8 -6 l3 -9" fill="none" stroke="#2a2723" stroke-width="2"/>'
    )
    return 132, 118, f'{defs}{cradle()}{stone}'


def lone_ball():
    _, _, body = ball()
    head, rest = body.split('</defs>')
    return 100, 100, f'{head}</defs><g transform="translate(-16 0)">{rest[rest.index("<circle"):]}</g>'


def winch(gone=False):
    rope = '' if gone else (
        '<rect x="30" y="38" width="38" height="20" rx="4" fill="#a58a5a" stroke="#2a1d0e" stroke-width="1.6"/>'
        + ''.join(f'<path d="M{34+i*6} 38 v20" stroke="#5d4a2a" stroke-width="1.6"/>' for i in range(6))
        + '<path d="M49 38 L92 0" stroke="#a58a5a" stroke-width="3.4"/>'
    )
    return 98, 116, (
        f'<defs>{WOOD}{IRON}</defs>'
        '<path d="M16 108 L30 26 L38 26 L32 108 Z M66 108 L60 26 L68 26 L82 108 Z" fill="url(#w)" stroke="#140b06" stroke-width="1.8"/>'
        '<rect x="10" y="102" width="78" height="9" rx="3" fill="url(#w)" stroke="#140b06" stroke-width="1.6"/>'
        '<rect x="22" y="43" width="54" height="10" rx="4" fill="url(#w)" stroke="#140b06" stroke-width="1.6"/>'
        f'{rope}<circle cx="80" cy="48" r="15" fill="none" stroke="#0e0e10" stroke-width="7"/><circle cx="80" cy="48" r="15" fill="none" stroke="#6b6d75" stroke-width="4"/>'
        '<path d="M80 33 V63 M65 48 H95" stroke="#6b6d75" stroke-width="3.4"/>'
    )


def main():
    rng = np.random.default_rng(3)
    for name, make in (('fosse', pit), ('baril', barrel), ('etendard', standard), ('mur', wall), ('mur-abime', lambda: wall(True)), ('boule', ball), ('boule-seule', lone_ball), ('boule-partie', lambda: ball(True)), ('treuil', winch), ('treuil-lache', lambda: winch(True))):
        w, h, body = make()
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w*Z}" height="{h*Z}">{body}</svg>'
        png = subprocess.run(['rsvg-convert'], input=svg.encode(), capture_output=True, check=True).stdout
        img = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_UNCHANGED).astype(np.float32)
        H, W = img.shape[:2]
        # Fibres et taches, pour s'accorder aux décors peints.
        grain = cv2.resize(rng.random((H // 26, W // 5)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
        spots = cv2.resize(rng.random((H // 12, W // 12)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
        img[..., :3] *= (0.72 + 0.3 * grain + 0.26 * spots)[..., None]
        img = cv2.resize(np.clip(img, 0, 255).astype(np.uint8), (w, h), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / f'{name}.webp'), img, [cv2.IMWRITE_WEBP_QUALITY, 88])


if __name__ == '__main__':
    main()
