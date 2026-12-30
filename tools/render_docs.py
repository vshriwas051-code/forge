"""
Takes the README pictures from the running app (npm run dev) with demo data.
Usage: python3 tools/demo_data.py demo.json && python3 tools/render_docs.py demo.json [screens]
"""
import base64, io, json, os, sys
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
demo = json.load(open(sys.argv[1]))
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
def phone(ims, out, w=390):
    h = round(ims[0].height * w / ims[0].width); gap = 22; o = Image.new('RGBA', (len(ims) * (w + gap) - gap, h))
    m = Image.new('L', (w * 2, h * 2)); ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), 72, fill=255); m = m.resize((w, h), Image.LANCZOS)
    for i, im in enumerate(ims): o.paste(im.convert('RGB').resize((w, h), Image.LANCZOS), (i * (w + gap), 0), m)
    o.save(out, quality=86, method=6)
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    ctx = []
    def page(lang='en', data=True):
        while ctx: ctx.pop().close()
        c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='en-IN', timezone_id='Asia/Kolkata')
        ctx.append(c)
        if data: c.add_init_script("localStorage.setItem('CapacitorStorage.loha.data.v1',%s)" % json.dumps(json.dumps({**demo, 'lang': lang})))
        g = c.new_page(); g.goto('http://localhost:5173/?hq'); return g
    def snap(g, wait=1200): g.wait_for_timeout(wait); return Image.open(io.BytesIO(g.screenshot()))
    g = page(data=False); g.wait_for_timeout(800); lang = snap(g); g.get_by_text('English').first.click(); g.wait_for_selector('.figure.ready', timeout=90000); g.get_by_label('Your name').fill('Arjun'); g.locator('.cta').click(); body = snap(g); g.locator('.cta').click(); g.get_by_role('tab', name='Hair').click(); look = snap(g, 2500)
    g = page(); g.wait_for_selector('.figure.ready', timeout=90000); home = snap(g, 2000); tab = lambda i: g.locator('.tabs button').nth(i).click()
    tab(1); split = snap(g); g.locator('.plan-head .link').click(); build = snap(g, 2200); g.locator('.week-list.build li > button:first-child').first.click(); g.wait_for_timeout(500); g.locator('.scroll').evaluate('e=>e.scrollTop=e.scrollHeight'); g.wait_for_timeout(200); g.locator('.scroll').evaluate('e=>e.scrollTop-=60'); dayp = snap(g, 700); g.locator('.add-row').click(); pick = snap(g, 900); g.go_back(); g.wait_for_timeout(400); g.go_back(); g.wait_for_timeout(400); g.go_back(); g.wait_for_timeout(500)
    tab(2); fig = snap(g, 2500); g.locator('.poses button').nth(1).click(); flex = snap(g, 2500)
    tab(3); g.locator('.seg button').nth(1).click(); month = snap(g); g.locator('.seg button').nth(2).click(); year = snap(g); g.locator('.scroll').evaluate('e=>e.scrollTop=1080'); strength = snap(g)
    tab(4); lib = snap(g); tab(0); g.locator('.plan .cta').first.click(); lift = snap(g, 2600); g.locator('.cta-bar .cta').first.click(); logged = snap(g, 450)
    g.go_back(); g.wait_for_timeout(500); g.locator('.menu-btn').click(); menu = snap(g, 900); g.locator('.who').click(); me = snap(g, 900); g.go_back(); g.wait_for_timeout(400)
    g.locator('.menu-btn').click(); g.wait_for_timeout(400); g.locator('.drawer li button').nth(1).click(); g.wait_for_timeout(400); g.locator('.seg button').nth(1).click(); shown = snap(g, 700); g.go_back(); dark = snap(g, 1500)
    phone([menu, me, shown, dark], 'docs/menu.webp')
    langs = []
    for l in ('hi', 'kn', 'ta', 'te'): g = page(l); g.wait_for_selector('.figure.ready', timeout=90000); langs.append(snap(g, 2000))
    phone([lang, body, look, split], 'docs/setup.webp'); phone([home, lift, logged, lib], 'docs/workout.webp'); phone([split, build, dayp, pick], 'docs/split.webp'); phone([fig, month, year, strength], 'docs/progress.webp'); phone(langs, 'docs/languages.webp'); phone([home, lift, fig], 'docs/hero.webp', 420)

    while ctx: ctx.pop().close()
    # store pictures, 1080 x 1920: one line and one screen each
    os.makedirs('store', exist_ok=True)
    def data(im): f = io.BytesIO(); im.convert('RGB').save(f, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(f.getvalue()).decode()
    FONT = '@font-face{font-family:A;src:url(http://localhost:5173/node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2);font-weight:100 900;font-stretch:62% 125%}'
    for i, (line, im) in enumerate([('Lift, and watch<br>yourself grow', flex), ('Build a split<br>that is yours', build), ('Log a set<br>in one tap', lift), ('See every<br>week add up', month), ('940 exercises,<br>all in motion', lib)]):
        q = b.new_page(viewport={'width': 1080, 'height': 1920})
        html = f"<style>{FONT}body{{margin:0;font-family:A;height:1920px;overflow:hidden;color:#fff;background:{'#c8101c' if i == 0 else 'radial-gradient(90% 60% at 50% 60%,#5a5d64,#1b1c1f)'}}}h1{{margin:92px 80px 0;font-size:112px;line-height:.98;font-weight:850;font-stretch:112%;letter-spacing:-.035em}}img{{position:absolute;left:140px;top:424px;width:800px;border-radius:72px;box-shadow:0 0 0 14px #08080a,0 60px 120px rgb(0 0 0/.5)}}</style><h1>{line}</h1><img src='{data(im)}'>"
        q.route('**/compose', lambda r: r.fulfill(content_type='text/html', body=html)); q.goto('http://localhost:5173/compose'); q.evaluate('document.fonts.ready'); q.wait_for_timeout(400); Image.open(io.BytesIO(q.screenshot())).convert('RGB').save(f'store/screen-{i + 1}.png', optimize=True); q.close()
    if 'screens' in sys.argv: b.close(); sys.exit() # stop here to redo only the screenshots
    # moving pictures from the 3D bench
    pg = b.new_page(viewport={'width': 300, 'height': 300}); pg.goto('http://localhost:5173/bench.html?hq'); pg.wait_for_function("document.title==='ready'", timeout=90000)
    im = lambda u: Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
    def tile(fr): t = Image.new('RGBA', fr.size, '#35373c'); t.alpha_composite(fr); return t.convert('RGB')
    M = [('squat', 'barbell', 10), ('benchpress', 'barbell', 0), ('pullup', 'body only', 1), ('deadlift', 'barbell', 11), ('curl', 'dumbbell', 4), ('lateral', 'dumbbell', 2), ('pulldown', 'cable', 1), ('hangraise', 'body only', 7)]
    pg.evaluate("guide('male',{})"); ember = Image.radial_gradient('L').resize((640, 640)).crop((110, 230, 410, 530)); warm = Image.composite(Image.new('RGB', (300, 300), '#0b0c0d'), Image.new('RGB', (300, 300), '#44474d'), ember.point(lambda v: min(255, int(v * 1.5))))
    def lit(fr): t = warm.convert('RGBA'); t.alpha_composite(fr); return t.convert('RGB')
    dv = [.95, .9, 1, .8, .95, .95, .85, .85, .75, .75, .9, .8, .75]
    N = 30; frames = [Image.new('RGB', (1200, 600)) for _ in range(N)]; e = lambda x: x * x * (3 - 2 * x)
    for k, (mv, eq, gi) in enumerate(M):
        for f in range(N):
            frames[f].paste(lit(im(pg.evaluate("([m,e,x,n,g])=>film(m,e,x,n,g)", [mv, eq, f / N, N, {str(gi): 1}]))), ((k % 4) * 300, (k // 4) * 300))
    frames[0].save('docs/exercises.webp', save_all=True, append_images=frames[1:], duration=105, loop=0, quality=74, method=4)
    pg.set_viewport_size({'width': 420, 'height': 560}); out = []
    for f in range(26):
        k = e(min(1, f / 19)); pg.evaluate("([m,w])=>setup({skin:'#935f42',hair:'fade',hairColor:'#0d0b0b'},{muscles:m,fat:w},{})", [[.3 + (d - .3) * k for d in dv], .4 - .07 * k])
        row = Image.new('RGB', (840, 560)); row.paste(tile(im(pg.evaluate("t=>shot('idle','body only',t,null,.2)", .5))), (0, 0)); row.paste(tile(im(pg.evaluate("t=>shot('biceps','body only',t,null,Math.PI)", .5))), (420, 0)); out.append(row)
    # a few of the people the figure can become
    P = [({'skin': '#935f42', 'hair': 'fade', 'beard': 'stubble'}, {'muscles': dv, 'fat': .33}), ({'skin': '#cc9470', 'hair': 'ponytail', 'hairColor': '#2a1a12', 'outfit': 'sport'}, {'sex': 'female', 'muscles': [.62] * 13, 'fat': .36}), ({'skin': '#3b231b', 'hair': 'buzz', 'beard': 'full', 'outfit': 'tank'}, {'muscles': [1] * 13, 'fat': .25}),
         ({'skin': '#744732', 'hair': 'long', 'outfit': 'sport'}, {'sex': 'female', 'muscles': [.4] * 13, 'fat': .5}), ({'skin': '#e0ad8a', 'hair': 'curls', 'hairColor': '#3a2416', 'outfit': 'tee'}, {'muscles': [.35] * 13, 'fat': .72})]
    pg.set_viewport_size({'width': 300, 'height': 560}); crew = Image.new('RGB', (1500, 560))
    for i, (l, s) in enumerate(P): pg.evaluate("([l,s])=>setup({hairColor:'#0d0b0b',...l},s,{})", [l, s]); crew.paste(tile(im(pg.evaluate("y=>shot('idle','body only',.5,null,y)", .25 - .1 * i))), (i * 300, 0))
    crew.save('docs/people.webp', quality=88, method=6)
    out[0].save('docs/growth.webp', save_all=True, append_images=out[1:], duration=[700] + [90] * 24 + [1600], loop=0, quality=78, method=4)
    b.close()
