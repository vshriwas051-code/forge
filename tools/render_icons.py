"""Renders public/icon.svg to every app icon size. Needs Python Playwright.  Usage: python3 tools/render_icons.py"""
import io, os
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
svg = open('public/icon.svg').read(); mark = svg.replace('<rect width="512" height="512" fill="#1b1c1f"/>', '')
def scaled(s, k): return s.replace('viewBox="0 0 512 512"', f'viewBox="{256 - 256 / k} {256 - 256 / k} {512 / k} {512 / k}"')
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1024, 'height': 1024})
    def shot(s, bg='#1b1c1f'):
        pg.set_content(f'<body style="margin:0;background:{bg}"><div style="width:1024px;height:1024px">{s.replace("<svg ", "<svg width=1024 height=1024 ")}</div>')
        return Image.open(io.BytesIO(pg.screenshot(omit_background=bg == 'transparent')))
    full = shot(svg); mask = shot(scaled(svg, .86)); fore = shot(scaled(mark, .74), 'transparent'); splash = shot(scaled(svg, .5))
    b.close()
def save(im, path, n, mode='RGB'): im.convert(mode).resize((n, n), Image.LANCZOS).save(path, optimize=True)
save(full, 'public/icon-192.png', 192); save(full, 'public/icon-512.png', 512); save(mask, 'public/icon-maskable.png', 512)
res = 'android/app/src/main/res/mipmap-'
for d, n in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    save(full, f'{res}{d}/ic_launcher.png', n); save(fore, f'{res}{d}/ic_launcher_foreground.png', n * 108 // 48, 'RGBA')
    m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).ellipse((0, 0, 1023, 1023), fill=255); r = full.convert('RGBA'); r.putalpha(m); save(r, f'{res}{d}/ic_launcher_round.png', n, 'RGBA')
A = 'ios/App/App/Assets.xcassets'
save(full, f'{A}/AppIcon.appiconset/AppIcon-512@2x.png', 1024)
for s in ('', '-1', '-2'): save(splash, f'{A}/Splash.imageset/splash-2732x2732{s}.png', 1366)
