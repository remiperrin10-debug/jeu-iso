"""Matières de l'interface (cadre, parchemin) et icônes provisoires, dessinées par programme.

python3 tools/assets/interface.py
    images/ui : cadre de bois et de laiton (découpe en 9), parchemin raccordable.
    images/icones : une icône pour chaque sort ou action qui n'en a pas encore de peinte
    (tools/assets/decoupe.py icones). Une icône déjà présente n'est jamais écrasée.
"""
import json
from pathlib import Path

import cairosvg
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'packages/client'
UI, ICONS, FX, DECOR = (ROOT / 'public/images' / d for d in ('ui', 'icones', 'effets', 'decor'))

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


S = 'fill="none" stroke="url(#g)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"'
F = 'fill="url(#g)" stroke="#1a1008" stroke-width="1"'
SWORD = f'<path d="M50 8l6 0 0 6L29 41l-6-6z" {F}/><path d="M17 32l15 15M23 41L11 53" {S}/>'
SYMBOLS = {
    'frapper': SWORD,
    'tirer': f'<path d="M20 8c24 6 30 24 36 36M20 8l36 36" {S}/><path d="M10 54L44 20M44 20l-10 1M44 20l-1 10" {S}/>',
    'lancer': f'<path d="M54 10L36 20 28 36l8 0 16-14z" {F}/><path d="M30 36L20 46M8 34h12M10 46h6M20 54h4" {S}/>',
    'morsure': f'<path d="M8 18c14-8 34-8 48 0l-5 14-6-10-6 12-7-12-7 12-6-12-6 10z" {F}/><path d="M12 48l6-10 6 10 8-12 8 12 6-10 6 10c-12 8-28 8-40 0z" {F}/>',
    'relever': f'<circle cx="32" cy="14" r="6" {F}/><path d="M32 22v18M32 28l-12 6M32 28l12-8M32 40l-8 16M32 40l10 14M54 30V10M48 16l6-6 6 6" {S}/>',
    'echapper': f'<path d="M10 24a8 8 0 0 1 16 0v6M54 40a8 8 0 0 1-16 0v-6M22 44l6-6M42 26l-6 6M26 50l2-6M44 16l-4 6" {S}/>',
    'vomir': f'<circle cx="32" cy="28" r="18" {S}/><path d="M22 22l6 4M42 22l-6 4M26 38c4-5 8-5 12 0v14c-4 6-8 6-12 0z" {S}/>',
    'renverser': f'<circle cx="16" cy="38" r="6" {F}/><path d="M24 42l18 4 14-6M42 46l12 8M8 54h48M50 10c-8 0-16 6-18 16M32 26l-4-8M32 26l8-4" {S}/>',
    'saisir': f'<path d="M18 34V18a4 4 0 0 1 8 0v-4a4 4 0 0 1 8 0v3a4 4 0 0 1 8 0v5a4 4 0 0 1 7 1v15c0 12-8 18-16 18-10 0-16-8-22-20 3-5 6-3 7 0z" {F}/>',
    'souffle': f'<path d="M8 32L56 10v44z" {F}/><path d="M22 32h26M30 24l16-6M30 40l16 6" stroke="#3a1a08" stroke-width="3"/>',
    'degainer': f'{SWORD}<path d="M36 54c8 0 18-6 18-18M54 36l-6 5M54 36l5 6" {S}/>',
    'marcher': f'<path d="M22 8h16v22c4 8 18 6 18 18v6H18V38z" {F}/><path d="M22 18h16M4 24h10M4 36h8M4 48h8" {S}/>',
    'pas': f'<ellipse cx="22" cy="40" rx="7" ry="11" {F}/><circle cx="22" cy="56" r="4" {F}/><ellipse cx="42" cy="20" rx="7" ry="11" {F}/><circle cx="42" cy="36" r="4" {F}/>',
    'furtif': f'<path d="M32 6C16 10 12 28 10 56h44C52 28 48 10 32 6z" {F}/><path d="M32 16c-9 3-11 13-11 22 6 5 16 5 22 0 0-9-2-19-11-22z" fill="#120c08"/><path d="M26 30h4M34 30h4" stroke="#ffe9ae" stroke-width="3"/>',
    'cacher': f'<path d="M6 32c14-20 38-20 52 0-14 20-38 20-52 0z" {S}/><circle cx="32" cy="32" r="8" {F}/><path d="M12 54L52 10" {S}/>',
    'chercher': f'<circle cx="27" cy="27" r="17" {S}/><path d="M40 40l15 15" {S} /><path d="M18 26c5-7 13-7 18 0-5 7-13 7-18 0z" {F}/>',
    'escalader': f'<path d="M20 6v52M44 6v52M20 16h24M20 28h24M20 40h24M20 52h24" {S}/>',
    'sauter': f'<path d="M8 50c8-34 34-38 42-12M50 38l-11-3M50 38l5-10" {S}/><path d="M4 56h16M42 56h18" {S}/>',
    'charger': f'<path d="M58 32L34 16v9H8v14h26v9z" {F}/><path d="M4 18h16M4 46h16" {S}/>',
    'bouclier': f'<path d="M32 6l22 7c0 22-6 36-22 45C16 49 10 35 10 13z" {F}/><path d="M32 14v36M18 26h28" stroke="#3a2410" stroke-width="4"/>',
    'demoraliser': f'<path d="M32 6c-14 0-22 9-22 21 0 8 4 12 8 15v8h28v-8c4-3 8-7 8-15C54 15 46 6 32 6z" {F}/><circle cx="23" cy="28" r="6" fill="#120c08"/><circle cx="41" cy="28" r="6" fill="#120c08"/><path d="M32 34l-3 7h6zM26 44v7M32 44v7M38 44v7" stroke="#120c08" stroke-width="2"/>',
    'retarder': f'<path d="M16 6h32M16 58h32M20 8c0 16 10 16 10 24S20 40 20 56M44 8c0 16-10 16-10 24s10 8 10 24" {S}/><path d="M24 54c2-9 14-9 16 0zM26 16h12l-6 9z" {F}/>',
    'rage': f'<path d="M8 14l18 10M56 14L38 24" {S}/><circle cx="20" cy="32" r="5" fill="#e0522e"/><circle cx="44" cy="32" r="5" fill="#e0522e"/><path d="M14 52l6-8 6 8 6-8 6 8 6-8 6 8" {S}/>',
    'proie': f'<circle cx="32" cy="32" r="20" {S}/><circle cx="32" cy="32" r="5" {F}/><path d="M32 4v14M32 46v14M4 32h14M46 32h14" {S}/>',
    'soigner': f'<path d="M24 8h16v16h16v16H40v16H24V40H8V24h16z" {F}/>',
    'maintenir': f'<circle cx="32" cy="32" r="22" {S}/><path d="M32 12l17 30H15z" {S}/><circle cx="32" cy="32" r="4" {F}/>',
    'pousser': f'<path d="M6 24h24v-10l28 18-28 18V40H6z" {F}/>',
    'desarmer': f'<path d="M46 6l6 0 0 6L38 26l-6-6z" {F}/><path d="M26 26l12 12M20 44L10 54M28 34l-4 5M44 40l8 8M36 46l2 10M50 32l8 0" {S}/>',
    'feinter': f'<path d="M6 12c12 4 18 4 24 0 0 20-4 30-12 34C10 42 6 32 6 12z" {F}/><path d="M34 22c8 4 16 4 24 0 0 18-4 28-12 32-6-3-10-9-11-18" {S}/><path d="M12 24h4M21 24h4M14 34c3 3 6 3 8 0" stroke="#120c08" stroke-width="2.5" fill="none"/>',
    'objet': f'<circle cx="32" cy="40" r="16" {S}/><path d="M22 18l10-10 10 10-10 9z" {F}/>',
    'allonge': f'<path d="M6 32h48M54 32L42 22M54 32L42 42M6 24v16" {S}/>',
    'elargir': f'<circle cx="32" cy="32" r="9" {F}/><path d="M32 16V4M32 60V48M16 32H4M60 32H48M27 9l5-5 5 5M27 55l5 5 5-5M9 27l-5 5 5 5M55 27l5 5-5 5" {S}/>',
    'parchemin': f'<path d="M14 10h32c-4 4-4 8 0 10v26H22c0 6-10 8-12 0h30M46 20h10c0-8-4-10-10-10M20 24h18M20 32h18" {S}/>',
}

# Sorts sans icône peinte : l'éclat de magie qui leur ressemble.
SPELLS = {
    'fear': 'ombres', 'fireball': 'feu', 'slow': 'arcane', 'vampiricFeast': 'griffes',
    'fortifySummoning': 'cercle-arcane', 'scrambleBody': 'ombres', 'daze': 'arcane',
    'vitalityLash': 'lumiere', 'ignition': 'flamme', 'frostbite': 'glace',
    'guidance': 'cercle-sacre', 'command': 'onde', 'enfeeble': 'fumee',
    'dizzyingColors': 'arcane', 'thunderstrike': 'foudre', 'sanctuary': 'cercle-sacre',
    'soothe': 'lumiere', 'sureStrike': 'lumiere', 'runicWeapon': 'cercle-arcane',
    'blur': 'fumee', 'noiseBlast': 'onde', 'resistEnergy': 'cercle-arcane', 'haste': 'foudre',
    'blindness': 'ombres', 'lightningBolt': 'foudre', 'heroism': 'lumiere',
    'invisibility': 'fumee', 'seeTheUnseen': 'lumiere', 'darkvision': 'ombres',
    'darkness': 'ombres', 'dispelMagic': 'cercle-arcane', 'courageousAnthem': 'cercle-sacre',
    'flurryOfClaws': 'griffes',
}
PROPS = {'porte': 'porte-fermee', 'abri': 'palissade', 'sac': 'sac'}


def on_dark(img):
    """Pose une image (opaque sur noir, ou transparente) au centre d'une tuile sombre de 104 px."""
    tile = svg('<rect width="104" height="104" fill="url(#b)"/>', 104, 104)[..., :3].astype(np.float32)
    k = 96 / max(img.shape[:2])
    img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).astype(np.float32)
    h, w = img.shape[:2]
    y, x = (104 - h) // 2, (104 - w) // 2
    part = tile[y : y + h, x : x + w]
    if img.shape[2] == 4:
        a = img[..., 3:] / 255
        part[:] = part * (1 - a) + img[..., :3] * a
    else:
        part[:] = part + img
    return np.clip(tile, 0, 255).astype(np.uint8)


def icons():
    painted = {p.stem for p in ICONS.glob('*.webp')}
    todo = {n: svg(body, 64, 64, 2) for n, body in SYMBOLS.items()}
    todo |= {n: cv2.imread(str(FX / f'{f}.webp'), cv2.IMREAD_UNCHANGED) for n, f in SPELLS.items()}
    todo |= {n: cv2.imread(str(DECOR / f'{f}.webp'), cv2.IMREAD_UNCHANGED) for n, f in PROPS.items()}
    for name, img in todo.items():
        if name not in painted:
            save(ICONS / f'{name}.webp', on_dark(img), 90)
    known = sorted(p.stem for p in ICONS.glob('*.webp'))
    (ROOT / 'src/render/icones.json').write_text(json.dumps(known, indent=2) + '\n')
    print(len(known), 'icônes')


if __name__ == '__main__':
    frame()
    parchment()
    icons()
