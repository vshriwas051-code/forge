"""
Builds public/data/body.bin + body.json from the MakeHuman base mesh.

Source (CC0): https://github.com/makehumancommunity/makehuman  (makehuman/data)
Usage:  python3 tools/build_body.py <path-to>/makehuman/data public/data

The app subdivides the mesh once at start-up (13k -> 53k points), so the binary holds
  * coarse positions and quads for the body and a cloth layer
  * 36 whole-body shapes = {male,female} x {young,old} x {min,avg,max muscle} x {min,avg,max weight}, plus local ones
  * per-point influence of 13 muscle groups, so training one muscle only grows that muscle
and, for the subdivided mesh,
  * sculpted muscle relief (tools/sculpt.py), scaled at runtime by how trained and lean the figure is
  * baked ambient occlusion and skin weights
"""
import json, sys, numpy as np
from scipy.spatial import cKDTree
from sculpt import sculpt

SRC, OUT = sys.argv[1], sys.argv[2]
GROUPS = ['chest','back','shoulders','traps','biceps','triceps','forearms','abs','lowerback','glutes','quads','hamstrings','calves']
sm = lambda a, b, t: (lambda s: s * s * (3 - 2 * s))(np.clip((t - a) / (b - a), 0, 1))

# ---------- mesh and shapes ----------
V, VT, faces, uvs, g = [], [], {}, {}, None
for l in open(f'{SRC}/3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f':
        q = [t.split('/') for t in p[1:]]
        faces.setdefault(g, []).append([int(t[0]) - 1 for t in q]); uvs.setdefault(g, []).append([int(t[1]) - 1 if len(t) > 1 and t[1] else 0 for t in q])
V = np.array(V); VT = np.array(VT); NV = len(V); NB = 13380

def target(path):
    d = np.zeros((NV, 3))
    for l in open(f'{SRC}/targets/{path}.target'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split(); d[int(i)] = [float(x), float(y), float(z)]
    return d
both = lambda folder, n: target(f'{folder}/l-{n}') + target(f'{folder}/r-{n}')

FACE = {  # subtle, so the figure looks like a person and not like the average of everyone
    'male': [(both('cheek', 'cheek-bones-incr'), .4), (target('chin/chin-prominent-incr'), .3), (target('chin/chin-bones-incr'), .32), (target('chin/chin-width-incr'), .1), (target('eyebrows/eyebrows-trans-down'), .3),
             (target('eyebrows/eyebrows-trans-forward'), .25), (both('eyes', 'eye-height2-decr'), .25), (both('eyes', 'eye-scale-incr'), .12), (both('eyes', 'eye-corner2-up'), .2), (target('nose/nose-width2-decr'), .35), (target('nose/nose-width3-decr'), .3),
             (target('nose/nose-point-width-decr'), .3), (target('nose/nose-hump-incr'), .12), (target('head/head-fat-decr'), .3), (target('head/head-square'), .12), (both('cheek', 'cheek-volume-decr'), .25), (target('mouth/mouth-scale-horiz-incr'), .12), (target('neck/neck-scale-horiz-incr'), .3)],
    'female': [(both('cheek', 'cheek-bones-incr'), .35), (target('chin/chin-triangle'), .3), (both('eyes', 'eye-scale-incr'), .28), (both('eyes', 'eye-corner2-up'), .35), (target('nose/nose-width2-decr'), .35), (target('nose/nose-width3-decr'), .35), (target('nose/nose-point-width-decr'), .3),
               (target('mouth/mouth-lowerlip-volume-incr'), .3), (target('mouth/mouth-upperlip-volume-incr'), .3), (target('eyebrows/eyebrows-trans-up'), .15), (target('eyebrows/eyebrows-angle-up'), .2), (target('head/head-oval'), .3), (target('head/head-fat-decr'), .2)],
}
RACE = {'caucasian': .48, 'asian': .22, 'african': .30}
shapes, names = [], []
for sex in ('male', 'female'):
    face = sum(w * t for t, w in FACE[sex])
    ideal = {'min': 0, 'average': .35 * target(f'macrodetails/proportions/{sex}-young-averagemuscle-averageweight-idealproportions'), 'max': .6 * target(f'macrodetails/proportions/{sex}-young-maxmuscle-averageweight-idealproportions')}
    for age in ('young', 'old'):
        base = sum(w * target(f'macrodetails/{r}-{sex}-{age}') for r, w in RACE.items()) + face
        for m in ('min', 'average', 'max'):
            for w in ('min', 'average', 'max'):
                shapes.append(base + ideal[m] + target(f'macrodetails/universal-{sex}-{age}-{m}muscle-{w}weight')); names.append(f'{sex}-{age}-{m}-{w}')
detail = {
    'chest': target('torso/torso-muscle-pectoral-incr'), 'back': target('torso/torso-muscle-dorsi-incr'), 'shoulders': both('armslegs', 'upperarm-shoulder-muscle-incr'), 'arms': both('armslegs', 'upperarm-muscle-incr'),
    'forearms': both('armslegs', 'lowerarm-muscle-incr'), 'thighs': both('armslegs', 'upperleg-muscle-incr'), 'calves': both('armslegs', 'lowerleg-muscle-incr'), 'glutes': target('buttocks/buttocks-volume-incr'),
    'abs': target('stomach/stomach-tone-incr'), 'vshape': target('torso/torso-vshape-incr'),
}
for k, d in detail.items(): shapes.append(d); names.append('d-' + k)
# the reference pose in which shaders draw clothes, brows, lips ...
ref = V + sum(target(f'macrodetails/{r}-male-young') for r in RACE) / 3 + target('macrodetails/universal-male-young-averagemuscle-averageweight')

# ---------- skeleton (fold helper bones into a compact rig) ----------
sk = json.load(open(f'{SRC}/rigs/default.mhskel')); bones = sk['bones']
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck03', 'head']
for s in 'LR':
    KEEP += [f'{b}.{s}' for b in ('orbicularis03', 'orbicularis04', 'clavicle', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist',
             'finger1-1', 'finger1-2', 'finger1-3', 'finger2-1', 'finger2-2', 'finger2-3', 'finger3-1', 'finger3-2', 'finger3-3', 'finger4-1', 'finger4-2', 'finger4-3',
             'finger5-1', 'finger5-2', 'finger5-3', 'upperleg01', 'lowerleg01', 'foot', 'toe1-1')]
def up(b):
    while b not in KEEP: b = bones[b]['parent'] or 'root'
    return b
FOLD = {}
for b in bones:
    t = b
    for s in 'LR':
        if b.startswith('toe') and b.endswith(s): t = f'toe1-1.{s}'
        if b == f'shoulder01.{s}': t = f'clavicle.{s}'
        if b == f'breast.{s}': t = 'spine02'
    FOLD[b] = up(t)
W = np.zeros((NV, len(KEEP)))
for b, lst in json.load(open(f'{SRC}/rigs/default_weights.mhw'))['weights'].items():
    for i, w in lst: W[i, KEEP.index(FOLD[b])] += w
rig = []
for b in KEEP:
    par = 'head' if b.startswith('orbic') else bones[b]['parent']
    while par and par not in KEEP: par = bones[par]['parent']
    rig.append({'name': b, 'parent': KEEP.index(par) if par else -1, 'head': sk['joints'][bones[b]['head']], 'tail': sk['joints'][bones[b]['tail']]})

# ---------- subdivision ----------
class CC:
    """One step of Catmull-Clark on an all-quad mesh. src/three/subdivide.ts does the same, in the same order."""
    def __init__(s, Q, n):
        s.Q = Q = np.asarray(Q); s.n = n; ed, ef, fe = {}, [], np.zeros_like(Q)
        for f, q in enumerate(Q):
            for k in range(4):
                a, b = q[k], q[(k + 1) % 4]; key = (min(a, b), max(a, b))
                if key not in ed: ed[key] = len(ef); ef.append([f, f])
                else: ef[ed[key]][1] = f
                fe[f, k] = ed[key]
        s.E = np.array(list(ed)); s.EF = np.array(ef); s.border = s.EF[:, 0] == s.EF[:, 1]; s.N = n + len(s.E) + len(Q)
        s.val = np.zeros(n); np.add.at(s.val, Q.ravel(), 1); ei, fi = n + fe, n + len(s.E) + np.arange(len(Q))
        s.quads = np.stack([np.stack([Q[:, k], ei[:, k], fi, ei[:, (k + 3) % 4]], 1) for k in range(4)], 1).reshape(-1, 4)
        s.bv = np.zeros(n, bool); s.bv[s.E[s.border].ravel()] = True
    def __call__(s, A):
        A = np.asarray(A, float); one = A.ndim == 1; A = A[:, None] if one else A
        F, mid = A[s.Q].mean(1), A[s.E].mean(1); E = .5 * mid + .25 * (F[s.EF[:, 0]] + F[s.EF[:, 1]]); E[s.border] = mid[s.border]
        n = np.maximum(s.val, 1)[:, None]; Fs, Ms, B = np.zeros_like(A), np.zeros_like(A), np.zeros_like(A)
        np.add.at(Fs, s.Q.ravel(), np.repeat(F, 4, 0))
        for k in (0, 1): np.add.at(Ms, s.E[:, k], mid); np.add.at(B, s.E[s.border][:, k], A[s.E[s.border][:, 1 - k]])
        O = (Fs / n + 2 * Ms / n + (n - 3) * A) / n; O[s.bv] = .75 * A[s.bv] + .125 * B[s.bv]; O[s.val == 0] = A[s.val == 0]
        O = np.concatenate([O, E, F]); return O[:, 0] if one else O
def normals(P, Q):
    n = np.cross(P[Q[:, 2]] - P[Q[:, 0]], P[Q[:, 3]] - P[Q[:, 1]]); N = np.zeros_like(P)
    for k in range(4): np.add.at(N, Q[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
def smoother(Q, n):
    E = np.concatenate([Q[:, [k, (k + 1) % 4]] for k in range(4)]); deg = np.zeros(n); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1)
    def f(a, it, keep=.4):
        for _ in range(it):
            s = np.zeros_like(a); np.add.at(s, E[:, 0], a[E[:, 1]]); np.add.at(s, E[:, 1], a[E[:, 0]]); a = keep * a + (1 - keep) * s / np.maximum(deg, 1).reshape((-1,) + (1,) * (a.ndim - 1))
        return a
    return f

Qb = np.array(faces['body']); cloth_ids = sorted({i for f in faces['helper-tights'] for i in f}); cmap = {o: n for n, o in enumerate(cloth_ids)}
Qc = np.array([[cmap[i] for i in f] for f in faces['helper-tights']]); fineB, fineC = CC(Qb, NB), CC(Qc, len(cloth_ids))
print('body', fineB.N, 'cloth', fineC.N)

# ---------- muscle group influence ----------
P = ref; N = normals(P[:NB], Qb); smooth = smoother(Qb, NB)
J = {b: P[r['head']].mean(0) for b, r in zip(KEEP, rig)}
bw = lambda *ns: sum(W[:NB, KEEP.index(n)] for n in ns)
arm_u = bw('upperarm01.L', 'upperarm02.L', 'upperarm01.R', 'upperarm02.R'); arm_l = bw('lowerarm01.L', 'lowerarm02.L', 'lowerarm01.R', 'lowerarm02.R')
leg_u = bw('upperleg01.L', 'upperleg01.R'); leg_l = bw('lowerleg01.L', 'lowerleg01.R')
hand = bw(*[b for b in KEEP if 'finger' in b or 'wrist' in b]); foot = bw('foot.L', 'foot.R', 'toe1-1.L', 'toe1-1.R'); headw = bw('head', 'neck03', *[b for b in KEEP if 'orbic' in b])
trunk = np.clip(1 - arm_u - arm_l - leg_u - leg_l, 0, 1)
x, y, z = P[:NB].T; nz, ny = N[:, 2], N[:, 1]
mag = lambda k: (lambda m: m / m.max())(np.linalg.norm(detail[k][:NB], axis=1))
hipy, neck, shoulder, ribs = J['upperleg01.L'][1], J['neck01'][1], J['upperarm01.L'][1], J['spine03'][1]
front, backf = sm(-.15, .35, nz), sm(-.15, .35, -nz)
M = np.zeros((NB, 13))
M[:, 0] = sm(.08, .4, mag('chest')) * front * (y < shoulder + .4)
M[:, 1] = trunk * backf * sm(ribs - .3, ribs + .6, y) * (1 - sm(shoulder - .3, shoulder + .5, y)) + .8 * sm(.15, .5, mag('back')) * (1 - front * (np.abs(x) < 1.1)) * (1 - arm_u)
M[:, 2] = sm(.12, .5, mag('shoulders')) * (1 - .7 * sm(.3, .5, mag('chest')) * front)
M[:, 3] = trunk * sm(shoulder - .5, shoulder + .5, y) * (1 - sm(neck + .6, neck + 1.3, y)) * (np.abs(x) < 1.6) * sm(-.1, .5, -nz + .7 * ny) * (1 - front)
notsh = 1 - .85 * M[:, 2]
M[:, 4] = arm_u * front * notsh; M[:, 5] = arm_u * (1 - front) * notsh; M[:, 6] = arm_l
M[:, 7] = trunk * sm(-.1, .3, nz + .35 * (np.abs(x) > .7)) * sm(hipy - .5, hipy + .6, y) * (1 - sm(ribs + .3, ribs + 1.3, y)) * (1 - M[:, 0])
M[:, 8] = trunk * backf * sm(hipy + .5, hipy + 1.2, y) * (1 - sm(ribs + .1, ribs + .9, y)) * 1.2
M[:, 9] = sm(.12, .45, mag('glutes')) * sm(-.3, .2, -nz)
M[:, 10] = leg_u * front; M[:, 11] = leg_u * (1 - front) * (1 - .8 * M[:, 9]); M[:, 12] = leg_l * sm(-.6, .3, -nz + .3) * sm(J['foot.L'][1] + .5, J['foot.L'][1] + 1.6, y)
M = np.clip(M, 0, None) * (1 - np.clip(hand + foot + headw, 0, 1))[:, None]
glow = smooth(np.clip(M, 0, 1), 6, .5); infl = smooth(M + 1e-4, 14, .5); infl /= infl.sum(1, keepdims=True)
flat = np.ones(13) / 13; h = smooth(np.clip(headw + hand + foot, 0, 1)[:, None], 6, .5); infl = infl * (1 - h) + flat * h

# ---------- order of coarse points: body, cloth, then helpers (joints, eyes, lashes) ----------
eye = {s: sorted({i for f in faces[f'helper-{s}-eye'] for i in f}) for s in 'lr'}
lash = [(f, u) for s in 'lr' for k in (1, 2) for f, u in zip(faces[f'helper-{s}-eyelashes-{k}'], uvs[f'helper-{s}-eyelashes-{k}'])]
used = {i for b in rig for i in b['head'] + b['tail']} | set(eye['l']) | set(eye['r']) | {i for f, _ in lash for i in f}
order = np.array(list(range(NB)) + cloth_ids + sorted(used - set(range(NB)) - set(cloth_ids))); remap = {o: n for n, o in enumerate(order)}
near = cKDTree(P[:NB]).query(P[order])[1]; inflAll = infl[near]; inflAll[NB + len(cloth_ids):] = flat

# ---------- muscle relief, sculpted on the trained shape ----------
S = V + shapes[names.index('male-young-max-average')] - sum(w * t for t, w in FACE['male']); SF = fineB(S[:NB]); SN = normals(SF, fineB.quads); fs = smoother(fineB.quads, fineB.N)
JS = {b: S[r['head']].mean(0) for b, r in zip(KEEP, rig)}
R = {k: fineB(v) for k, v in dict(uarm=arm_u, farm=arm_l, thigh=leg_u, shin=leg_l).items()}; R['arm'] = R['uarm'] + R['farm'] + fineB(hand); R['leg'] = R['thigh'] + R['shin'] + fineB(foot); R['trunk'] = np.clip(1 - R['arm'] - R['leg'], 0, 1)
relief = sculpt(SF, SN, R, dict(shoulder=JS['upperarm01.L'], elbow=JS['lowerarm01.L'], wrist=JS['wrist.L'], hip=JS['upperleg01.L'] * [1, 1, 0] + [0, -.3, .1], knee=JS['lowerleg01.L'], ankle=JS['foot.L']), fineB.quads, fs)
crease = relief - fs(relief, 40, .3)   # valleys < 0 < ridges, for shading

# ---------- ambient occlusion ----------
def occlusion(P, N, quads, dirs=260, res=.07, bias=.08):
    """Sky visibility per point: splat the surface into depth grids from many directions and see who is hidden."""
    rng = np.random.default_rng(3); i = np.arange(dirs) + .5; phi = np.arccos(1 - 2 * i / dirs); th = np.pi * (1 + 5 ** .5) * i
    D = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1); q = P[quads]
    pts = np.concatenate([P, q.mean(1), (q[:, 0] + q[:, 1]) / 2, (q[:, 1] + q[:, 2]) / 2]); acc, tot = np.zeros(len(P)), np.zeros(len(P))
    for d in D:
        a = np.cross(d, [0, 1, .013]); a /= np.linalg.norm(a); b = np.cross(d, a)
        uv = np.floor(np.stack([pts @ a, pts @ b], 1) / res + rng.random(2)).astype(int); uv -= uv.min(0); w = uv[:, 0].max() + 1; k = uv[:, 1] * w + uv[:, 0]
        Z = np.full(w * (uv[:, 1].max() + 1), -99.); np.maximum.at(Z, k, pts @ d); c = np.clip(N @ d, 0, 1)
        acc += c * ((P @ d + bias + .12 * (1 - c)) >= Z[k[:len(P)]]); tot += c
    return acc / np.maximum(tot, 1e-6)
AP = SF + SN * relief[:, None]; ao = fs(occlusion(AP, normals(AP, fineB.quads), fineB.quads), 3)

# ---------- cloth: relief shows through shirts, softened ----------
CF = fineC(S[cloth_ids]); clothRelief = smoother(fineC.quads, fineC.N)(relief[cKDTree(SF).query(CF)[1]], 6)

def top4(w):
    miss = w.sum(1) < 1e-6; idx = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, idx, 1); assert not miss.any(); ww /= ww.sum(1, keepdims=True); q = np.round(ww * 255); q[:, 0] += 255 - q.sum(1); return idx.astype(np.uint8), q.astype(np.uint8)
Wa = W.copy(); miss = Wa.sum(1) < 1e-6; Wa[order[miss[order]]] = W[:NB][near[miss[order]]]
bi, bw4 = top4(fineB(Wa[:NB])); ci, cw4 = top4(fineC(Wa[cloth_ids]))
lk, lv, luv, lq = {}, [], [], []
for f, u in lash:
    r = []
    for v, t in zip(f, u):
        if (v, t) not in lk: lk[(v, t)] = len(lv); lv.append(remap[v]); luv.append(VT[t])
        r.append(lk[(v, t)])
    lq.append(r)
li, lw4 = top4(Wa[order[np.array(lv)]])

# ---------- scalp: how far inside the hairline a point is ----------
eyeRef = ref[eye['l']].mean(0); zz = z - (eyeRef[2] - 1.0); t1, t2 = sm(.24, .56, zz), sm(-.75, -.2, zz)
line = (eyeRef[1] - .62) * (1 - t2) + (eyeRef[1] - .02) * t2 * (1 - t1) + (eyeRef[1] + .55 - .05 * np.clip(np.abs(x) - .3, 0, 1)) * t1 - .24 * np.exp(-((zz - .18) / .13) ** 2)
scalp = (y - line) / .16; scalp[W[:NB, KEEP.index('head')] < .5] = -2
nip = np.argmin(np.hypot(S[:NB, 0] - .93, S[:NB, 1] - 4.36) + 9 * (N[:, 2] < .2))

# ---------- pack ----------
Q = 3000.0   # int16 per decimetre
blob, meta = b'', {'groups': GROUPS, 'bones': [{**r, 'head': [remap[i] for i in r['head']], 'tail': [remap[i] for i in r['tail']]} for r in rig], 'counts': {'verts': len(order), 'body': NB, 'cloth': len(cloth_ids)}, 'q': Q, 'shapes': names, 'arrays': {},
    'eyes': [[remap[i] for i in eye['l']], [remap[i] for i in eye['r']]], 'eyeRef': eyeRef.tolist(), 'nipple': ref[nip].tolist()}
def add(name, a):
    global blob
    blob += b'\0' * (-len(blob) % 4); meta['arrays'][name] = [len(blob), int(a.size), a.dtype.name]; blob += a.tobytes()
q16 = lambda a: np.clip(np.round(a * Q), -32767, 32767).astype(np.int16); u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
add('base', V[order].astype(np.float32)); add('ref', ref[order].astype(np.float32)); add('shapes', np.stack([q16(s[order]) for s in shapes]))
add('infl', u8(inflAll)); add('glow', u8(glow)); add('scalp', np.clip(scalp, -2, 6).astype(np.float32)); add('bodyQuads', Qb.astype(np.uint16)); add('clothQuads', Qc.astype(np.uint16))
add('relief', q16(relief)); add('crease', u8(crease / .16 * .5 + .5)); add('ao', u8(ao)); add('clothRelief', q16(clothRelief))
add('bodySkinIndex', bi); add('bodySkinWeight', bw4); add('clothSkinIndex', ci); add('clothSkinWeight', cw4)
add('lashVert', np.array(lv, np.uint16)); add('lashUv', np.array(luv, np.float32)); add('lashQuads', np.array(lq, np.uint16)); add('lashSkinIndex', li); add('lashSkinWeight', lw4)
open(f'{OUT}/body.bin', 'wb').write(blob); json.dump(meta, open(f'{OUT}/body.json', 'w'), separators=(',', ':'))
print(f'{len(blob) / 1e6:.1f} MB', 'ao', ao.min().round(2), np.median(ao).round(2), 'crease', crease.min().round(3), crease.max().round(3), 'nipple', meta['nipple'], 'lash uv', np.array(luv).min(0), np.array(luv).max(0))
