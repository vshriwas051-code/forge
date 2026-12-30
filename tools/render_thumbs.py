"""
Renders the exercise and body-part pictures from the app's own 3D figure.
Needs `npm run dev` on :5173 and Python Playwright.  Usage: python3 tools/render_thumbs.py
"""
import base64, io, json
from PIL import Image
from playwright.sync_api import sync_playwright
G = ['chest','back','shoulders','traps','biceps','triceps','forearms','abs','lowerback','glutes','quads','hamstrings','calves']
ex = json.load(open('src/data/exercises.json')); combos = {}
for r in ex: combos.setdefault((r[5], r[4]), []).append(r)
CYCLE = {'run','bike','stairs','climber','bicycle','twist','walk','sled','ropejump','s_circles'}
MID = {'squat','frontsquat','goblet','airsquat','dbsquat','widesquat','lunge','barlunge','hacksquat','sidelunge','deadlift','rdl','goodmorning','pushup','pushup1','rollout','nordic','jump'}
def img(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 200, 'height': 200}, device_scale_factor=2)
    pg.on('pageerror', lambda e: print('ERR', e))
    pg.goto('http://localhost:5173/bench.html'); pg.wait_for_function("document.title==='ready'", timeout=60000)
    UP = {'chest','back','shoulders','traps','biceps','triceps','forearms','abs'}; near = lambda on: pg.evaluate("f=>guide('male',{focus:f})", 'upper' if on else 'body')
    keys = sorted(combos); S = 152; cols = 18; rows = -(-len(keys) // cols)
    sheet = Image.new('RGBA', (cols * S, rows * S)); index = {}
    for n, (mv, eq) in enumerate(keys):
        rs = combos[(mv, eq)]; glow = {}
        for r in rs:
            glow[str(G.index(r[2]))] = 1
        glow = {k: v for k, v in list(glow.items())[:2]}
        near(rs[0][2] in UP)
        t = .3 if mv in CYCLE else .12 if mv in MID else .85
        sheet.paste(img(pg.evaluate("([m,e,t,g])=>shot(m,e,t,g)", [mv, eq, t, glow])).resize((S, S), Image.LANCZOS), ((n % cols) * S, (n // cols) * S)); index[f'{mv}|{eq}'] = n
    sheet.save('src/assets/moves.webp', quality=78, method=6)
    json.dump({'cols': cols, 'rows': rows, 'at': index}, open('src/assets/moves.json', 'w'), separators=(',', ':'))
    # body parts: (pose, camera yaw in degrees, crop box as fractions of the frame: centre x, centre y, size)
    P = {'chest': ('idle', 8, .5, .27, .36), 'back': ('biceps', 180, .5, .30, .46), 'shoulders': ('idle', 38, .53, .25, .32), 'traps': ('idle', 172, .5, .22, .30), 'biceps': ('biceps', 0, .67, .20, .30), 'triceps': ('biceps', 180, .33, .22, .30),
         'forearms': ('idle', 25, .60, .45, .30), 'abs': ('idle', 4, .5, .42, .34), 'lowerback': ('idle', 178, .5, .40, .36), 'glutes': ('idle', 150, .5, .50, .34), 'quads': ('idle', 18, .5, .62, .40), 'hamstrings': ('idle', 170, .5, .64, .40), 'calves': ('idle', 158, .5, .82, .36)}
    pg.set_viewport_size({'width': 700, 'height': 700})
    out = Image.new('RGBA', (260 * 13, 260))
    for i, g in enumerate(G):
        pose, yaw, cx, cy, sz = P[g]
        near(False)
        im = img(pg.evaluate("([m,g,y])=>shot(m,'body only',.5,g,y)", [pose, {str(i): 1}, yaw * 3.14159 / 180])); w = im.width; s = sz * w
        out.paste(im.crop((int(cx * w - s / 2), int(cy * w - s / 2), int(cx * w + s / 2), int(cy * w + s / 2))).resize((260, 260), Image.LANCZOS), (i * 260, 0))
    out.save('src/assets/parts.webp', quality=82, method=6)
    b.close()
print(len(keys), 'pictures')
