"""Range les rendus d'engins.c : figurines (bélier, catapulte) et décors (baliste, échelle, chaudron,
herse).

gcc -O3 -ffast-math -o /tmp/engins tools/assets/engins/engins.c -lm
python3 tools/assets/engins/exporter.py /tmp/engins   (depuis la racine du dépôt)
"""
import json
import subprocess
import sys

from PIL import Image, ImageEnhance

K, W, GX, GY = 6.0, 768, 384.0, 768 * 0.72  # 6 px par pixel de jeu ; point au sol
PUB, SRC = 'packages/client/public/images/', 'packages/client/src/render/'
out = {}
for name in ('belier', 'catapulte', 'baliste', 'echelle', 'chaudron', 'herse'):
    raw = subprocess.run([sys.argv[1], name], capture_output=True, check=True).stdout
    im = Image.frombytes('RGBA', (W, W), raw)
    alpha = im.getchannel('A')
    im = ImageEnhance.Color(ImageEnhance.Brightness(im.convert('RGB')).enhance(0.74)).enhance(0.78)
    im.putalpha(alpha)
    out[name] = (im, im.getbbox())

figs = json.load(open(SRC + 'figurines.json'))
for name in ('belier', 'catapulte'):
    im, (x0, y0, x1, y1) = out[name]
    f = 244 / max(x1 - x0, y1 - y0)
    w, h = round((x1 - x0) * f), round((y1 - y0) * f)
    part = im.crop((x0, y0, x1, y1)).resize((w, h), Image.LANCZOS)
    page = Image.new('RGBA', (256, 256))
    ox, oy = (256 - w) // 2, 250 - h
    page.paste(part, (ox, oy))
    page.save(f'{PUB}figurines/{name}.webp', quality=90)
    figs[name] = {
        'contentH': h,
        'footX': round(ox + (GX - x0) * f, 1),
        'footY': round(oy + (GY - y0) * f, 1),
        'height': round((y1 - y0) / K, 1),
    }
json.dump(figs, open(SRC + 'figurines.json', 'w'), indent=2, ensure_ascii=False)

decor = json.load(open(SRC + 'decor.json'))
for name in ('baliste', 'echelle', 'chaudron', 'herse'):
    im, (x0, y0, x1, y1) = out[name]
    f = 2.6 / K
    part = im.crop((x0, y0, x1, y1)).resize((round((x1 - x0) * f), round((y1 - y0) * f)), Image.LANCZOS)
    part.save(f'{PUB}decor/{name}.webp', quality=90)
    decor[name] = {
        'originX': round((GX - x0) / (x1 - x0), 4),
        'originY': round((GY - y0) / (y1 - y0), 4),
        'scale': round(1 / 2.6, 4),
        'top': round((GY - y0) / K, 1),
    }
json.dump(decor, open(SRC + 'decor.json', 'w'), indent=2, ensure_ascii=False)
