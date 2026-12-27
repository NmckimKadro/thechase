# Build Plan

Work through the phases in order. Each phase has an **exit check**, and you don't start the next phase until it passes. Tick the boxes as tasks land.

The design lives in [GAME_DESIGN.md](GAME_DESIGN.md), and the balance numbers in [TUNING.md](TUNING.md).

## How this plan is run

- **One builder, spare time, with Claude Code.** There are no dates, only milestones. A helper may join later, so tasks are written to be picked up cold.
- **Each task is about one Claude Code session.** If a task turns out bigger, split it in this file before starting.
- **The game stays playable after every task.** Every branch gets a preview build you can open on a phone.
- **Test early on a real phone.** One mid-range Android phone (about four years old) and one iPhone are the test devices from Phase 0 on, in **landscape**.
- **Playtest early and often.** Real players see the game at the end of Phases 0, 1, 2 and 3, not only before launch.

---

## Decisions already made

| Topic | Decision |
|---|---|
| Race format | Full races, driven start to finish. No "moments", no simulated stretches. |
| Race length | The player picks Short, Medium or Long (about 3, 6 or 10 minutes). Each track scales its lap count to match. |
| Field size | Grows with the ladder: 24–30 cars in the regional tour up to 40 in the Premier Series. |
| Orientation | Landscape only. Steering under the left thumb, Gas and Brake under the right. |
| Camera | A 3D chase camera behind your car, the same for everyone. |
| Telling cars apart | Each car painted by its sponsor, with its number on the doors, roof and tail. |
| Launch scope | Four series: regional tour, trucks, national, premier (fictional names). Saturday-night short tracks come in an update. |
| Difficulty | Rookie, Pro and Legend all ship at launch. |
| Pit stops | None. No tire wear (removed Dec 8, Nolan: too confusing) and no fuel. |
| Qualifying | None. The starting grid comes from the team rating and the driver's rating for that type of track, with some randomness. |
| Progression | Like Retro Bowl: driver ratings from half a star to 5 stars in half-star steps, earned by racing; 3 team shops (engine, chassis, body; the fan zone was removed 2026-12-09) at levels 1 to 10, bought with money. |
| Business model | None. Built mainly for the creator to play: no paid version, no purchases, no ads, everything unlocked. |
| Damage | Contact hurts aero and builds up over a race; lighter on Pro, heavier on Legend where it can end your race. Always fully repaired after each race. |
| Season length | Grows with the ladder: 11 races (regional tour), 14 (trucks), 17 (national), 20 (premier); the top three end with the Chase. |
| Store release | Decide later, at Phase 6. The phone build is needed either way. |
| Name | "The Chase". The store listing adds a subtitle such as "The Chase: Stock Car Racing". |

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Same skills as the web stack |
| Build | **Vite** | Fast dev server, simple builds |
| Rendering | **three.js** (r128) for the race, DOM for menus | Low-poly 3D that runs on phones, no engine to learn |
| Native apps | **Capacitor** (iOS and Android) | Wraps the web build into real App Store and Play Store apps, with haptics and other native plugins |
| Saves | Capacitor Preferences, falling back to localStorage | Local first; the career lives on the device |
| Online (post-launch) | **Supabase** | Leaderboards and weekly challenge races |
| Tests | **Vitest** | Unit tests plus headless race-sim balance tests |

**Considered and passed on:** Unity and Godot. They mean a new toolchain, heavier builds, and none of the current code carries over.

## Architecture rules

```
src/
  sim/      Pure shared base: seeded RNG, track data and outlines, the grid, setups, the race plan and result types.
  chase/    The race: its pure, seeded 60 Hz sim, the AI, and the three.js view, HUD and controls that read it.
  render/   Menu art: car sprites and faces.
  game/     Screens: start, home, career hub, quick race, results.
  career/   Seasons, points, money, ratings, facilities, sponsors, rides, rivals. Pure logic.
  data/     Tracks, series, teams, drivers, sponsors as typed data files.
  ui/       DOM overlays for menus and HUD (crisp text, accessible); the canvas is for the race only.
  audio/    Engine, pack, wind, crowd, menu tones, haptics.
tests/      Vitest unit tests + headless balance tests.
```

1. **The sim is deterministic.** Same seed plus same inputs gives the same race. This makes balance tests, replays and bug reports possible.
2. **The sim knows nothing about rendering.** You could swap the renderer without touching it.
3. **Every balance change gets a sim run.** Win-rate targets live in TUNING.md and are checked by a test with fixed seeds.
4. **Field size, lap count and race length are data.** Nothing in the sim assumes 10 cars or 5 laps.
5. **One visual system.** Colors, type and spacing come from shared tokens from Phase 0 on, so later screens aren't rebuilt.

---

## Waiting on a phone check

Tasks that are built but need a real phone (or a person) to confirm. Tick the line here when it's confirmed.

- [ ] Camera distance: try `?cam=close`, `?cam=mid` and `?cam=far` on the test phones and keep one (default `far`).
- [ ] 60 fps with 40 cars on the Android test phone.
- [ ] Capacitor build installed on both test phones (Phase 0 exit check).
- [ ] Two or three people play the preview build (Phase 0 exit check).

## Phase 0: Foundation
*Goal: the game, built properly, running in landscape on a real phone.*

- [x] Vite + TypeScript + Vitest project, ESLint and Prettier, and an `npm run dev` that opens the game
- [x] A seeded race sim with field size and lap count as inputs, on a fixed 60 Hz step
- [x] Landscape controls and HUD, touch targets at least 44 px
- [x] Design tokens (colors, type scale, spacing) used by the HUD and every later screen
- [x] A Vitest balance test that runs a fixed set of seeded races per difficulty with a test driver
- [x] GitHub Actions: typecheck, lint, tests on every push
- [ ] Deploy preview builds to Vercel so the game can be played on a phone from any branch (`vercel.json` is in; waiting on importing the repo into a Vercel account, see PHONE_BUILDS.md)
- [ ] Bare Capacitor build installed on both test phones, to catch touch lag, audio unlocking and safe-area problems now (the `android/` and `ios/` projects exist, landscape-locked; installing needs the phones, see PHONE_BUILDS.md)

**Exit check:**
- 60 fps on the Android test phone with 10 cars.
- The Capacitor build plays on both test phones.
- Two or three people play the preview build and you note what confuses them.

## Phase 1: Racing feel (the fun check)
*Goal: one intermediate track and one short race that you'd play 20 times in a row.*

- [x] Camera: presets `close`, `mid`, `far` (`?cam=` or the C key)
- [x] Bigger fields: 20, then 40 cars (the quick race menu picks 10, 20 or 40)
- [x] Car identity: sponsor paint, numbers on doors, roof and tail
- [x] Minimap and running order board, top left, by car number and driver name
- [x] Contact and damage: light contact costs nothing; hard hits, wall hits and spins do damage (cosmetic on Rookie, lighter on Pro, full on Legend where it can end your race), fully repaired after each race
- [x] AI driving styles: Clean, Aggressive, Blocker, Rookie, with a per-driver rating
- [x] Legend difficulty for the AI
- [x] Rolling starts: your car rolls on its own until the green, which comes just short of the line
- [x] Pause and resume, including when the phone sends the game to the background (Escape or P; Restart race and Quit)
- [x] Settings with a small save layer: difficulty, reduced motion, larger text, sound and vibration (`src/game/settings.ts`, checked field by field on load)
- [x] Audio and haptics (`src/audio/`: a synthesized engine that follows your speed, contact tones, vibration where the phone supports it)
- [ ] Playtest build: 5–10 people, a mix of kids and racing fans

**Exit check:**
- At least 6 of 8 playtesters replay a race unprompted three or more times.
- Rookie, Pro and Legend hit their win-rate ranges on the fixed seeds, at 20 and 40 cars.
- 60 fps on the Android test phone with 40 cars. (Passed: Nolan, Dec 4, "runs very smoothly with 40 cars".)

## Phase 2: A full race
*Goal: a complete race, from the green flag to the checkered flag, at any length on any track type.*

- [x] Track data format (kind, outline, banking, miles, shown mph, scenery; `src/data/tracks.ts`) and banking you can see in the view
- [x] Race length setting (Short, Medium, Long) with lap counts scaled per track (3, 6 or 10 minutes since Dec 16, first 5, 10 or 15; laps from each track's measured lap time, `src/data/race-length.ts`)
- [x] Starting grid from ratings (no qualifying): each driver's grid score blends the team rating (average facility level) and the driver's star rating for that track type, plus a seeded random spread, so a strong veteran usually starts near the front and a rookie on a weak team near the back
- [x] Cautions and restarts (Pro and up): a spin brings out the yellow and a rolling double-file restart in running order
- [x] A small speed readout
- [x] Results screen: finish, laps led, passes, best lap, earnings (`RaceResult.stats`; prize money from `src/data/purse.ts`, scaled per series by `pay`)
- [ ] Save and resume a race in progress if the app is closed
- [x] Learn to drive: a short Rookie race at Sunflower with four lessons (Gas, Steer, Brake, Draft), each waiting for you to do it (`src/ui/chase-lessons.ts`)
- [ ] Playtest: full races on each track type

**Exit check:**
- Short, Medium and Long races land within a minute of 3, 6 and 10 minutes on every track type.
- A new player finishes Learn to drive and a Short race without help.

## Phase 3: Career v1 (one series)
*Goal: a complete season in the regional tour.*

- [x] Data: the regional tour's 11-race season on 8 tracks (reusing the 3 track types with different scenery and lengths), about 30 drivers, teams and sponsors (`src/data/tour.ts`: 24 cars, 9 teams with facility levels, the 23 AI drivers and their sponsors from the roster; 5 new tracks in `tracks.ts`)
- [x] Season calendar, points table, championship
- [x] Money and the 4 team facilities (levels 1 to 10)
- [x] Driver star ratings (half a star to 5 stars, half-star steps) that move with wins and finishing positions, drop after a bad season and with age, and include per-track-type ratings that feed the starting grid
- [x] Crew chiefs: hire and fire between seasons like Retro Bowl's coordinators; star rating, a car speed bonus from setups, a boost and faster growth for the driver rating in their specialty, salary, race tips
- [x] Car setup: five steps from More low to More high on Next race's Setup page, stronger with a better crew chief, plus the chief's specialty and the team's track-type strength; none on superspeedways or road courses (`src/sim/setup.ts`, `src/ui/setup.ts`, `CHASE.setup`)
- [x] Facility upkeep: each facility slips slightly at season end, and more if it hasn't been upgraded in a long time
- [x] Sponsors with per-race goals and bonuses
- [x] Fans/rep and rivals
- [x] Career save (auto-save after each race, with save versioning for migrations), building on the Phase 1 save layer
- [x] Career hub screen: next race, standings, garage, sponsor (`src/ui/hub.ts` words and numbers, `src/game/hub-view.ts` the card; Career on the race menu; career results with points, prize and sponsor pay; season end and the next season)
- [ ] Playtest: a full season

**Exit check:** a new tester finishes an 11-race season of Short races on Rookie in 60 to 90 minutes, and at least half of testers start season 2.

## Phase 4: The ladder
*Goal: from the regional tour to the Premier Series.*

- [x] Data for the truck, national and premier series, with car class differences (more power each series up) and field sizes up to 40 (`src/data/series.ts`, `ladder.ts`, `car-class.ts`; working names until Nolan picks real ones)
- [x] About 120 fictional drivers across the four series (132: the regional tour's 23 plus 109 drawn from fixed pools, names and sponsors unique across the ladder)
- [x] Ride offers and contracts at season end, based on results, rep and sponsor appeal (now team contracts, `src/career/contracts.ts`: a team board every season with tiers, 1 to 3 season contracts, buyouts, same-series moves and team shops that stay with the team)
- [x] The Chase in the Truck, National and Premier series (Nolan, Dec 16; NASCAR's 2026 format: after the regular season the top 10 or 16 are reset by seed and race the last 4 to 6 races for the title on points, 55 for a win; replaced the Premier Series' elimination playoffs; `chasePicture`, `chaseSeed` and `seasonRank` in `season.ts`)
- [x] Career stats and trophy room (Record tab in the hub: career totals, trophies for titles, moving up and milestones, a line per season; `src/career/trophies.ts`, `Career.totals`, save version 2)

**Exit check:** a bot career run reaches the Premier Series in a target number of seasons (set it in TUNING.md), and playtesters can say how each series feels different.

## Phase 5: Look and sound
*Goal: crisp and designed.*

- [x] Paint scheme editor: number, three colors, a few patterns, invented sponsor marks. Later replaced (Nolan, Dec 2026): the signed sponsor paints the car, each sponsor has a logo, and the player only picks the number (`src/data/logos.ts`, Garage)
- [x] Scenery per track: each venue's time of day, stands, skyline and landmarks (`src/chase/venue.ts`)
- [x] Menus art pass in the design token system
- [x] Audio: engine, pack, wind, crowd and menu taps, all synthesized (`src/audio/cues.ts`)
- [x] Accessibility pass: a Larger text setting, every text and surface pair passes WCAG AA (`tests/a11y.test.ts`)
- [ ] Performance pass: 60 fps on the Android test phone over a full Long race with 40 cars

**Exit check:** a screenshot from any screen could go in the App Store listing, and the performance pass holds.

## Phase 6: Ship it
*Goal: the finished game installed on your own phones. Store release is optional and decided at this point.*

- [x] Capacitor iOS and Android projects: icons, splash screen, safe areas, landscape lock (`tools/make-native-assets.cjs` draws the icons and splash screens; SystemBars hides the bars and passes safe areas to CSS; still to see on a device)
- [x] Haptics plugin, keeping the screen awake during races, pausing when backgrounded (`src/platform/device.ts`: native taps, `@capacitor-community/keep-awake` with the Wake Lock API on the web, `@capacitor/app` pause; still to feel on a device)
- [ ] Install builds on your own phones (TestFlight for iPhone, a direct install for Android)
- [ ] Decide: keep it personal, or release it free in the stores

**Only if releasing to the stores:**
- [ ] Privacy-light analytics: races started and finished, difficulty, where players quit (checked against the rules for an Everyone-rated game)
- [ ] Trademark check on the name and series names
- [ ] TestFlight and Play internal testing with real players
- [ ] Store listing: "The Chase: Stock Car Racing" (or similar), screenshots, short video, age rating (target: Everyone)

**Exit check:** the game runs from the home screen on your phones and holds 60 fps through a Long race. If releasing, it's approved and live in both stores.

## Phase 7: After launch
- Saturday-night short tracks: a smaller-field series (16–20 cars) at the bottom of the ladder
- Karts or sprint car prologue
- Own-team mode (hire, sign, manage)
- Weekly challenge race with an online leaderboard (Supabase)
- More tracks and series

---

## Phase 8: The chase-view race (Dec 11)

Nolan picked a 3D chase-view race you steer; the career runs on it.

- [x] Port the race (physics, AI, cautions) into `src/chase/`, typed and seeded
- [x] The 3D view, HUD, pedals and pause in the game
- [x] Quick race, the weekly race and career races run it and score through the results, the career and Skill (`src/chase/plan.ts`: `runFor`, `resultOf`, `runRace`)
- [x] Real track shapes and banking for all 20 tracks
- [x] A road course (right turns): Seneca Hollow, a Watkins Glen parody, in Quick race
- [x] Road course AI: a worked-out racing line, single file, draft and dive passes; AI skill raised on every difficulty; lap times back on the HUD
- [x] Race log: every run recorded on the device and online, pace by track at `/api/chase?op=pace`
- [x] Seneca Hollow on the Truck, National and Premier schedules (weekend 14; Dec 11)
- [x] A second road course: Hill Country, a Circuit of the Americas parody (Austin), counterclockwise, 3.41 mi, in Quick race (Dec 16)
- [x] Seneca Hollow re-traced from the real Watkins Glen map: the Ninety, the esses, the bus stop, the Outer Loop, the fast lefthander (Dec 16)
- [x] Bump drafting on superspeedways: AI cars push, hold their line when pushed (`CHASE.pack`); smoothed banking, no humps between turns
- [ ] Road course polish: kerbs, hills, its own rating area
- [ ] Win-rate targets by difficulty, measured and tuned
- [x] Car setup (Dec 11): grip toward the wall, a setup that adds grip low or high, AI cars on the lane their setup suits; driving styles from the roster (`CHASE.setup`, `CHASE.styles`)
- [ ] Rivals in the chase race
- [x] First-race lessons (Learn to drive)
- [x] A real first lap and drivers who crack under pressure (Dec 27, `CHASE.firstLap`, `CHASE.pressure`)
- [x] Lap 1 track by track: the field holds two rows on the ovals that gave spots away (Dec 27, `CHASE.firstLap.tracks`)
- [ ] Mid-race save, left-handed layout

## Working with Claude Code

- Take one phase at a time. Ask Claude Code to "work on the next unchecked task in Phase N".
- Every sim or AI change: run the balance test and paste the before/after numbers into the PR.
- Every visual change: test at phone landscape (844×390) and desktop sizes.
