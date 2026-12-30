"""
Renders the split cards and scenes from the app's own 3D figures. Icons come from tools/render_icons.py.
Needs `npm run dev` on :5173 and Python Playwright.  Usage: python3 tools/render_art.py
"""
import base64, io, json, os, sys
from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import sync_playwright
WHAT = set(sys.argv[1:]) or {'app'}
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
        # welcome page: the mannequin, plain grey
        pic(900, 1000, move='lateral', eq='dumbbell', t=.02, yaw=0, tilt=0, dist=3.3, at=[0, 1.26, 0], glow=None, props=[]).save('src/assets/hero.webp', quality=88, method=6)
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
    b.close()
