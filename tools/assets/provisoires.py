"""Icônes provisoires des nouveaux pactes et reliques, en attendant leur peinture avec Gemini.

npm pack @iconify-json/game-icons && tar xzf iconify-json-game-icons-*.tgz
python3 tools/assets/provisoires.py package/icons.json

Silhouettes de game-icons.net (CC BY 3.0, auteurs cités dans l'écran Crédits), teintées et posées
sur un fond sombre comme les icônes peintes. `decoupe.py icones` les remplace ensuite par le même nom.
"""
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

OUT = Path(__file__).resolve().parents[2] / 'packages/client/public/images/icones'
LIST = OUT.parents[2] / 'src/render/icones.json'
SIZE = 126
GOLD, BLUE, RED, GREEN, STEEL = (
    ('#ffe9a8', '#a8691d', (30, 110, 190)),
    ('#dff4ff', '#3f7fb5', (190, 120, 40)),
    ('#ff9c86', '#8e1f18', (30, 30, 170)),
    ('#dcf5a0', '#4f7a26', (30, 130, 70)),
    ('#eef2f6', '#5d6a78', (120, 100, 80)),
)
ICONS = {
    'relique-givre': ('fangs', BLUE),
    'relique-faucon': ('eagle-head', GOLD),
    'relique-sablier': ('hourglass', GOLD),
    'relique-de': ('perspective-dice-six', STEEL),
    'relique-cloche': ('ringing-bell', GOLD),
    'relique-cape': ('cloak', BLUE),
    'relique-comptes': ('abacus', GOLD),
    'relique-enclume': ('anvil', STEEL),
    'relique-lanterne': ('old-lantern', GOLD),
    'relique-aimant': ('magnet', RED),
    'relique-sceau': ('magic-portal', BLUE),
    'relique-bottes': ('boots', STEEL),
    'pacte-oeil': ('evil-eyes', RED),
    'pacte-ecailles': ('metal-scales', STEEL),
    'pacte-voiles': ('floating-ghost', BLUE),
    'pacte-lames': ('serrated-slash', RED),
    'pacte-fanatisme': ('screaming', RED),
    'pacte-souffle': ('raise-zombie', GREEN),
    'pacte-meneur': ('overlord-helm', RED),
    'pacte-corrosif': ('acid-blob', GREEN),
    'pacte-troll': ('troll', GREEN),
    'pacte-avant-garde': ('sprint', RED),
    'pacte-sapeurs': ('war-pick', STEEL),
    'pacte-train': ('trebuchet', GOLD),
    'pacte-chair': ('heart-minus', RED),
    'pacte-jambes': ('metal-boot', STEEL),
    'pacte-source': ('well', BLUE),
    'pacte-page': ('scroll-unfurled', GOLD),
    'pacte-desertion': ('exit-door', GOLD),
    'pacte-solde': ('two-coins', GOLD),
    'pacte-etoile': ('falling-star', BLUE),
    'pacte-outils': ('broken-axe', RED),
    'pacte-route': ('broken-wall', GOLD),
    'mist': ('fog', BLUE),
    'floatingFlame': ('fluffy-flame', GOLD),
    'acidGrip': ('acid-tube', GREEN),
    'web': ('spider-web', STEEL),
    'wallOfThorns': ('thorny-vine', GREEN),
    'earthbind': ('anchor', STEEL),
    'paralyze': ('imprisoned', BLUE),
    'wallOfFire': ('firewall', RED),
    'weaponStorm': ('sword-array', STEEL),
    'confusion': ('brainstorm', RED),
    'fly': ('feathered-wing', BLUE),
    'translocate': ('teleport', BLUE),
    'mountainResilience': ('mountains', STEEL),
    'wallOfStone': ('stone-wall', STEEL),
    'howlingBlizzard': ('person-in-blizzard', BLUE),
    'toxicCloud': ('poison-cloud', GREEN),
    'impalingSpike': ('spikes-full', STEEL),
    'invokeSpirits': ('floating-ghost', GREEN),
    'dirgeOfDoom': ('screaming', RED),
    'energyAbsorption': ('energy-shield', BLUE),
    'spiralOfHorrors': ('spiral-thrust', RED),
    'shiftingForm': ('werewolf', GREEN),
    'shiftedClaws': ('triple-claws', STEEL),
    'accelerer': ('sprint', GOLD),
    'ecraser': ('energy-breath', RED),
    'ablation': ('shield-reflect', BLUE),
    'arrivee': ('fire-ring', RED),
    'conservation': ('linked-rings', BLUE),
    'ouvrage-fosse': ('spiky-pit', STEEL),
    'ouvrage-baril': ('barrel', RED),
    'ouvrage-etendard': ('vertical-banner', GOLD),
}


def mask(body, light, dark, big):
    """Silhouette en dégradé (clair en haut à gauche), en BGRA."""
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="{big}" height="{big}">'
        f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0.1" stop-color="{light}"/>'
        f'<stop offset="0.95" stop-color="{dark}"/></linearGradient></defs>'
        f'<g transform="translate(51 51) scale(.8)">{body.replace("currentColor", "url(#g)")}</g></svg>'
    )
    png = subprocess.run(['rsvg-convert'], input=svg.encode(), capture_output=True, check=True).stdout
    return cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_UNCHANGED).astype(np.float32)


def main(path):
    icons = json.loads(Path(path).read_text())['icons']
    big = SIZE * 3
    y, x = np.mgrid[0:big, 0:big] / big - 0.5
    rng = np.random.default_rng(7)
    noise = sum(
        cv2.resize(rng.random((n, n)).astype(np.float32), (big, big), interpolation=cv2.INTER_CUBIC)
        for n in (4, 9, 22)
    ) / 3 - 0.5
    for name, (icon, (light, dark, halo)) in ICONS.items():
        art = mask(icons[icon]['body'], light, dark, big)
        a = art[..., 3:] / 255
        glow = np.exp(-(x**2 + y**2) * 7)[..., None]
        base = np.array([34, 30, 24], np.float32) + noise[..., None] * 26
        img = base * (0.55 + 0.6 * glow) + np.array(halo, np.float32) * glow * 0.32
        # Ombre portée, liseré sombre, puis matière : reflet du haut et grain.
        shade = cv2.GaussianBlur(np.roll(a, (9, 7), (0, 1)), (0, 0), 7)[..., None]
        img = img * (1 - 0.75 * shade)
        rim = cv2.dilate(a, np.ones((7, 7)))[..., None]
        img = img * (1 - 0.8 * rim)
        soft = cv2.GaussianBlur(a, (0, 0), 6)
        relief = np.clip((soft - np.roll(soft, (5, 5), (0, 1))) * 1.3, -0.5, 0.5)[..., None]
        fill = art[..., :3] / np.maximum(a, 1e-3) * (0.9 + relief + noise[..., None] * 0.5)
        img = img * (1 - a) + np.clip(fill, 0, 255) * a
        small = cv2.resize(np.clip(img, 0, 255).astype(np.uint8), (SIZE, SIZE), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / f'{name}.webp'), small, [cv2.IMWRITE_WEBP_QUALITY, 86])
    # Le jeu ne charge que les icônes de cette liste.
    known = sorted(p.stem for p in OUT.glob('*.webp'))
    LIST.write_text(json.dumps(known, indent=2) + '\n')
    print(len(ICONS), 'icônes provisoires')


if __name__ == '__main__':
    main(sys.argv[1])
