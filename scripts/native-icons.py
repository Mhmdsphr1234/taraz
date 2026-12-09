#!/usr/bin/env python3
"""Generate Android launcher icons/splash and the Windows .ico from the PWA icons in public/.
Run from the repo root: python3 scripts/native-icons.py  (needs Pillow). Outputs are committed."""
import os
from PIL import Image, ImageDraw

MASK = Image.open('public/pwa-maskable-512.png').convert('RGBA')
ROUNDED = Image.open('public/pwa-512.png').convert('RGBA')
RES = 'android/app/src/main/res'
BG = (10, 16, 32, 255)  # #0a1020

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in dens.items():
    out = f'{RES}/mipmap-{d}'
    os.makedirs(out, exist_ok=True)
    fg = round(108 * k)
    MASK.resize((fg, fg), Image.LANCZOS).save(f'{out}/ic_launcher_foreground.png')
    s = round(48 * k)
    ROUNDED.resize((s, s), Image.LANCZOS).save(f'{out}/ic_launcher.png')
    circ = MASK.resize((s, s), Image.LANCZOS)
    m = Image.new('L', (s * 4, s * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    circ.putalpha(m.resize((s, s), Image.LANCZOS))
    circ.save(f'{out}/ic_launcher_round.png')

# splash (pre-Android-12 fallback): dark background with the icon centered
sizes = {'mdpi': (320, 480), 'hdpi': (480, 800), 'xhdpi': (720, 1280), 'xxhdpi': (960, 1600), 'xxxhdpi': (1280, 1920)}
def splash(w, h, path):
    im = Image.new('RGBA', (w, h), BG)
    s = min(w, h) // 3
    ic = ROUNDED.resize((s, s), Image.LANCZOS)
    im.alpha_composite(ic, ((w - s) // 2, (h - s) // 2))
    im.convert('RGB').save(path)
for d, (w, h) in sizes.items():
    splash(w, h, f'{RES}/drawable-port-{d}/splash.png')
    splash(h, w, f'{RES}/drawable-land-{d}/splash.png')
splash(480, 320, f'{RES}/drawable/splash.png')

# Windows icon
os.makedirs('electron/build', exist_ok=True)
ROUNDED.save('electron/build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
ROUNDED.resize((256, 256), Image.LANCZOS).save('electron/build/icon.png')
print('icons written')
