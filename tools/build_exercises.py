"""
Builds the exercise library from the public-domain free-exercise-db.
Usage: python3 tools/build_exercises.py exercises.json src/data public/data

Every exercise is mapped to
  * a body part (what you pick in the app) plus helper muscles
  * one of the animated movement patterns in src/three/moves.ts
  * how it is logged: weight+reps, reps, hold time, or cardio time+distance
"""
import json, re, sys
from collections import Counter
src, out, pub = sys.argv[1:4]
D = json.load(open(src))
PART = {'chest':'chest','lats':'back','middle back':'back','shoulders':'shoulders','traps':'traps','neck':'traps','biceps':'biceps','triceps':'triceps','forearms':'forearms',
        'abdominals':'abs','lower back':'lowerback','glutes':'glutes','abductors':'glutes','adductors':'glutes','quadriceps':'quads','hamstrings':'hamstrings','calves':'calves'}

# first match wins; (regex on name, move) - "|" separated, tested against lower-case name
RULES = [
 # stretching & mobility
 (r'foam roll|-smr|smr\b|roller', 'roll'),
 (r'cat stretch|cat.?cow', 's_cat'), (r'child', 's_child'),
 (r'neck', 's_neck'), (r'wrist circle|kneeling forearm|wrist.*stretch', 's_wrist'),
 (r'arm circles|dynamic (chest|back)|shoulder circles|elbow circles', 's_circles'),
 (r'ankle on the knee|figure|piriformis|iliotibial|it band|ankle circles', 's_figure4'),
 (r'groiners|hip flexor|rear leg (raises|swing)|crossover reverse lunge|kneeling hip', 's_hipflexor'),
 (r'butterfly|groin|adductor.*stretch|frog hops? stretch|lying bent leg groin', 's_butterfly'),
]
STRETCH = {'chest':'s_chest','shoulders':'s_shoulder','triceps':'s_triceps','biceps':'s_chest','forearms':'s_wrist','back':'s_side','traps':'s_neck','abs':'s_cobra','lowerback':'s_knee',
           'glutes':'s_figure4','quads':'s_quad','hamstrings':'s_seatfold','calves':'s_calf'}
STR_RULES = [
 (r'straddle|side.?lying.*groin|side leg raises|split squat|splits|lateral lunge', 's_straddle'), (r'(toe touch|standing.*hamstring|standing toe|forward fold|hang)', 's_fold'), (r'side.*(reach|stretch)|overhead (lat|stretch)|lateral stretch|side to side|one arm against|latissimus', 's_side'),
 (r'child|kneeling.*(lat|back)|pelvic tilt|prayer|upward stretch', 's_child'), (r'cobra|prone|superman|stomach', 's_cobra'), (r'knee.*(chest|across)|lower back|glute stretch|hug|lying', 's_knee'), (r'overhead triceps|tricep', 's_triceps'), (r'world', 's_hipflexor'),
 (r'calf|calves|soleus|achilles|foot', 's_calf'), (r'quad', 's_quad'), (r'chair|seated.*(floor|hamstring)', 's_seatfold'), (r'chest|behind head|elbows back|pectoral|biceps', 's_chest'), (r'shoulder|round the world', 's_shoulder'), (r'inchworm', 's_fold'), (r'windmill', 'windmill'),
]
MOVE_RULES = [
 # cardio
 (r'bicycling|bike', 'bike'), (r'rowing, stationary', 'rower'), (r'stairmaster|step mill|stair', 'stairs'), (r'rope jumping|jump rope', 'ropejump'), (r'air bike', 'bicycle'),
 (r'running|jogging|treadmill|elliptical|trail|sprint|skating|recumbent|fast skipping|wind sprints|skating|bounds|high knees|butt kick', 'run'), (r'walking, treadmill', 'run'),
 # strongman
 (r"farmer|yoke|rickshaw carry|keg load|sandbag|conan", 'walk'), (r'sled.*row', 'row'), (r'sled|prowler|car (push|drivers)|drag', 'sled'), (r'tire flip|atlas|stone|rickshaw deadlift|car deadlift', 'deadlift'), (r'log lift|circus bell|axle.*(jerk|press)', 'ohp'), (r'battling ropes', 'slam'), (r'sledgehammer', 'slam'),
 # olympic / power
 (r'thruster', 'thruster'), (r'snatch (pull|deadlift|shrug)|clean (pull|deadlift|shrug)|high pull', 'uprightrow'), (r'snatch balance|overhead squat', 'snatch'),
 (r'clean and (jerk|press)|clean & (jerk|press)', 'cleanjerk'), (r'snatch', 'snatch'), (r'(jerk|push press|push-press)', 'ohp'), (r'bottoms up', 'kneeraise'), (r'\bclean', 'clean'), (r'swing', 'swing'), (r'windmill|get-?up|turkish|advanced.*windmill', 'windmill'),
 # plyo & throws
 (r'slam|overhead throw|catch and overhead', 'slam'), (r'chest pass|chest push|medicine ball.*(throw|push)|supine.*throw', 'chestpass'), (r'jumping jack|star jump', 'jack'), (r'mountain climber', 'climber'),
 (r'plyo.*push.?up|push-?ups? (with|to)|depth.*push', 'pushup'), (r'jump|hop|box skip|leap|burpee|depth|rocket|scissors? (jump)|side to side box|linear|skip|double leg butt', 'jump'),
 # core
 (r'russian twist|seated.*twist|judo flip|plate twist|barbell ab.*twist', 'twist'), (r'wood.?chop|pallof|twist|torso rotation|landmine 180|cable.*rotation|rotational', 'chop'), (r'hanging.*(pike|leg)|toes.to.bar|hanging leg', 'hangraise'), (r"captain|knee.*raise|knee tuck|knee/hip|vertical knee|hip.*parallel", 'kneeraise'),
 (r'side (bridge|plank)|push up to side', 'sideplank'), (r'plank|bodysaw|dead bug|vacuum', 'plank'), (r'ab roller|rollout|roll-?out|ab wheel', 'rollout'), (r'side bend', 'sidebend'), (r'jackknife|v-?up|pike|suspended fallout', 'vup'),
 (r'(cable|rope|kneeling).*crunch', 'cablecrunch'), (r'bicycle|cross.?body crunch|elbow to knee|oblique crunch', 'bicycle'), (r'(leg raise|leg pull|leg lift(?!$)|reverse crunch|flutter|scissor kick|flat bench leg|windshield|wind sprints|decline reverse|heel touch(?!ers))', 'legraise'), (r'sit-?up|decline crunch|get up|gorilla', 'situp'), (r'crunch|toucher|tuck', 'crunch'),
 # legs
 (r'leg press|calf press on', 'legpress'), (r'donkey calf|calf.*(standing|raise|smith|dumbbell|barbell)|standing.*calf|rocking.*calf|toe raise|balance board|anterior tibialis', 'calf'), (r'seated.*calf|calf', 'seatedcalf'),
 (r'leg extension', 'legext'), (r'glute.?ham|nordic|floor glute|natural glute', 'nordic'), (r'leg curl|hamstring curl|ball leg curl', 'legcurl'),
 (r'thigh abductor|abductor machine', 'abductmachine'), (r'thigh adductor|adductor machine', 'adductmachine'), (r'adductor|abductor|hip adduction|hip abduction|monster walk|lateral band|side leg|leg-?over|fire hydrant|band hip', 'abduct'),
 (r'donkey kick|quadruped|glute kickback(?!.*cable)', 'donkey'), (r'(kickback|kick.?back).*(glute|leg)|(glute|leg|one-legged cable) kick|hip extension|leg lift|rear leg|pull through leg', 'legkick'), (r'hip thrust', 'hipthrust'), (r'bridge|hip (raise|lift|extension)|pelvic|butt lift', 'bridge'),
 (r'step-?up|step up|bench sprint|box step', 'stepup'), (r'side lunge|lateral lunge|side split|cossack|side step', 'sidelunge'), (r'(barbell|smith).*(lunge|split squat|side squat)', 'barlunge'), (r'lunge|split squat|bulgarian|one leg.*squat|single.?leg.*squat|pistol', 'lunge'),
 (r'hack squat', 'hacksquat'), (r'front squat|zercher|front box|clean grip front', 'frontsquat'), (r'goblet|kettlebell.*squat|plie|sumo squat', 'widesquat'), (r'jefferson|wide stance', 'squat'), (r'dumbbell.*squat|squat.*dumbbell', 'dbsquat'), (r'(bodyweight|air|sissy|wall|freehand|weighted|squats? - with bands|.*bands?.*squat|chair).*squat|chair squat|weighted sissy|ball squat', 'airsquat'), (r'squat', 'squat'),
 (r'good.?morning', 'goodmorning'), (r'pull.?through', 'swing'), (r'romanian|stiff|rdl', 'rdl'), (r'deadlift|rack pull|deadlift|deficit|trap bar|kettlebell dead', 'deadlift'), (r'hyperextension|back extension|reverse hyper', 'hyper'), (r'superman', 'superman'),
 # shoulders
 (r'shrug', 'shrug'), (r'upright', 'uprightrow'), (r'face pull', 'facepull'), (r'(internal|external) rotation|rotator|cuban|iron cross.*rot', 'rotator'),
 (r'(rear|reverse|bent.?over|back fly|bent over.*lateral|lying rear|prone).*(delt|lateral|fly|flye|raise|incline)|back flyes|band pull apart|reverse machine|low-pulley.*bent|seated bent|car drivers', 'reardelt'),
 (r'front.*raise|front plate|raise.*front|front two|frontal|bradford(?!)', 'front'), (r'lateral|side laterals|side raise|iron cross|lat(eral)? raise|scaption|shoulder raise|power partials|crucifix|one-arm side|to the side', 'lateral'),
 (r'landmine|one-arm.*linear|landmine', 'landmine'), (r'(seated|machine|smith|leverage|anti-gravity|arnold).*(press|shoulder)|shoulder press.*machine', 'seatedpress'), (r'(military|shoulder|overhead|standing.*press|bradford|neck press standing|palms.*press|kettlebell.*press|clean and press|one-arm.*press|press behind|dumbbell one-arm|see-saw|alternating.*press|two-arm.*press|log|handstand|sots)', 'OVERHEAD'),
 # triceps
 (r'bench dip|floor dip|dips?.*(bench|chair)|body tricep', 'benchdip'), (r'\bdips?\b', 'dip'), (r'kick-?back', 'kickback'), (r'(push.?down|pressdown|speed band pushdown|reverse grip triceps)', 'pushdown'), (r'(lying|decline|incline|floor|bench|skull|jm|ez).*(triceps|extension)|skull|nose|jm press|tate press|triceps.*(floor|lying)', 'skullcrusher'), (r'close.?(grip|hands?).*(press|bench)|bench press.*close|pin press', 'closepress'), (r'close.*push-?up', 'pushup'), (r'triceps|overhead extension|french', 'overheadext'),
 # biceps & forearms
 (r'palms-?down.*wrist|wrist.*(palms-?down|extension|reverse)|reverse.*wrist', 'wristext'), (r'wrist|finger curl|gripper|plate pinch|forearm|farmer|wrist roller|hand', 'wristcurl'), (r'preacher|spider|machine bicep', 'preacher'), (r'concentration', 'concentration'), (r'reverse.*curl|curl.*reverse', 'reversecurl'), (r'hammer(?!.*(press|row))|cross body.*curl', 'hammer'), (r'incline.*curl|lying.*curl|curl.*incline', 'inclinecurl'), (r'curl', 'curl'),
 # back
 (r'chin-?up|chins?\b|v-bar pullup|close.*pull-?up', 'chinup'), (r'pull-?up|pull-?ups|muscle up|rope climb|gironda|sternum|scapular pull|kipping|mixed grip|band assisted', 'pullup'), (r'straight-?arm|rope.*pullover|cable.*pullover|pullover.*cable', 'straightarm'), (r'pull-?down|lat pull|underhand cable|v-bar', 'pulldown'),
 (r'inverted row|body-?up|suspended row|horizontal pull', 'invertedrow'), (r'(seated|cable|sit|low pulley|leverage|machine|elevated).*row|shotgun', 'cablerow'), (r'(one|single|dumbbell|kettlebell|alternating).*row|renegade', 'dbrow'), (r'row', 'row'), (r'pullover|pull-?over', 'pullover'),
 # chest
 (r'(cable|crossover|pulley).*(cross|fly|flye)|cross-?over|standing.*(fly|cable chest)|around the world', 'crossover'), (r'butterfly|pec deck|machine fly', 'pecdeck'), (r'incline.*fly', 'inclinefly'), (r'fly|flye|flyes', 'fly'),
 (r'(incline|decline|elevated|feet).*push-?up', 'pushup1'), (r'push-?up', 'pushup'), (r'(machine|leverage|cable) (chest|iso|decline|incline|bench)|machine bench|cable chest', 'chestmachine'), (r'incline.*(press|bench)', 'inclinepress'), (r'decline.*(press|bench)', 'declinepress'), (r'svend|isometric chest|plate press', 'chestpass'), (r'(bench|floor|chest|board|chain|neck|hex|guillotine).*(press)?|press', 'benchpress'),
]
FALL = {'chest':'benchpress','back':'row','shoulders':'lateral','traps':'shrug','biceps':'curl','triceps':'pushdown','forearms':'wristcurl','abs':'crunch','lowerback':'hyper','glutes':'bridge','quads':'squat','hamstrings':'legcurl','calves':'calf'}

EXTRA = [ # staples the dataset is missing: name, part, helpers, equipment, move, level
 ('Bulgarian Split Squat','quads','glutes,hamstrings','dumbbell','lunge',2),('Cable Lateral Raise','shoulders','traps','cable','lateral',1),('Machine Lateral Raise','shoulders','','machine','lateral',1),
 ('Chest-Supported Dumbbell Row','back','biceps,traps','dumbbell','row',1),('Chest-Supported T-Bar Row','back','biceps,traps','machine','row',1),('Pendlay Row','back','biceps,lowerback','barbell','row',2),('Meadows Row','back','biceps','barbell','dbrow',2),
 ('Nordic Hamstring Curl','hamstrings','glutes','body only','nordic',3),('Seated Machine Row','back','biceps','machine','cablerow',1),('Assisted Pull-Up Machine','back','biceps','machine','pullup',1),('Assisted Dip Machine','triceps','chest','machine','dip',1),
 ('Neutral-Grip Lat Pulldown','back','biceps','cable','pulldown',1),('Machine Chest Press','chest','triceps,shoulders','machine','chestmachine',1),('Pec Deck Fly','chest','shoulders','machine','pecdeck',1),('Low-to-High Cable Fly','chest','shoulders','cable','crossover',1),
 ('Smith Machine Hip Thrust','glutes','hamstrings','barbell','hipthrust',1),('Dumbbell Hip Thrust','glutes','hamstrings','dumbbell','hipthrust',1),('Cable Pull-Through','glutes','hamstrings,lowerback','cable','swing',1),('Cable Glute Kickback','glutes','hamstrings','cable','legkick',1),
 ('Goblet Squat Heels Elevated','quads','glutes','dumbbell','goblet',1),('Belt Squat','quads','glutes','machine','airsquat',1),('Pendulum Squat','quads','glutes','machine','hacksquat',2),('Safety Bar Squat','quads','glutes,lowerback','barbell','squat',2),('Walking Dumbbell Lunge','quads','glutes,hamstrings','dumbbell','lunge',1),
 ('Seated Leg Curl Machine','hamstrings','calves','machine','legext',1),('Single-Leg Romanian Deadlift','hamstrings','glutes,lowerback','dumbbell','rdl',2),('Bayesian Cable Curl','biceps','forearms','cable','curl',2),('Machine Preacher Curl','biceps','forearms','machine','preacher',1),('Overhead Cable Triceps Extension','triceps','','cable','overheadext',1),
 ('Single-Arm Cable Pushdown','triceps','','cable','pushdown',1),('Reverse Pec Deck','shoulders','back,traps','machine','pecdeck',1),('Behind-the-Back Cable Curl','biceps','forearms','cable','curl',2),('Dead Hang','forearms','back','body only','hangraise',1),('Hollow Body Hold','abs','','body only','vup',2),
 ('Hanging Knee Raise','abs','','body only','kneeraise',1),('Ab Wheel Rollout','abs','shoulders,back','other','rollout',2),('Side-Lying Hip Abduction','glutes','','body only','abduct',1),('Kettlebell Swing','hamstrings','glutes,lowerback','kettlebells','swing',2),('Wall Sit','quads','glutes','body only','airsquat',1),('Burpee','quads','chest,abs','body only','jump',2),
 ('High Knees','quads','abs,calves','body only','run',1),('Rowing Machine Intervals','back','quads,hamstrings','machine','rower',1),('Incline Treadmill Walk','quads','calves,glutes','machine','run',1),('Assault Bike','quads','hamstrings,calves','machine','bike',2),
]
# hand-checked corrections where the name misleads the rules above
FIX = {}
for line in '''rollout: Ab Roller
wristcurl: Wrist Roller
airsquat: Sit Squats
jump: Alternate Leg Diagonal Bound|Single Leg Push-off|Lateral Bound
walk: Hiking|Rucking|Walking, Outdoor
run: Shuttle Runs|Assault Runner|Kneeling Arm Drill|Carioca Quick Step
legkick: Hip Flexion with Band|Moving Claw Series
overheadext: Cable Rope Overhead Triceps Extension|Dumbbell One-Arm Triceps Extension|Kettlebell Halo with Overhead Extension|Kettlebell Overhead Triceps Extension|Speed Band Overhead Triceps|Standing Overhead Barbell Triceps Extension|Triceps Overhead Extension with Rope|Seated Triceps Press|Sled Overhead Triceps Extension|Kettlebell Halo
curl: Overhead Cable Curl|Drag Curl|Lying Close-Grip Bar Curl On High Pulley
benchpress: Alternating Floor Press|Extended Range One-Arm Kettlebell Floor Press|One-Arm Kettlebell Floor Press|Smith Machine Bench Press
closepress: Smith Machine Close-Grip Bench Press|Reverse Triceps Bench Press
declinepress: Decline Smith Press|Smith Machine Decline Press
inclinepress: Smith Machine Incline Bench Press
chestmachine: Leverage Chest Press|Leverage Decline Chest Press|Leverage Incline Chest Press|Machine Bench Press
chestpass: Standing Cable Chest Press|Shadow Boxing|Return Push from Stance|Heavy Bag Thrust
ohp: Rack Delivery
swing: Kettlebell Pirate Ships
frontsquat: Front Squat (Clean Grip)|Front Barbell Squat|Front Barbell Squat To A Bench
stepup: Step-up with Knee Raise
chop: Standing Cable Wood Chop|Torso Rotation|Standing Cable Lift
cablecrunch: Kneeling Cable Crunch With Alternating Oblique Twists
inclinefly: Incline Dumbbell Flyes - With A Twist|Incline Cable Flye
fly: Flat Bench Cable Flyes
rotator: Cable Internal Rotation
landmine: Landmine Linear Jammer|Single-Arm Linear Jammer
rdl: Wide Stance Stiff Legs
hacksquat: Lying Machine Squat
row: Barbell Rear Delt Row|Incline Bench Pull|T-Bar Row with Handle|Smith Machine Bent Over Row
facepull: Cable Rope Rear-Delt Rows
inclinecurl: Dumbbell Prone Incline Curl
kickback: Seated Bent-Over One-Arm Dumbbell Triceps Extension|Seated Bent-Over Two-Arm Dumbbell Triceps Extension|Standing Bent-Over One-Arm Dumbbell Triceps Extension|Standing Bent-Over Two-Arm Dumbbell Triceps Extension
front: Car Drivers|Straight Raises on Incline Bench
reardelt: Sled Reverse Flye|Reverse Flyes With External Rotation
slam: Sledgehammer Swings
seatedcalf: Barbell Seated Calf Raise|Dumbbell Seated One-Leg Calf Raise|Seated Calf Raise
legpress: Calf Press
shrug: Calf-Machine Shoulder Shrug|Clean Shrug|Snatch Shrug
bridge: Platform Hamstring Slides|Pelvic Tilt Into Bridge
windmill: Leg-Over Floor Press|Bent Press
superman: Kickboard Swimming|Swimming, Breaststroke|Swimming, Backstroke|Swimming, Freestyle|Swimming, Butterfly|Lower Back Curl|Superman
crossover: Cross Over - With Bands
pushup: Drop Push|Isometric Wipers|Pushups (Close and Wide Hand Positions)|Push-Ups - Close Triceps Position
plank: Downward Facing Balance
deadlift: Barbell Hack Squat|Clean Deadlift|Snatch Deadlift|Clean Pull|Snatch Pull
pullup: Weighted Pull Ups
rower: Rowing, On Water
invertedrow: Bodyweight Mid Row
pushdown: Chain Handle Extension|Machine Triceps Extension
pulldown: Underhand Cable Pulldowns|Kneeling High Pulley Row|Kneeling Single-Arm High Pulley Row
lunge: Reverse Lunge with Torso Rotation
twist: Seated Spinal Twist
s_side: Standing Pelvic Tilt
donkey: Hip Circles (prone)
legraise: Scissor Kick
s_cat: Stomach Vacuum
pullover: Front Raise And Pullover|Straight-Arm Dumbbell Pullover
s_shoulder: Round The World Shoulder Stretch
s_quad: On Your Side Quad Stretch
hang: One Handed Hang|Dead Hang
wallsit: Wall Sit
hollow: Hollow Body Hold
legext: Seated Band Hamstring Curl|Seated Leg Curl
abduct: Standing Hip Circles'''.split('\n'):
    m, names = line.split(': ', 1)
    for n in names.split('|'): FIX[n] = m
used = set()
TIME = re.compile(r'plank|hold|bridge \(static|isometric|wall sit|hang$|side bridge|vacuum')
items, how, stat, fell = [], {}, Counter(), []
def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
seen = set()
for x in D:
    n = x['name'].strip(); l = n.lower(); part = PART[x['primaryMuscles'][0]]
    helpers = [p for p in dict.fromkeys(PART[m] for m in x['primaryMuscles'][1:] + x['secondaryMuscles']) if p != part]
    eq = x['equipment'] or 'body only'; cat = x['category']; mv = None
    if cat == 'stretching':
        for r, m in RULES + STR_RULES:
            if re.search(r, l): mv = m; break
        mv = mv or STRETCH[part]
    else:
        for r, m in RULES[:1] + ([(RULES[3][0], RULES[3][1])] if 'neck' in x['primaryMuscles'] else []) + MOVE_RULES:
            if re.search(r, l): mv = m; break
        if mv is None: mv = FALL[part]; fell.append((n, part))
    if mv == 'OVERHEAD': mv = 'seatedpress' if 'seated' in l else 'ohp'
    # sanity by body part: keep the picture consistent with the muscle being trained
    if mv in ('benchpress',) and part == 'triceps': mv = 'closepress'
    if mv in ('benchpress',) and part == 'shoulders': mv = 'ohp'
    if mv == 'squat' and eq in ('body only', 'bands', 'exercise ball', 'other'): mv = 'airsquat'
    if mv == 'squat' and eq == 'dumbbell': mv = 'dbsquat'
    if mv == 'squat' and eq == 'kettlebells': mv = 'widesquat'
    if mv == 'barlunge' and eq != 'barbell': mv = 'lunge'
    if mv == 'cablerow' and eq in ('dumbbell', 'barbell', 'kettlebells'): mv = 'row'
    if n in FIX: mv = FIX[n]; used.add(n)
    kind = 'cardio' if cat == 'cardio' else 'time' if cat == 'stretching' or TIME.search(l) or mv == 'roll' else 'reps' if eq in ('body only', 'exercise ball', 'foam roll') or cat == 'plyometrics' else 'weight'
    i = slug(n)
    if i in seen: continue
    seen.add(i)
    items.append([i, n, part, helpers, eq, mv, kind, {'beginner': 1, 'intermediate': 2, 'expert': 3}[x['level']], {'stretching': 's', 'cardio': 'c', 'plyometrics': 'p'}.get(cat, 'l')])
    how[i] = x['instructions']; stat[mv] += 1
for n, part, h, eq, mv, lv in EXTRA:
    if n in FIX: mv = FIX[n]; used.add(n)
    i = slug(n)
    if i in seen: continue
    seen.add(i); cardio = mv in ('run', 'rower', 'bike')
    items.append([i, n, part, [p for p in h.split(',') if p], eq, mv, 'cardio' if cardio else 'time' if re.search('Hold|Hang|Wall Sit', n) else 'reps' if eq == 'body only' else 'weight', lv, 'c' if cardio else 'l'])
    how[i] = []; stat[mv] += 1
items.sort(key=lambda r: r[1].lower())
json.dump(items, open(f'{out}/exercises.json', 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(how, open(f'{pub}/how.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(items), Counter(r[2] for r in items), Counter(r[6] for r in items)); print(sorted(stat.items(), key=lambda a: -a[1])); print('unused fixes', set(FIX) - used)
if '-v' in sys.argv:
    by = {}
    for r in items: by.setdefault(r[5], []).append(r[1])
    for k, v in by.items(): print(f'\n{k}:', ' | '.join(v))
