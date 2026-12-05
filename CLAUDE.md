# The Chase: notes for Claude Code

A mobile stock car racing game in the style of Retro Bowl: simple two-thumb controls, full races that are much shorter than the real thing (the player picks 5, 10 or 15 minutes), and a career that runs from a regional tour up to a premier series. Landscape only.

## Read first
- `docs/GAME_DESIGN.md`: what the game is. Pillars, race weekend, controls, difficulty, career ladder.
- `docs/BUILD_PLAN.md`: phases and task checklists, plus the tech stack and architecture rules. **Work on the next unchecked task in the current phase** unless told otherwise, and tick the box when it's done.
- `docs/TUNING.md`: every balance number and the win-rate targets.
- `prototype/index.html`: the working chase-cam prototype, in one file. It's the reference for how the game should feel. Don't edit it after Phase 0; port from it.

## Hard rules
1. **No real trademarks in game content.** No NASCAR, ARCA, Xfinity, Cup, real team, sponsor, track or driver names. Everything is fictional. (Fine to mention in docs and comments as a reference point.)
2. **The sim is pure and deterministic.** `src/sim/` has no DOM, no canvas, no `Math.random` (seeded RNG only), and a fixed 60 Hz step. The renderer reads sim state and never writes to it.
3. **Balance changes need numbers.** Any change to speed, draft, AI, contact or tires: run the balance test before and after, and report the win rates against the targets in TUNING.md. Update TUNING.md when a constant changes.
4. **Mobile first.** The game is landscape only. Check every UI change at 844×390 landscape as well as desktop. Touch targets are at least 44 px. Controls sit under the thumbs. The game has to hold 60 fps on mid-range phones with a 40-car field.
5. **Taste.** Crisp and designed, not "vibe coded". There's one visual system (colors, type, spacing tokens), no generic gradients or emoji icons, and copy written in plain language.

## Commands
```bash
npm install
npm run dev        # Vite dev server; / is the game, /prototype/ the frozen prototype
npm test           # Vitest: sim unit tests and the balance test (200 seeded races per difficulty)
npm run balance    # balance table with 300 races per difficulty (BALANCE_RACES=n to change)
npm run balance:full   # full 25-lap races at 20 and 40 cars (FULL_RACES=n, default 100; a few minutes)
npm run balance:tracks # each track at 20 cars over the same distance (TRACK_RACES=n, default 60; prints a table)
npm run balance:tires  # Phase 2 exit check: saving tires vs always pushing, Long races at the short track (TIRE_RACES=n, default 30)
npm run build      # typecheck + production build into dist/
npm run typecheck && npm run lint
npm run format     # Prettier (format:check in CI)
npm run cap:sync   # build and copy into the Capacitor android/ and ios/ projects
npm run cap:android / cap:ios   # also open Android Studio / Xcode (see docs/PHONE_BUILDS.md)
node tools/sim-harness.js prototype/index.html 300   # the original prototype harness (unseeded)
```
CI (`.github/workflows/ci.yml`) runs typecheck, lint, format check, tests and build on every push. ESLint enforces hard rule 2 in `src/sim/`: no `Math.random`, `Date.now` or DOM globals. Keep this list up to date as scripts change.

## The sim (`src/sim/`)
- `createRace({ seed, difficulty, fieldSize, laps, playerSlot, track? })` builds the grid; `step(race)` advances it one fixed 1/60 s tick; `setPush` (the Gas button: `race.push` held is full speed, released coasts), `setBrake` and `shiftLane` are the player's inputs. The grid is double file (odd spots inside, even outside) and `shiftLane` does nothing until green. Every input is logged in `race.inputs` with its tick; `replayRace(race.setup, race.inputs)` runs the race again exactly. The game keeps the last finished race under `thechase.lastrace.v1` for bug reports (read it in the browser console with `localStorage.getItem('thechase.lastrace.v1')`).
- The UI reads `race.cars`, `race.player`, `position`, `runningOrder`, `spotter`, `currentLap`, and announces what `drainEvents` returns (countdown, green, caution, launch, wall, contact, spin, damage, loose, slid-up, block, grudge, moved-over, lap, finished). The sim never produces text.
- Balance numbers live in `src/sim/tuning.ts`, mirrored in TUNING.md. Track geometry is in `track.ts` (3 or 4 lanes).
- `src/sim/bot.ts` is the bot driver used by the balance test (`tests/balance.test.ts`), which checks Rookie and Pro against their targets. The prototype comparison was retired when the slingshot was removed.
- AI drivers each have a `rating` and a `style` (clean, aggressive, blocker, rookie) from `aiTraits` (the game passes the roster's) or drawn from the seed on a separate RNG stream (`race.aiRng`) so the prototype's draws don't shift. Use `trackGap` for distances between cars: it wraps around the lap, so lapped cars are handled.
- Cautions (Pro and up): a spin, or a seeded random incident (`race.incidentRng`, its own stream; same rate on Pro and Legend), brings out the yellow (`race.caution`). The caution laps are skipped: `startCaution` moves the field `CAUTION.laps` laps on and lines it up in running order like the start (odds inside, evens outside, lapped cars stay down); `stepCaution` rolls it to a 3-2-1 and the green (`green` with `restart: true`), and Gas timing gives the launch as at the start. No lane choice. Constants are `CAUTION` in `tuning.ts`.
- Difficulty is `rookie`, `pro` or `legend`. Legend: AI blocks more, holds grudges (`car.grudge`) after you hit it, tires fall off (`gripFor`), heavy damage ends your race.
- Corners: each lane has a corner speed limit (`cornerLimit`, `LINE` in tuning.ts); the bottom is shorter. AI lifts to it; the player has to brake or lift, or goes loose (`race.loose`) and slides up a lane; in the top lane it hits the wall instead (`wall` event, speed and damage). `inCorner` and `distanceToCorner` are in `track.ts`.
- Contact and damage: `race.player.damage` (0–100) builds from side contact and dumps (hitting the car ahead too fast), slows the car on Pro/Legend and can end the race on Legend (`player.out`). Constants are `DAMAGE` in `tuning.ts`.
- `startingGrid(entries, seed)` in `grid.ts` orders the grid from team rating and stars plus a seeded spread (no qualifying). Side by side on the grid, the better starting spot counts as ahead in `position` and `runningOrder`.
- Tracks have a `kind` (short, intermediate, superspeedway) and a `draft` strength that scales the draft bonus: packs only on superspeedways. They also carry `corner` (corner limit scale), `aiCorner`, `topSpeed` (a cap for every car, used on superspeedways), `tireWear`, `mph`, `miles`, `banking` and `scenery`. The eight tracks are in `src/data/tracks.ts` (quick race offers `QUICK_RACE_TRACKS`, one of each kind); Lone Pine is the prototype oval, where the balance targets were set. `src/data/tour.ts` has the first career series: the 11-race schedule, teams with facility levels, and which roster drivers race in it. `src/career/season.ts` is the season: `newSeason`, `addResult` (immutable), `standings`, `champion`, and `raceResult(race)` (car numbers in running order at the flag, plus who led a lap from `race.stats.leaders`). Points are `POINTS` there, mirrored in TUNING.md. `src/career/facilities.ts` prices each shop level (`upgradeCost`, `upgrade`) and turns the team's levels into the player's `CarSetup` (`carSetup`; `config.car` in `createRace`: speed, tire wear, draft, damage; level 5 is the neutral car quick races use) and a purse multiplier (`purseScale`, passed to `earningsFor`). A `Shop` tracks levels, wear and when each shop was last upgraded: `upgradeShop` and `seasonUpkeep` (`UPKEEP`). `src/career/driver.ts` has the player's seven star ratings (three track types, drafting, tire saving, racecraft, restarts) with progress bars: `raceGrowth(race)` reads the finish and `race.stats` (`passes`, `contacts`, `draftSeconds`, `restartGains`), `applyGrowth`, `endSeason` (bad season, age), and `driverSetup` for the car (grip, draft, tire wear, damage, launch window). `combineSetups` multiplies the team's and the driver's setups. `src/career/crew-chief.ts`: a seeded market of four chiefs each season (`crewChiefMarket`), `boostedRatings` (specialty boost), `chiefGrowth` (faster progress), `chiefSetup` (a little speed), `salaryFor` and `chiefTip`. `src/career/sponsor.ts`: a `SponsorDeal` pays per race plus a bonus for the race's goal (`raceGoal`, seeded by career and round: a finish a step better than expected, lead a lap, no contact, or a number of passes; `goalMet`, `goalText`, `sponsorPay`). `sponsorOffers(seed, year, appeal)` draws from `SPONSOR_POOL`. `src/career/fans.ts`: fans and rep after each race (`afterRace`, from the finish and `race.stats.contacts`, `hits`, `wrecked`), rivals (wreck a car or hit it 3 times; they last 4 races) passed to the sim as `rivals` (`car.rival`: holds a grudge all race, a little more pace), and sponsor `appeal`.

## The rest of the game
- `src/game/loop.ts`: the fixed-timestep loop. Each frame runs a whole number of sim ticks (at most 5) and gives the renderer `alpha` to draw between the last two.
- `src/audio/`: placeholder sound and haptics. `cues.ts` is the pure part (spotter calls, radio lines, vibration patterns, engine tone) and is unit tested; `audio.ts` plays it with Web Audio and the browser's speech voice. Starts on the first tap.
- `race.stats` has what the results screen shows: laps led, passes (spots gained under green), best lap, contacts and cautions. `src/data/purse.ts` turns a finish into prize money (a placeholder until the career sets each series' purse).
- `src/data/race-length.ts`: Short, Medium and Long (5, 10, 15 minutes) turned into laps from each track's `lapSeconds`.
- `src/game/settings.ts`: the small save layer. Settings (difficulty, field size, track, race length, sound, vibration, left-handed, reduced motion, color-blind spotter, tutorial done) live in localStorage under `thechase.settings.v1` and are validated field by field on load. The page gets `lefty`, `calm` and `cb` classes; the renderer gets `setOptions`.
- `src/career/career.ts` ties the career together as plain data (`Career`: season, driver, shop, money, crew chief, sponsor, fans, history): `newCareer`, `raceSetup` (the next race's grid, car setup, rivals and sponsor goal), `finishRace` (points, prize, sponsor pay, chief salary, ratings, fans; returns a `RaceReport`) and `closeSeason` (upkeep, aging, next year). `src/game/career-save.ts` saves it under `thechase.career.v1` with `CAREER_VERSION`; bump it and add a step to `MIGRATIONS` when the shape changes.
- `src/game/saved-race.ts`: the race in progress, saved under `thechase.race.v1` on pause and every lap (the sim state is plain data, track saved by id), cleared at the finish or on Quit. The game loads it at startup and shows it paused.
- `src/game/game.ts`: the race screen (menu, countdown, race, results), input, HUD updates. The menu picks the track, race length (5, 10 or 15 minutes), field (10, 20 or 40 cars) and difficulty; `?cam=close|mid|far` or the C key switch camera distance.
- `src/render/renderer.ts`: the pseudo-3D renderer and minimap. Reads sim state, interpolates car positions, keeps its own camera smoothing.
- `src/render/cars.ts`: the car art (bold ink outline, flat sponsor paint). Each car is painted once per livery and viewing angle into a cached sprite and scaled to its projected width; cars off to the side or in turns get a side-view frame with the door number. Art colors live in `SCENE` in `palette.ts`.
- `src/data/roster.ts`: the fictional drivers and sponsors (colors, bumper mark, number, star rating, style). The renderer draws each car's rear livery and name tags from it.
- **Web app:** `vite-plugin-pwa` in `vite.config.ts` builds the manifest (full screen, landscape) and an offline service worker. Icons are drawn by `node tools/make-icons.cjs` into `public/icons/`. Vercel hosts it (`vercel.json`).
- `src/ui/tutorial.ts`: the first-run tutorial race. A pure step machine (gas, brake, draft, bump, lanes, go) that reads the race; the game shows its tip top middle (`#tip`).
- `src/ui/tokens.ts`: **the visual system.** Colors, fonts (Jersey 10 for display, system UI for body), type scale, spacing, radii, touch minimum. CSS reads them as `--color-*`, `--text-*`, `--space-*` custom properties; canvas code imports them. A test fails if the CSS uses a raw hex color or an undefined token.
- `src/ui/`: also callout text for sim events and the race-screen CSS. HUD layout: position, lap and the running order board (`board.ts`) top left, minimap top right with the pause button to its left (Escape or P; the race also pauses when the page is hidden), lanes and the draft cue bottom left (the cue shows the yellow flag under caution), the speedometer bottom middle (`speedo.ts`: a mark at the turn ahead's speed for your lane, yellow then red when you're over it), Brake, Gas, car damage and tires bottom right (keys: Space gas, Shift or S brake, arrows change lanes).

## How the prototype works (quick map)
- **Track:** a stadium oval. A car's position is `s`, its distance along the centerline (it keeps increasing, no wrap), plus a `lane` (a float from 0 to 2). `pos(s, offset)` gives top-down x/y for the minimap.
- **Physics:** each car moves toward a target speed (base × pace × push/draft/bump multipliers; the game has since dropped the slingshot and added Gas/Brake and corner limits). Cars in the same lane can't overlap; the trailing car is clamped to `CL + 0.4` behind.
- **Player lane change:** blocked or contact only if a car overlaps door to door (−7 to +9 units). (The prototype's full draft meter turned a lane change into a slingshot; the game doesn't have one.)
- **AI:** each car has a preferred lane. It changes lanes to pass when it's stuck behind a slower car, and moves over when you've been on its bumper long enough (0.6 s Rookie, 1.6 s Pro).
- **Renderer:** classic pseudo-3D. 200 road segments, each with a curve value, and the x offset accumulates per segment. Cars are projected boxes (body, deck, cabin, roof number), drawn far to near. Cars just behind the player draw see-through.
- **Harness:** `tools/sim-harness.js` strips the DOM, runs the prototype's own `update()` with a bot driver, and prints win rates.
