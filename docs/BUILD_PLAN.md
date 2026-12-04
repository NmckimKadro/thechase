# Build Plan

Work through the phases in order. Each phase has an **exit check**, and you don't start the next phase until it passes. Tick the boxes as tasks land.

The design lives in [GAME_DESIGN.md](GAME_DESIGN.md), and the balance numbers in [TUNING.md](TUNING.md).

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | Same skills as the web stack, and the prototype is already JS |
| Build | **Vite** | Fast dev server, simple builds |
| Rendering | **Canvas 2D pseudo-3D** (kept from the prototype) | Runs smoothly on cheap phones, no engine to learn, and the look is a style choice |
| Native apps | **Capacitor** (iOS and Android) | Wraps the web build into real App Store and Play Store apps, with haptics and in-app purchase plugins |
| Saves | Capacitor Preferences, falling back to localStorage | Local first; the career lives on the device |
| Online (post-launch) | **Supabase** | Leaderboards and weekly challenge races |
| Tests | **Vitest** | Unit tests plus headless race-sim balance tests |

**Considered and passed on:** Unity and Godot. They're more capable for true 3D, but they mean a new toolchain, heavier builds, and none of the current code carries over. Revisit only if pseudo-3D can't do something the design needs, like road courses with elevation.

## Architecture rules

```
src/
  sim/      Pure race simulation. No DOM, no canvas, no Math.random (seeded RNG only). Fixed 60 Hz step.
  render/   Pseudo-3D track and car renderer. Reads sim state, never changes it.
  input/    Touch, keyboard and gamepad → intent (lane-, lane+, push).
  game/     State machine: menu → weekend → moment → ticker → results.
  career/   Seasons, points, money, upgrades, sponsors, rides, rivals. Pure logic.
  data/     Tracks, series, teams, drivers, sponsors as typed data files.
  ui/       DOM overlays for menus and HUD (crisp text, accessible); the canvas is for the race only.
  audio/    Engine, spotter, crowd.
tests/      Vitest unit tests + headless balance tests.
```

1. **The sim is deterministic.** Same seed plus same inputs gives the same race. This makes balance tests, replays and bug reports possible.
2. **The sim knows nothing about rendering.** You could swap the renderer without touching it.
3. **Every balance change gets a sim run.** Win-rate targets live in TUNING.md and are checked by a test.

---

## Phase 0: Foundation
*Goal: the prototype, rebuilt properly, with nothing new added.*

- [ ] Vite + TypeScript + Vitest project, ESLint and Prettier, and an `npm run dev` that opens the game
- [ ] Port the prototype's sim into `src/sim/` (track geometry, cars, AI, draft, slingshot, bump, tires, spotter checks)
- [ ] Replace `Math.random` with a seeded RNG, and switch to a fixed-timestep loop
- [ ] Port the renderer into `src/render/` (segments, curve accumulation, car boxes, sky and stands, minimap)
- [ ] Port input and HUD
- [ ] Port `tools/sim-harness.js` to a Vitest balance test that runs N seeded races per difficulty with a bot driver
- [ ] GitHub Actions: typecheck, lint, tests on every push
- [ ] Deploy preview builds to Vercel so the game can be played on a phone from any branch

**Exit check:** the TS build plays the same as `prototype/index.html`, and the balance test reproduces the win rates in TUNING.md within ±5 points.

## Phase 1: Racing feel (the fun check)
*Goal: one track and one moment that you'd play 20 times in a row.*

- [ ] Track data format (length, radius, banking, lanes, tire wear, draft strength, scenery) and three tracks: short, intermediate, superspeedway
- [ ] Banking and speed feel per track (camera roll, horizon, speed lines)
- [ ] AI personalities: Clean, Aggressive, Blocker, Rookie, with a per-driver rating
- [ ] Contact model: side contact, bump vs. dump, spins, cautions on Pro and up
- [ ] Smooth "tuck in behind" when you change lanes, with no position pop
- [ ] Launch and restart polish (restart zone, choosing inside or outside)
- [ ] Placeholder audio (engine pitch, spotter calls) and haptics
- [ ] Settings: difficulty, left-handed control layout, reduced motion
- [ ] Playtest build: 5–10 people, a mix of kids and racing fans

**Exit check:** playtesters ask to keep playing. Rookie win rate is ~80% and Pro ~25–30% from P7 (balance test plus a human check).

## Phase 2: Race weekend
*Goal: a full race that feels like 200 laps in 3–5 minutes.*

- [ ] Lap-by-lap background sim (fast, no rendering) with cautions, pit cycles and attrition
- [ ] Moment director: picks which moments the player gets from race events
- [ ] Moments: Qualifying lap, Start/Restart, Green-flag run, Pit call (decision card), Final laps
- [ ] Between-moment ticker ("Lap 87: caution, #24 spun in turn 2")
- [ ] Results screen: finish, laps led, passes, best moment, earnings
- [ ] Moment hand-off: the field state carries over correctly between sim and play

**Exit check:** a full race on each track type plays in under 5 minutes and the result feels earned.

## Phase 3: Career v1 (one series)
*Goal: a complete Saturday Night Late Model season.*

- [ ] Data: one series, 8 tracks (reusing the 3 track types with different scenery and lengths), 20 drivers, teams
- [ ] Season calendar, points table, championship
- [ ] Money, the 4 upgrade categories (5 levels each)
- [ ] Sponsors with per-race goals and bonuses
- [ ] Fans/rep and rivals
- [ ] Save system (auto-save after each race, with save versioning for migrations)
- [ ] Career hub screen: next race, standings, garage, sponsor

**Exit check:** a new player can finish a season on Rookie in about 45 minutes and wants to start season 2.

## Phase 4: The ladder
*Goal: Saturday nights to the Premier Series.*

- [ ] Series 2–5 data, with car class differences (trucks draft harder, Premier cars are faster)
- [ ] Ride offers and contracts at season end, based on results, rep and sponsor appeal
- [ ] Crew chief (tier 3+): pit-call advice plus a stat bonus
- [ ] Premier Series playoffs
- [ ] Career stats and trophy room

**Exit check:** a playtester can go from tier 1 to tier 5 in a reasonable amount of play time, and every tier feels different.

## Phase 5: Look and sound
*Goal: crisp, designed, not prototype-y.*

- [ ] Paint scheme editor: number, three colors, a few patterns, invented sponsor marks
- [ ] Scenery per track: stands, lights, infield, day/dusk/night
- [ ] Menus and HUD art pass in a consistent style system
- [ ] Final audio: engine layers, spotter voice lines, crowd, UI sounds
- [ ] Performance pass: 60 fps on a 4-year-old Android phone

**Exit check:** a screenshot from any screen could go in the App Store listing.

## Phase 6: Ship it
*Goal: in the stores.*

- [ ] Capacitor iOS and Android projects: icons, splash screen, safe areas, orientation
- [ ] Haptics plugin, keeping the screen awake during races, pausing when backgrounded
- [ ] In-app purchase for the Unlimited unlock (if that model is chosen)
- [ ] Privacy-light analytics: races started and finished, difficulty, where players quit
- [ ] TestFlight and Play internal testing with real players
- [ ] Store listing: name, screenshots, short video, age rating (target: Everyone)

**Exit check:** approved and live in both stores.

## Phase 7: After launch
- Karts or sprint car prologue
- Own-team mode (hire, sign, manage)
- Weekly challenge race with an online leaderboard (Supabase)
- Road courses (needs braking zones)
- More tracks and series

---

## Working with Claude Code

- Take one phase at a time. Ask Claude Code to "work on the next unchecked task in Phase N".
- Every sim or AI change: run the balance test and paste the before/after win rates into the PR.
- Every visual change: test at phone (390×844) and desktop sizes.
- Keep `prototype/` as-is for reference. Don't edit it once Phase 0 is done.
