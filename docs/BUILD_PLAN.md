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
| Orientation | Landscape only. Lane buttons under the left thumb, Push under the right. |
| Camera | One camera for everyone, pulled back so you see the pack. The distance is picked by testing on a phone in Phase 1. |
| Telling cars apart | Sponsor colors and mark on the rear bumper with a small number in the corner, plus a name tag on the car ahead and cars alongside. |
| Launch scope | Four series: regional tour, trucks, national, premier (fictional names). Saturday-night short tracks come in an update. |
| Difficulty | Rookie, Pro and Legend all ship at launch. |
| Pit stops | None. No tire wear (removed Dec 8, Nolan: too confusing) and no fuel. |
| Qualifying | None. The starting grid comes from the team rating and the driver's rating for that type of track, with some randomness. |
| Progression | Like Retro Bowl: driver ratings from half a star to 5 stars in half-star steps, earned by racing; 3 team shops (engine, chassis, body; the fan zone was removed 2026-12-09) at levels 1 to 10, bought with money. |
| Business model | None. Built mainly for the creator to play: no paid version, no purchases, no ads, everything unlocked. |
| Lanes | 3 or 4, set per track. |
| Damage | Contact hurts aero and builds up over a race; lighter on Pro, heavier on Legend where it can end your race. Always fully repaired after each race. |
| Season length | Grows with the ladder: 11 races (regional tour), 14 (trucks), 17 (national), 20 (premier); the top three end with the Chase. |
| Store release | Decide later, at Phase 6. The phone build is needed either way. |
| Name | "The Chase". The store listing adds a subtitle such as "The Chase: Stock Car Racing". |

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Same skills as the web stack, and the prototype is already JS |
| Build | **Vite** | Fast dev server, simple builds |
| Rendering | **Canvas 2D pseudo-3D** (kept from the prototype) | Runs smoothly on cheap phones, no engine to learn, and the look is a style choice |
| Native apps | **Capacitor** (iOS and Android) | Wraps the web build into real App Store and Play Store apps, with haptics and other native plugins |
| Saves | Capacitor Preferences, falling back to localStorage | Local first; the career lives on the device |
| Online (post-launch) | **Supabase** | Leaderboards and weekly challenge races |
| Tests | **Vitest** | Unit tests plus headless race-sim balance tests |

**Considered and passed on:** Unity and Godot. They're more capable for true 3D, but they mean a new toolchain, heavier builds, and none of the current code carries over. Revisit only if pseudo-3D can't do something the design needs, like road courses with elevation, or if a 40-car field can't hold 60 fps.

## Architecture rules

```
src/
  sim/      Pure race simulation. No DOM, no canvas, no Math.random (seeded RNG only). Fixed 60 Hz step.
  render/   Pseudo-3D track and car renderer. Reads sim state, never changes it.
  input/    Touch, keyboard and gamepad → intent (lane-, lane+, push).
  game/     State machine: menu → starting grid → race → results.
  career/   Seasons, points, money, ratings, facilities, sponsors, rides, rivals. Pure logic.
  data/     Tracks, series, teams, drivers, sponsors as typed data files.
  ui/       DOM overlays for menus and HUD (crisp text, accessible); the canvas is for the race only.
  audio/    Engine, spotter, crowd.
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
*Goal: the prototype, rebuilt properly, running in landscape on a real phone.*

- [x] Vite + TypeScript + Vitest project, ESLint and Prettier, and an `npm run dev` that opens the game
- [x] Port the prototype's sim into `src/sim/` (track geometry, cars, AI, draft, slingshot, bump, tires, spotter checks), with field size and lap count as inputs
- [x] Replace `Math.random` with a seeded RNG, and switch to a fixed-timestep loop
- [x] Port the renderer into `src/render/` (segments, curve accumulation, car boxes, sky and stands, minimap), laid out for landscape
- [x] Port input and HUD for landscape: lane buttons left, Push right, touch targets at least 44 px
- [x] Design tokens (colors, type scale, spacing) used by the HUD and every later screen
- [x] Port `tools/sim-harness.js` to a Vitest balance test that runs a fixed set of seeded races per difficulty with a bot driver
- [x] GitHub Actions: typecheck, lint, tests on every push
- [ ] Deploy preview builds to Vercel so the game can be played on a phone from any branch (`vercel.json` is in; waiting on importing the repo into a Vercel account, see PHONE_BUILDS.md)
- [ ] Bare Capacitor build installed on both test phones, to catch touch lag, audio unlocking and safe-area problems now (the `android/` and `ios/` projects exist, landscape-locked; installing needs the phones, see PHONE_BUILDS.md)

**Exit check:**
- The balance test reproduces the prototype's win rates within ±5 points on the fixed seeds.
- 60 fps on the Android test phone with 10 cars.
- The Capacitor build plays on both test phones.
- Two or three people play the preview build and you note what confuses them.

## Phase 1: Racing feel (the fun check)
*Goal: one intermediate track and one short race that you'd play 20 times in a row.*

- [x] Camera: pull it back and up so the pack is visible; try two or three distances on the test phones and pick one (presets `close`, `mid`, `far`; `far` is the default; switch with `?cam=` or the C key)
- [x] Bigger fields: 20, then 40 cars, holding 60 fps on the Android test phone (the menu picks 10, 20 or 40 cars; 40 cars cost about 20 µs per sim tick)
- [x] Car identity: sponsor colors and mark on the rear bumper, small number in the corner, name tag on the car ahead and cars alongside
- [x] Minimap and spotter that stay readable in a 40-car pack
- [x] Running order board, top left: the leader plus two cars ahead and two behind you, with gaps in seconds (see GAME_DESIGN.md). The sim exposes the order and gaps; the board is a DOM overlay
- [x] Smooth "tuck in behind" when you change lanes, with no position pop
- [x] Contact and damage: side contact, bump vs. dump, spins; damage hurts aero and builds up with every hit over the race (cosmetic on Rookie, lighter on Pro, heavier on Legend where it can end your race), fully repaired after each race
- [x] AI personalities: Clean, Aggressive, Blocker, Rookie, with a per-driver rating, and sane behavior around lapped cars
- [x] Playtest changes (Nolan, Dec 4): Brake button, chase camera that keeps your car centered, Gas instead of Push (let go to coast), corner speed limits per lane with a shorter bottom, going loose and sliding up when you come in hot
- [x] Legend difficulty for the AI (blocks, holds grudges)
- [x] Rebalance: 5-lap targets met (Rookie 82%, Pro 25%, Legend 10%); full-race targets at 20 and 40 cars defined and met (`npm run balance:full`), with tire wear spread over the race length
- [x] Launch and restart polish: before green the lane buttons pick inside or outside (you swap with the car alongside; locks 1 s before green), and a yellow restart zone line sits 30 units before the start line. Cautions bring restarts in Phase 2
- [x] Pause and resume, including when the phone sends the game to the background (pause button left of the minimap, Escape or P; the race pauses when the page is hidden and waits for Resume; Restart race and Quit to menu)
- [x] Settings with a small save layer: difficulty, left-handed layout, reduced motion, and a color-blind-safe spotter (`src/game/settings.ts`, saved in localStorage and checked field by field on load; Settings button on the menu)
- [x] Placeholder audio (engine pitch, spotter calls) and haptics (`src/audio/`: a synthesized engine that follows your speed and Gas, countdown and contact tones, spotter calls through the speech voice, vibration where the phone supports it; Sound and Vibration settings)
- [ ] Playtest build: 5–10 people, a mix of kids and racing fans

**Exit check:**
- At least 6 of 8 playtesters replay a race unprompted three or more times.
- Rookie, Pro and Legend hit their win-rate ranges on the fixed seeds, at 20 and 40 cars.
- 60 fps on the Android test phone with 40 cars. (Passed: Nolan, Dec 4, "runs very smoothly with 40 cars".)

## Phase 2: A full race
*Goal: a complete race, from the green flag to the checkered flag, at any length on any track type.*

- [x] Track data format (length, radius, banking, lanes, tire wear, draft strength, scenery), including 3 or 4 lanes per track, and three tracks: short, intermediate, superspeedway (`src/data/tracks.ts`: Cedar Hollow, Lone Pine, Bayshore; also corner limit, AI corner share, top speed cap and shown mph per track; picked on the menu)
- [x] Banking and speed feel per track (camera roll, horizon, speed lines): roll and a slight horizon lift in the corners scale with banking; faint speed lines over about 175 mph, moving with your speed; all off with Reduced motion
- [x] Race length setting (Short, Medium, Long) with lap counts scaled per track (3, 6 or 10 minutes since Dec 16, first 5, 10 or 15; laps from each track's measured lap time, `src/data/race-length.ts`)
- [x] Starting grid from ratings (no qualifying): each driver's grid score blends the team rating (average facility level) and the driver's star rating for that track type, plus a seeded random spread, so a strong veteran usually starts near the front and a rookie on a weak team near the back
- [x] Tire wear over a whole race with no pit stops (off on Rookie, steeper falloff on Legend), tuned per track and race length (wear spreads over race distance; short tracks ×1.3, intermediates ×1, superspeedways ×0.2). Removed Dec 8 (Nolan: more confusing than fun); damage stays
- [x] Cautions and restarts from real incidents (Pro and up), with the field bunching up under yellow (a spin, or a random incident about once every 10 minutes on Pro at 20 cars and rarely on Legend; the leader paces, the field closes up double file in order, one to go, you pick inside or outside, green at the restart zone). Dec 5 (Nolan): no lane choice at the start or restarts, and the caution laps are skipped: 2 laps come off and the field lines up like the start, odds inside, evens outside
- [x] Speedometer bottom middle with the turn speed for your lane (playtest request): a mark on the dial as a turn comes up, the fill turns yellow then red over it, and the label says to brake
- [x] Results screen: finish, laps led, passes, best lap, earnings (`race.stats`; prize money from `src/data/purse.ts`, scaled per series by `pay`)
- [x] Save and resume a race in progress if the app is closed (saved on every pause, including the app going to the background, and every lap; on the next launch the race comes back paused; `src/game/saved-race.ts`)
- [x] Input log saved with each race's seed, so any race can be replayed for bug reports (`race.inputs` with the tick of every input; `replayRace(setup, inputs)`; the last finished race is kept under `thechase.lastrace.v1`)
- [x] First-run tutorial race: teaches lanes, gas and brake into corners, draft and bump by doing (`src/ui/tutorial.ts`: a 6-lap Rookie race at Lone Pine from the back of 6 cars; each tip moves on once you've done it; the menu's main button is Learn to drive until it's played or quit, and Settings has Tutorial to replay it)
- [ ] Playtest: full races on each track type

**Exit check:**
- Short, Medium and Long races land within a minute of 3, 6 and 10 minutes on every track type.
- ~~Tire saving matters~~ (tire wear removed Dec 8): on Pro, a bot that saves tires beats a bot that always pushes by at least two places on average in Long races. Passes at the short track (`npm run balance:tires`: 3.1 places); superspeedways barely wear tires by design, and at the intermediate the bot wins either way (see TUNING.md).
- A new player finishes the tutorial and a Short race without help.

## Phase 3: Career v1 (one series)
*Goal: a complete season in the regional tour.*

- [x] Data: the regional tour's 11-race season on 8 tracks (reusing the 3 track types with different scenery and lengths), about 30 drivers, teams and sponsors (`src/data/tour.ts`: 24 cars, 9 teams with facility levels, the 23 AI drivers and their sponsors from the roster; 5 new tracks in `tracks.ts`)
- [x] Season calendar, points table, championship
- [x] Money and the 4 team facilities (levels 1 to 10)
- [x] Driver star ratings (half a star to 5 stars, half-star steps) that move with wins and finishing positions, drop after a bad season and with age, and include per-track-type ratings that feed the starting grid
- [x] Crew chiefs: hire and fire between seasons like Retro Bowl's coordinators; star rating, a car speed bonus from setups, a boost and faster growth for the driver rating in their specialty, salary, race tips
- [x] Car setup (Dec 9): five steps from More low to More high on Next race's Setup page, stronger with a better crew chief, plus the chief's specialty and the team's track-type strength; AI cars set up by starting spot; none on superspeedways (`src/sim/setup.ts`, `src/ui/setup.ts`)
- [x] Facility upkeep: each facility slips slightly at season end, and more if it hasn't been upgraded in a long time
- [x] Sponsors with per-race goals and bonuses
- [x] Fans/rep and rivals
- [x] Career save (auto-save after each race, with save versioning for migrations), building on the Phase 1 save layer
- [x] Career hub screen: next race, standings, garage, sponsor (`src/ui/hub.ts` words and numbers, `src/game/hub-view.ts` the card; Career on the race menu; career results with points, prize and sponsor pay; season end and the next season)
- [ ] Playtest: a full season

**Exit check:** a new tester finishes an 11-race season of Short races on Rookie in 60 to 90 minutes, and at least half of testers start season 2.

## Phase 4: The ladder
*Goal: from the regional tour to the Premier Series.*

- [x] Data for the truck, national and premier series, with car class differences (trucks draft harder, premier cars are faster) and field sizes up to 40 (`src/data/series.ts`, `ladder.ts`, `car-class.ts`; working names until Nolan picks real ones)
- [x] About 120 fictional drivers across the four series (132: the regional tour's 23 plus 109 drawn from fixed pools, names and sponsors unique across the ladder)
- [x] Ride offers and contracts at season end, based on results, rep and sponsor appeal (now team contracts, `src/career/contracts.ts`: a team board every season with tiers, 1 to 3 season contracts, buyouts, same-series moves and team shops that stay with the team)
- [x] The Chase in the Truck, National and Premier series (Nolan, Dec 16; NASCAR's 2026 format: after the regular season the top 10 or 16 are reset by seed and race the last 4 to 6 races for the title on points, 55 for a win; replaced the Premier Series' elimination playoffs; `chasePicture`, `chaseSeed` and `seasonRank` in `season.ts`)
- [x] Career stats and trophy room (Record tab in the hub: career totals, trophies for titles, moving up and milestones, a line per season; `src/career/trophies.ts`, `Career.totals`, save version 2)

**Exit check:** a bot career run reaches the Premier Series in a target number of seasons (set it in TUNING.md), and playtesters can say how each series feels different.

## Phase 5: Look and sound
*Goal: crisp, designed, not prototype-y.*

- [x] Paint scheme editor: number, three colors, a few patterns, invented sponsor marks. Later replaced (Nolan, Dec 2026): the signed sponsor paints the car, each sponsor has a logo, and the player only picks the number (`src/data/logos.ts`, Garage)
- [x] Scenery per track: stands, lights, infield, day/dusk/night (`src/render/scenery.ts`: time-of-day colors, stands by track kind, a skyline and infield props per track)
- [x] Menus and HUD art pass in the design token system (the HUD steps back behind every card, the game's name on the menu, paint shop and scenery in the same style)
- [x] Final audio: engine layers, spotter voice lines, crowd, UI sounds (all synthesized: your engine, the pack, wind, a crowd that swells, menu taps, more spotter lines; `src/audio/cues.ts`)
- [x] Tutorial polish and accessibility pass (text size, contrast, color-blind checks): a Larger text setting, Gas red deepened so every text and surface pair passes WCAG AA (`tests/a11y.test.ts`), lesson counter and quieter callouts in the tutorial
- [ ] Performance pass: 60 fps on the Android test phone over a full Long race with 40 cars
  - Done in code: the frame budget (`src/game/frame-budget.ts`) lowers the render resolution when frames run late, and `?fps` shows a readout. Measured in headless Chromium at 844×390 with 40 cars: 60 fps unthrottled, and on 4× CPU throttle 12 → 26 fps once it steps down. The JS heap holds flat over a long race. The phone run waits on Nolan: open the game with `?fps` and race a Long race at 40 cars.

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
- Road courses (needs braking zones)
- More tracks and series

---

## Phase 8: The chase-view race (Dec 11)

Nolan picked a 3D chase-view race you steer to replace the lane race on track; the career stays.

- [x] Port the race (physics, AI, cautions) into `src/chase/`, typed and seeded
- [x] The 3D view, HUD, pedals and pause in the game
- [x] Quick race and career races run it and score through the existing results and career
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
- [x] Car setup in the chase race (Dec 11): grip toward the wall, a setup that adds grip low or high, AI cars on the lane their setup suits; driving styles from the roster (`CHASE.setup`, `CHASE.styles`)
- [ ] Rivals in the chase race
- [ ] First-race lessons, mid-race save, left-handed layout
- [ ] Retire the lane race's on-track code

## Working with Claude Code

- Take one phase at a time. Ask Claude Code to "work on the next unchecked task in Phase N".
- Every sim or AI change: run the balance test and paste the before/after win rates into the PR.
- Every visual change: test at phone landscape (844×390) and desktop sizes.
- Keep `prototype/` as-is for reference. Don't edit it once Phase 0 is done.
