"""
Renders the logo (src/assets/logo.svg) to every icon, start screen and the store banner.
Needs Python Playwright.  Usage: python3 tools/render_icons.py
"""
import base64, io, os
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
logo = open('src/assets/logo.svg').read(); FLAT = 'radial-gradient(75% 75% at 50% 42%,#2b2d32,#0c0c0e)'
font = base64.b64encode(open('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', 'rb').read()).decode()
CSS = f"<style>@font-face{{font-family:A;src:url(data:font/woff2;base64,{font});font-weight:100 900;font-stretch:62% 125%}}*{{margin:0;box-sizing:border-box}}body{{font-family:A;color:#fff;overflow:hidden}}svg{{position:absolute}}b{{font-weight:880;font-stretch:122%;letter-spacing:-.045em;line-height:1}}</style>"
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(html, w, h, bg='transparent'):
        pg = b.new_page(viewport={'width': w, 'height': h}); pg.set_content(f"{CSS}<body style='background:{bg};width:{w}px;height:{h}px'>{html}</body>"); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(200)
        im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA'); pg.close(); return im
    def mark(size, x, y): return logo.replace('<svg ', f"<svg style='left:{x}px;top:{y}px' width={size} height={size} ")
    def centred(share, bg='transparent'): s = 1024 * share; return page(mark(s, 512 - s / 2, 512 - s / 2), 1024, 1024, bg)
    full, mask, fore, back = centred(.72, FLAT), centred(.56, FLAT), centred(.45), page('', 1024, 1024, FLAT) # Android shows the middle two thirds
    start = centred(.46); splash = page(mark(380, 493, 400) + "<b style='position:absolute;left:0;right:0;top:830px;text-align:center;font-size:150px'>Forge</b>", 1366, 1366, 'radial-gradient(60% 46% at 50% 42%,#34363b,#1b1c1f 100%)')
    banner = page(mark(370, 590, 65) + "<b style='position:absolute;left:62px;top:128px;font-size:138px'>Forge</b><p style='position:absolute;left:66px;top:284px;font-size:37px;line-height:1.2;font-weight:600'>Log your lifts.<br>Watch your figure grow.</p>", 1024, 500, 'radial-gradient(70% 120% at 76% 45%,#34363b,#0c0c0e 85%)')
    b.close()
def save(im, path, n=None, mode='RGB'): os.makedirs(os.path.dirname(path), exist_ok=True); im = im.convert(mode); (im.resize((n, n), Image.LANCZOS) if n else im).save(path, optimize=True)
def cut(im, round_):
    m = Image.new('L', im.size); d = ImageDraw.Draw(m); d.ellipse((0, 0, 1023, 1023), fill=255) if round_ else d.rounded_rectangle((0, 0, 1023, 1023), 220, fill=255); im = im.copy(); im.putalpha(m); return im
mono = Image.new('RGBA', (1024, 1024), 'white'); mono.putalpha(fore.getchannel('A')) # one-colour icon for themed home screens
save(full, 'public/icon-192.png', 192); save(full, 'public/icon-512.png', 512); save(mask, 'public/icon-maskable.png', 512)
R = 'android/app/src/main/res/'
for q, n in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    d, big = f'{R}mipmap-{q}/ic_launcher', n * 108 // 48
    save(cut(full, False), d + '.png', n, 'RGBA'); save(cut(mask, True), d + '_round.png', n, 'RGBA'); save(fore, d + '_foreground.png', big, 'RGBA'); save(back, d + '_background.png', big); save(mono, d + '_monochrome.png', big, 'RGBA')
save(start, R + 'drawable-nodpi/splash.png', 864, 'RGBA')
A = 'ios/App/App/Assets.xcassets'; save(full, f'{A}/AppIcon.appiconset/AppIcon-512@2x.png', 1024); save(full.convert('L'), f'{A}/AppIcon.appiconset/AppIcon-tinted.png', 1024)
for k in ('', '-1', '-2'): save(splash, f'{A}/Splash.imageset/splash-2732x2732{k}.png')
save(banner, 'store/feature.png'); save(full, 'store/icon-512.png', 512)
