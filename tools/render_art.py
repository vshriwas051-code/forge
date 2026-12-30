"""
Renders the app icon, splash screen, in-app artwork and store pictures from the app's own 3D figures.
Needs `npm run dev` on :5173 and Python Playwright.  Usage: python3 tools/render_art.py [icons] [app] [store]
"""
import base64, io, json, os, sys
from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import sync_playwright
WHAT = set(sys.argv[1:]) or {'icons', 'app'}
URL = 'http://localhost:5173/'; DARK = '#17181b'
IRON = {'skin': '#b4b7bd', 'hair': 'bald', 'hairColor': '#3a3c40', 'outfit': 'shorts', 'beard': 'none'}; BIG = {'fat': .2, 'muscles': [1] * 13}
ALL = {str(i): .8 for i in range(13)}
def png(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
def over(im, bg): o = Image.new('RGBA', im.size, bg); o.alpha_composite(im); return o
def save(im, path, n, mode='RGB'): os.makedirs(os.path.dirname(path), exist_ok=True); im.convert(mode).resize((n, n) if isinstance(n, int) else n, Image.LANCZOS).save(path, optimize=True)
FONT = "<style>@font-face{font-family:A;src:url(%snode_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2);font-weight:100 900;font-stretch:62%% 125%%}*{margin:0;box-sizing:border-box}body{font-family:A;color:#fff;overflow:hidden}</style>" % URL

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1024, 'height': 1024}); pg.on('pageerror', lambda e: print('ERR', e))
    pg.goto(URL + 'bench.html?hq'); pg.wait_for_function("document.title==='ready'", timeout=90000)
    def iron(floor, key=3.2, rim=6, env=1.0): pg.evaluate('([l,s])=>setup(l,s,{})', [IRON, BIG]); pg.evaluate('f=>iron(f)', floor); pg.evaluate('a=>light(...a)', [key, rim, env])
    def pic(w, h, **o): pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(120); return png(pg.evaluate('o=>picture(o)', o))
    def page(html, w, h):
        q = b.new_page(viewport={'width': w, 'height': h}); q.route(URL + 'compose', lambda r: r.fulfill(content_type='text/html', body=FONT + html)); q.goto(URL + 'compose'); q.evaluate('document.fonts.ready'); q.wait_for_timeout(300); im = Image.open(io.BytesIO(q.screenshot())); q.close(); return im
    def data(im): f = io.BytesIO(); im.save(f, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(f.getvalue()).decode()

    if 'icons' in WHAT:
        PLATE = [{'k': 'plate', 'at': [-.012, 1.5, -.55], 'turn': [0, 1.5708, 0], 'size': 2.9}]; ICON = dict(move='biceps', yaw=0, tilt=0, at=[-.012, 1.49, 0])
        iron(False, 3.0, 6.5, 1.05)
        back = Image.new('RGBA', (1024, 1024)); d = ImageDraw.Draw(back)
        for y in range(1024): k = y / 1023; d.line((0, y, 1023, y), fill=(int(44 - 26 * k), int(46 - 27 * k), int(51 - 30 * k), 255))
        full = back.copy(); full.alpha_composite(pic(1024, 1024, dist=3.02, props=PLATE, **ICON))
        mask = back.copy(); mask.alpha_composite(pic(1024, 1024, dist=3.45, props=PLATE, **ICON))
        # Android shows the middle 72 of 108 units and moves the two layers separately
        under = back.copy(); under.alpha_composite(pic(1024, 1024, dist=4.45, body=False, props=PLATE, **ICON)); fore = pic(1024, 1024, dist=4.75, props=[], **{**ICON, 'at': [0, 1.44, 0]})
        flat = Image.new('L', (1024, 1024), 0); s = 1024 / 108; D = ImageDraw.Draw(flat) # one-colour icon for themed home screens
        for x, y, w, h in [(29, 52.5, 50, 3), (36.5, 38, 6, 32), (44.5, 43.5, 4, 21), (65.5, 38, 6, 32), (59.5, 43.5, 4, 21)]: D.rounded_rectangle((x * s, y * s, (x + w) * s, (y + h) * s), 1.3 * s, fill=255)
        mono = Image.new('RGBA', (1024, 1024), 'white'); mono.putalpha(flat)
        save(full, 'public/icon-192.png', 192); save(full, 'public/icon-512.png', 512); save(mask, 'public/icon-maskable.png', 512)
        res = 'android/app/src/main/res/mipmap-'
        for q, n in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
            r = full.copy(); m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).rounded_rectangle((0, 0, 1023, 1023), 220, fill=255); r.putalpha(m); save(r, f'{res}{q}/ic_launcher.png', n, 'RGBA')
            m = Image.new('L', (1024, 1024)); ImageDraw.Draw(m).ellipse((0, 0, 1023, 1023), fill=255); r = mask.copy(); r.putalpha(m); save(r, f'{res}{q}/ic_launcher_round.png', n, 'RGBA')
            save(fore, f'{res}{q}/ic_launcher_foreground.png', n * 108 // 48, 'RGBA'); save(under, f'{res}{q}/ic_launcher_background.png', n * 108 // 48); save(mono, f'{res}{q}/ic_launcher_monochrome.png', n * 108 // 48, 'RGBA')
        # the start screen icon sits in a circle two thirds of its size
        sp = pic(1024, 1024, dist=4.6, props=PLATE, **ICON); save(sp, 'android/app/src/main/res/drawable-nodpi/splash.png', 864, 'RGBA')
        A = 'ios/App/App/Assets.xcassets'; save(full, f'{A}/AppIcon.appiconset/AppIcon-512@2x.png', 1024)
        grey = full.convert('LA').convert('RGBA'); save(grey, f'{A}/AppIcon.appiconset/AppIcon-tinted.png', 1024)
        hero = pic(1366, 1366, dist=7.7, props=PLATE, **{**ICON, 'at': [-.012, 1.27, 0]})
        splash = page(f"<body style='background:radial-gradient(60% 46% at 50% 42%,#4a4d53,#1b1c1f 100%)'><img src='{data(hero)}' style='position:absolute;inset:0;width:1366px;-webkit-mask:linear-gradient(#000 54%,transparent 62%)'><b style='position:absolute;left:0;right:0;top:850px;text-align:center;font-size:150px;font-weight:880;font-stretch:122%;letter-spacing:-.045em'>Forge</b></body>", 1366, 1366)
        for k in ('', '-1', '-2'): save(splash, f'{A}/Splash.imageset/splash-2732x2732{k}.png', 1366)
        full.convert('RGB').save('/tmp/icon.png')

    if 'app' in WHAT:
        pg.evaluate("guide('male',{})"); W, H = 340, 420 # split cards: the exercise mannequin with that split's muscles glowing
        CARDS = [
            dict(move='ohp', eq='dumbbell', t=.55, yaw=.35, tilt=.02, dist=3.7, at=[0, 1.33, 0], glow={'0': 1, '2': 1, '5': 1}),
            dict(move='curl', eq='dumbbell', t=.92, yaw=.7, tilt=.04, dist=3.15, at=[.03, 1.22, 0], glow={'4': 1}),
            dict(move='idle', t=.5, yaw=.3, tilt=.03, dist=4.1, at=[-.02, 1.04, 0], glow={str(i): 1 for i in range(7)}),
            dict(move='squat', eq='barbell', t=.32, yaw=.62, tilt=.05, dist=4.4, at=[0, .68, 0], glow=ALL),
            dict(move='biceps', t=.5, yaw=.12, tilt=.0, dist=3.5, at=[-.01, 1.24, 0], glow={'0': 1, '1': 1}),
            dict(move='deadlift', eq='barbell', t=.42, yaw=.85, tilt=.06, dist=4.3, at=[0, .5, 0], glow=None),
        ]
        sheet = Image.new('RGBA', (W * len(CARDS), H))
        for i, c in enumerate(CARDS): sheet.paste(pic(W, H, props=[], **c), (i * W, 0))
        sheet.save('src/assets/splits.webp', quality=84, method=6)
        iron(True, 2.6, 4, .9); W, H = 760, 330; T = 1.5708
        S = [dict(yaw=.42, tilt=.15, dist=4.1, at=[0, .13, 0], props=[{'k': 'barbell', 'at': [0, .205, 0]}]),
             dict(yaw=.25, tilt=.17, dist=2.75, at=[.1, .16, .05], props=[{'k': 'kettlebell', 'at': [-.36, .245, .05], 'turn': [0, .4, 0]}, {'k': 'dumbbell', 'at': [.02, .056, .16], 'turn': [0, .35, 0]}, {'k': 'dumbbell', 'at': [.1, .056, -.12], 'turn': [0, -.2, 0]}, {'k': 'plate', 'at': [.52, .225, -.06], 'turn': [0, 1.05, .1]}, {'k': 'black', 'at': [.6, .218, -.2], 'turn': [0, 1.05, .16]}])]
        sheet = Image.new('RGBA', (W, H * len(S)))
        fade = Image.new('L', (W, H)); px = fade.load(); e = lambda v: max(0, min(1, v)) ** 2 * (3 - 2 * max(0, min(1, v)))
        for x in range(W):
            for y in range(H): px[x, y] = int(255 * e(min(x, W - 1 - x) / 110) * e((H - 1 - y) / 70))
        for i, c in enumerate(S):
            q = pic(W, H, move='idle', body=False, **c); q.putalpha(ImageChops.multiply(q.getchannel('A'), fade)); sheet.paste(q, (0, i * H))
        sheet.save('src/assets/scenes.webp', quality=84, method=6)
        iron(False, 3.0, 6.5, 1.05)
        pic(780, 780, move='biceps', yaw=0, tilt=0, dist=3.7, at=[0, 1.38, 0], props=[{'k': 'plate', 'at': [0, 1.5, -.55], 'turn': [0, T, 0], 'size': 2.9}]).save('src/assets/hero.webp', quality=86, method=6)
    if 'store' in WHAT:
        iron(False, 3.0, 6.5, 1.05); os.makedirs('store', exist_ok=True)
        man = pic(1000, 1000, move='biceps', yaw=0, tilt=0, dist=3.35, at=[-.012, 1.5, 0], props=[{'k': 'plate', 'at': [-.012, 1.5, -.55], 'turn': [0, 1.5708, 0], 'size': 2.9}])
        page(f"<body style='background:radial-gradient(70% 120% at 74% 45%,#5a5d64,#1b1c1f 80%)'><img src='{data(man)}' style='position:absolute;right:6px;top:-6px;width:512px'><div style='position:absolute;left:62px;top:128px'><b style='display:block;font-size:138px;line-height:1;font-weight:880;font-stretch:122%;letter-spacing:-.045em'>Forge</b><p style='font-size:37px;line-height:1.2;font-weight:600;margin-top:18px'>Log your lifts.<br>Watch your figure grow.</p></div></body>", 1024, 500).convert('RGB').save('store/feature.png', optimize=True)
        Image.open('public/icon-512.png').save('store/icon-512.png', optimize=True)
    b.close()
