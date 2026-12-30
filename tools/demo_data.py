"""Writes a realistic demo backup (8 months of push/pull/legs) for screenshots and for trying the app."""
import json, random, datetime as dt, sys
random.seed(7)
out, end = sys.argv[1], dt.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else dt.date.today()
start = end - dt.timedelta(days=240); start -= dt.timedelta(days=start.weekday())
PLAN = {  # id: (start kg, kg gained over the period, reps, sets)
 0: {'barbell-bench-press-medium-grip': (45, 35, 8, 4), 'incline-dumbbell-press': (14, 12, 10, 3), 'side-lateral-raise': (6, 6, 14, 4), 'triceps-pushdown-rope-attachment': (15, 15, 12, 3), 'cable-crossover': (10, 10, 12, 3)},
 1: {'wide-grip-lat-pulldown': (40, 25, 10, 4), 'bent-over-barbell-row': (40, 30, 8, 4), 'seated-cable-rows': (35, 25, 10, 3), 'barbell-curl': (20, 12.5, 10, 3), 'hammer-curls': (10, 6, 12, 3), 'barbell-shrug': (50, 40, 12, 3)},
 2: {'barbell-squat': (50, 50, 8, 4), 'romanian-deadlift': (50, 45, 8, 3), 'leg-press': (90, 90, 12, 3), 'lying-leg-curls': (25, 20, 12, 3), 'standing-calf-raises': (40, 40, 15, 4)},
}
days, weights, n = {}, {}, (end - start).days
for i in range(n + 1):
    d = start + dt.timedelta(days=i); wd = d.weekday()
    if i % 7 == 0 or i == n: weights[d.isoformat()] = round(66 + 7.5 * i / n + random.uniform(-.5, .5), 1)
    if wd == 6 or 118 < i < 131: continue
    if i != n and random.random() < .13: continue
    p = i / n; ex = []
    for k, (a, g, r, s) in PLAN[wd % 3].items():
        kg = round((a + g * p ** .8) / 2.5) * 2.5 if a > 14 else round(a + g * p ** .8)
        ex.append({'id': k, 'sets': [[kg, max(5, r + random.choice([0, 0, 0, -1, 1]) - (j > 2))] for j in range(s)]})
    if i == n: ex = ex[:3]; ex[2]['sets'] = ex[2]['sets'][:1] # today is still going on
    t = int(dt.datetime(d.year, d.month, d.day, 12, 45).timestamp() * 1000)
    days[d.isoformat()] = {'gym': True, 'ex': ex, 'start': t, 'end': t + random.randint(52, 84) * 60000}
ppl = [('push', ['chest', 'shoulders', 'triceps']), ('pull', ['back', 'traps', 'biceps', 'forearms']), ('legs', ['quads', 'hamstrings', 'glutes', 'calves'])]
week = [{'label': l, 'parts': q, 'ex': [{'id': k, 'sets': v[3], 'reps': v[2]} for k, v in PLAN[i % 3].items()]} for i, (l, q) in enumerate(ppl + ppl)] + [{'label': 'rest', 'parts': []}]
mine = {'preset': 'custom', 'id': 'demo', 'name': 'Iron week', 'days': week}
json.dump({'v': 1, 'lang': 'en', 'unit': 'kg', 'rest': 90, 'figureName': 'Arjun', 'custom': [], 'days': days, 'weights': weights,
  'look': {'skin': '#935f42', 'hair': 'fade', 'hairColor': '#0d0b0b', 'outfit': 'shorts', 'beard': 'stubble'},
  'profile': {'name': 'Arjun', 'sex': 'male', 'born': end.year - 21, 'height': 175, 'level': 0, 'started': start.isoformat()},
  'split': mine, 'mine': [mine], 'old': []}, open(out, 'w'))
