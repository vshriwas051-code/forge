<p align="center"><img src="public/icon-192.png" width="112" alt="Forge logo"></p>

# Forge

**A gym log that builds a 3D version of you.** Log your sets, and the figure on your phone gains muscle exactly where you trained. Skip a muscle for weeks and it shrinks back.

The app speaks English, हिन्दी, ಕನ್ನಡ, தமிழ் and తెలుగు, works fully offline, and needs no account.

<p align="center"><img src="docs/hero.webp" width="820" alt="Three phone screens: today's plan, logging a squat, and the 3D figure"></p>

- [What it does](#what-it-does)
- [Install it on your phone](#install-it-on-your-phone)
- [How the figure grows](#how-the-figure-grows)
- [How it moves](#how-it-moves)
- [Exercise library](#exercise-library)
- [How it is built](#how-it-is-built)
- [Development](#development)
- [Limits](#limits)
- [Credits and licence](#credits-and-licence)

## What it does

### 1. Set up once

Pick a language, enter your details, then shape the figure: skin, hair, beard, outfit and its name. Choose a ready-made split or make your own. All of it can be changed later.

<img src="docs/setup.webp" alt="Setup screens: language, about you, figure editor, weekly split">

### 2. Build your own split

Start from an empty week, a repeating cycle such as 3 days on and 1 day off, or a copy of a ready-made plan.

<img src="docs/split.webp" alt="Split screens: choosing a split, the builder with trained muscles lit up, a day with its exercises, picking exercises">

- **See the gaps.** The figure lights up every muscle your split trains, and the list shows how often and with how many sets.
- **Fill a day in one tap** with Push, Pull, Legs and more, or choose the muscles one by one.
- **Plan the exercises** with sets and reps, or press Suggest. On the day they are waiting in order, and the app leads you from one to the next.
- **Drag to reorder** days and exercises, copy a day to another, keep as many splits as you like.
- **Your history stays true.** Days before a change keep the plan they had, so switching splits never turns old rest days into missed ones.

### 3. Train

Open the app and today's plan is waiting. A plain figure without a face shows each exercise. The working muscles glow, and a label with a line follows each one as it moves. Drag the figure to see the movement from any side, then log weight, reps and sets.

<img src="docs/workout.webp" alt="Workout screens: today, an exercise, a logged set with undo, exercise library">

- **Undo anything.** Every change shows an undo button, and the arrows at the top go back up to 60 steps and forward again. On a computer, Ctrl or Cmd + Z works too. Closing the app clears the steps, not your data.

- **Every number can be typed or stepped.** Press − or +, hold to go faster, or tap the number and type.
- **The bar loads itself.** Set 100 kg and it shows the 25 + 15 to put on each side.
- **Last time is always on screen,** so you know what to beat. New records are called out.
- **Rest timer** starts after each set and buzzes when it is over.
- **Forgot to log yesterday?** Open that day in Progress and add it.

<p align="center"><img src="docs/exercises.webp" width="820" alt="Animated: squat, bench press, pull-up, deadlift, curl, lateral raise, pulldown and hanging leg raise"></p>

### 4. Check the day off and see yourself change

The end of day check asks whether you went to the gym and ticks off the planned muscles. Then your figure takes on the work. Drag it to turn it, tap a muscle to find it, or press play to watch every month since you started.

<p align="center"><img src="docs/growth.webp" width="720" alt="Animated: the figure gaining muscle, front and back"></p>

<img src="docs/progress.webp" alt="Progress screens: figure, month, year, strength and body weight">

Progress has week, month and year views with weight lifted, sets, gym days, an attendance calendar, sets per muscle, strength per exercise and body weight.

### Menu and settings

The menu button at the top left opens your profile and the app settings. The five main screens stay in the bar at the bottom.

<img src="docs/menu.webp" alt="The menu, the profile page, display settings and the Today screen in dark mode">

| Page | What you can change |
| --- | --- |
| My profile | Name, body weight, gender, age, height |
| Display | Light, dark or same as the phone, text size, less motion, save battery |
| Workout | Rest time, automatic rest timer, keep the screen on, vibration |
| Language and units | Five languages, kg or lb |
| Backup and data | Export, restore or erase everything |

## Install it on your phone

### Android

Download `forge.apk` from the latest [release](../../releases/latest) on your phone and open it. Android asks once to allow installs from your browser.

The APK is built by [GitHub Actions](.github/workflows/android.yml) from this repository. To make a new one, push a tag:

```bash
git tag v1.4.1
git push origin v1.4.1
```

### iPhone, or any phone without an APK

Open the web app from this repository's GitHub Pages link in Safari or Chrome, then choose **Share, Add to Home Screen**. It runs full screen and offline after the first load.

With a Mac and Xcode you can also install it as a native app: `npm install && npm run ios`, choose your phone and your Apple ID team, and press Run.

## How the figure grows

Nothing about your body is stored except what you typed. The app replays your training log day by day and works out a score from 0 to 100 for 13 muscle groups. Edit or delete a workout and the figure follows.

<p align="center"><img src="docs/growth.svg" width="820" alt="Chart: chest score over a year. Twice a week reaches 81, once a week 64, and stopping in week 26 falls back to 45"></p>

| Step | Rule |
| --- | --- |
| Growth | `gain = 0.017 × (1 − e^(−sets / 6)) × (1 − score) × overload` |
| Hard sets | A set counts more as reps rise to 6. Helper muscles get 35% of the credit |
| Overload | Beating your recent best on a lift adds 25%, falling far below it takes 15% off |
| Decline | After 10 days without training a muscle, it drifts back towards its base level, 0.35% of the gap each day |
| Fat | Comes from your weight and height, and reads leaner when more of the weight is muscle |

The shape of the curve follows what training studies agree on: more sets help less and less, and a week or two off [costs very little muscle](https://examine.com/faq/what-happens-if-i-fall-off-the-gainz-train-how-much-exercise-is-needed-to-maintain-what-ive-built/). The exact numbers are chosen to be motivating. **It is not a measurement of your body.**

The score drives a real human mesh with 36 whole-body shapes (two sexes, young to old, three levels of muscle and of fat) and ten local ones, blended per point. That is why training only chest grows only the chest.

<img src="docs/people.webp" alt="Five figures with different skin, hair, outfit, muscle and fat">

What you see is built in layers:

| Layer | How it works |
| --- | --- |
| Smooth body | The blended mesh is subdivided once on the phone, to 53,514 points |
| Muscle shape | A sculpted relief of the muscles is pressed into the skin. It gets deeper with training and shallower with body fat |
| Skin | Pores, lips, brows, stubble and creases are computed in the shader, with light that bleeds softly into the shadows |
| Hair | Up to 3,200 thin ribbons, each cut into strands. Ponytails swing late |

## How it moves

Every repetition is computed live, so no two are the same.

- **Real tempo.** Slow to break off the floor, quick through the middle, a squeeze at the top, then a longer way down.
- **A living body.** The chest breathes, eyes blink, weight shifts, the working muscle tightens and the head steadies itself.
- **Hands that hold.** Fingers wrap the bar and the thumb locks over them, worked out from the size of each hand.
- **Contact.** Bars stop at the thighs and chest of your body shape, and dumbbells pass beside the legs.

If your phone asks for reduced motion, the resting figure stands still.

## Exercise library

940 exercises, each mapped to a body part, helper muscles, equipment and one of 128 animated movements. You can add your own.

<p align="center"><img src="docs/library.svg" width="760" alt="Bar chart: exercises per body part, from 171 for quads to 23 for traps and neck"></p>

## How it is built

React and TypeScript for the interface, three.js for the figure, [Capacitor](https://capacitorjs.com) to turn the same code into Android and iPhone apps.

```mermaid
flowchart LR
  classDef default fill:transparent,stroke:#8b8f96,stroke-width:1.5px
  A[Your taps] --> B[Store]
  B -->|saved within 250 ms| C[(Phone storage)]
  B --> D[Growth model]
  B --> E[Statistics]
  D --> F[Body shape]
  F --> G[3D stage]
  H[Exercise library] --> G
  H --> E
  E --> I[Charts and calendar]
```

```
src/
  lib/        growth model, statistics, storage, navigation. No interface code
  three/      body, skin, hair, skeleton solver, movements, motion, gym equipment
  screens/    one file per screen
  ui/         shared parts: steppers, rulers, charts, sheets, artwork
  i18n/       one JSON file per language
  data/       exercise library (generated)
public/data/  body mesh and written instructions (generated)
tools/        scripts that generate the data, pictures and charts above
store/        pictures for a Play Store or App Store page
tests/        unit tests for the logic
android/ ios/ native projects
```

A few decisions worth knowing:

- **One 3D canvas for the whole app.** Screens borrow it, so there is a single graphics context and no reload between pages. A new body shape is worked out over a few frames, so dragging the time slider stays smooth. The canvas lowers its own resolution on slow phones and stops when hidden.
- **Movements are code, not video.** Each is a small function that places hips, hands and feet, and an inverse kinematics solver does the rest. The whole set is about 55 KB of code.
- **Clothes are cut in the shader** from a layer around the body, so they fit every shape.
- **The log is the only truth.** Scores, streaks and charts are always recalculated from it.
- **Undo keeps whole states, not reversals.** Each step points to your data before and after it. Unchanged parts are shared, so 60 steps cost next to nothing and nothing can be undone halfway.
- **Two figures, one body.** The exercise figure is the same mesh as yours. Its head is a smooth surface fitted through the skull and jaw with the nose, eyes, lips and ears left out. It is built in quiet moments after start-up, so the first exercise opens without a wait.
- **Labels find their own place.** For every exercise the app samples where the body goes during a repetition, then puts each label close to its muscle and off the body.
- **The artwork is the app.** Split cards and exercise pictures are rendered from the same 3D figures by `tools/render_art.py` and `tools/render_thumbs.py`. Every icon comes from one file, `src/assets/logo.svg`.

## Development

You need Node 22 or newer.

```bash
npm install
npm run dev      # open the printed address, also from a phone on the same Wi-Fi
npm test
npm run build
```

| Command | What it does |
| --- | --- |
| `npm run android` | Builds, syncs and opens Android Studio |
| `npm run ios` | Builds, syncs and opens Xcode |
| `python3 tools/demo_data.py demo.json` | Writes eight months of sample training. Load it under Settings, Restore backup |

**Add a language:** copy `src/i18n/en.json`, translate the values, and register it in `src/i18n/index.ts` and `src/lib/types.ts`.

**Rebuild the body:** `python3 tools/build_body.py <makehuman>/makehuman/data public/data` needs numpy and scipy. The muscles are sculpted in `tools/sculpt.py`.

**Change the logo:** edit `src/assets/logo.svg` and `public/icon.svg`, then run `python3 tools/render_icons.py`.

**Add a movement:** add an entry to `src/three/moves.ts`. Run the dev server and `python3 tools/render_thumbs.py` to redraw the pictures.

## Limits

- Data lives on one phone. There is no cloud sync. Use **Settings, Export backup** before changing phones.
- Animations show the movement pattern, so close variations can share one.
- Exercise names and written steps are in English in every language.
- The Hindi, Kannada, Tamil and Telugu texts have not been checked by a native speaker yet. Corrections are welcome.

## Credits and licence

- Body mesh, shapes and skeleton from [MakeHuman](https://github.com/makehumancommunity/makehuman), released under CC0.
- Exercises from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain, with corrections and additions.
- Fonts: Archivo and Noto Sans, SIL Open Font License.

Code is under the [MIT licence](LICENSE).
