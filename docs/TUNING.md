# Tuning

The balance numbers, what they were measured with and the targets. The race's own constants live in `src/chase/tuning.ts` (`CHASE`); the career's in each `src/career/` file.

## Balance check

`tests/balance.test.ts` runs the test driver (the AI in your car at `TEST_DRIVER_SKILL` 0.985, `src/chase/plan.ts`) through 5 laps of Sunflower from 7th of 10 on fixed seeds (1000 and up), on each difficulty. The test driver isn't a person: it drives the racing line a little under the limit and never makes a mistake, so its win rate isn't a player's. The test checks that each difficulty is harder than the one below, that Rookie can be won from mid-pack (15% or more, average P4 or better) and that Legend is hard (average P6 or worse). `npm test` runs 40 races each; `npm run balance` prints the table over 300 (`BALANCE_RACES`).

300 races each (seeds 1000–1299), before and after the harder first lap and drivers cracking under pressure (Dec 27, below). The test driver doesn't race the first lap harder itself, so it stays the same yardstick (when it did, it won 78.7% on Rookie):

| | Wins, Dec 18 | Wins, Dec 27 | Average finish, Dec 18 | Average finish, Dec 27 |
|---|---|---|---|---|
| Rookie | 38.7% | 33.7% | P2.66 | P2.98 |
| Pro | 1.7% | 1.7% | P5.45 | P5.96 |
| Legend | 0% | 0% | P7.71 | P8.32 |

Win-rate targets for a person on each difficulty aren't set for this race yet: the live race log (`GET /api/chase?op=pace`, docs/ONLINE.md) is where to measure them.

## Race length

The player picks minutes, not laps (`src/data/race-length.ts`): laps = minutes × 60 ÷ the track's lap time (`chaseLapSeconds`, a lone car's lap in the chase race), at least 3, 6 on a road course and 8 on a superspeedway (`minLaps`, Dec 16: a 5-lap pack race was over the moment you lost the draft). A road course's floor is about 4.5 minutes of laps, at most 6 (`ROAD_MIN_SECONDS` 270): Seneca Hollow keeps 6, Hill Country (a 74 s lap since its retrace) runs 4, 5 and 8 laps, so Short and Medium still differ. Short, Medium and Long are 3, 6 and 10 minutes (Nolan, Dec 16: 13 laps of Sunflower in the Truck took 6.5 minutes, too long; they were 5, 10 and 15). The live race log agrees with the estimate: Short races at the old 5 minutes ran 260 to 313 s of green on every track.

| Laps, Short / Medium / Long | Regional car (power 0.84) | Premier car |
|---|---|---|
| State Line Motor Speedway | 19.9 s, 9 / 18 / 30 | 17.9 s, 10 / 20 / 34 |
| Sunflower Speedway | 27.0 s, 7 / 13 / 22 | 23.2 s, 8 / 15 / 26 |
| Sand Coast International Speedway | 37.2 s, 5 / 10 / 16 | 31.2 s, 6 / 12 / 19 |
| Yellowhammer Superspeedway | 39.2 s, 5 / 9 / 15 | 32.9 s, 5 / 11 / 18 |
| Peach State Motor Speedway | 31.9 s, 6 / 11 / 19 | 26.8 s, 7 / 13 / 22 |
| Queen City Motor Speedway | 26.4 s, 7 / 14 / 23 | 22.6 s, 8 / 16 / 27 |
| Neon Valley Speedway | 26.7 s, 7 / 13 / 22 | 23.0 s, 8 / 16 / 26 |
| South Beach Speedway | 27.2 s, 7 / 13 / 22 | 23.4 s, 8 / 15 / 26 |
| Windy City Speedway | 26.8 s, 7 / 13 / 22 | 23.0 s, 8 / 16 / 26 |
| Music City Raceway | 24.9 s, 7 / 14 / 24 | 21.5 s, 8 / 17 / 28 |
| Great Lakes International Speedway | 32.8 s, 5 / 11 / 18 | 27.5 s, 7 / 13 / 22 |
| Valley of the Sun Raceway | 20.8 s, 9 / 17 / 29 | 18.0 s, 10 / 20 / 33 |
| Palmetto Raceway | 24.7 s, 7 / 15 / 24 | 21.0 s, 9 / 17 / 29 |
| First State Speedway | 20.7 s, 9 / 17 / 29 | 17.9 s, 10 / 20 / 34 |
| Tri-Peaks Raceway | 33.9 s, 5 / 11 / 18 | 28.7 s, 6 / 13 / 21 |
| Crossroads Motor Speedway | 35.0 s, 5 / 10 / 17 | 30.1 s, 6 / 12 / 20 |
| Blue Ridge Speedway | 21.5 s, 8 / 17 / 28 | 19.3 s, 9 / 19 / 31 |
| Moonshine Hill Speedway | 22.6 s, 8 / 16 / 27 | 20.3 s, 9 / 18 / 30 |
| The Handle | 25.2 s, 7 / 14 / 24 | 21.8 s, 8 / 17 / 28 |
| Granite State Speedway | 26.0 s, 7 / 14 / 23 | 23.2 s, 8 / 15 / 26 |
| Seneca Hollow (road course) | 48.4 s, 4 / 7 / 12 | 45.5 s, 4 / 8 / 13 |
## Tight or loose (Legend career, Dec 18)

`BALANCE` in `src/career/balance.ts`, `CHASE.balance` in `src/chase/tuning.ts`. It replaced the Dec 14 setup number (a hidden 0 to 500 number; Nolan: his rating of 100 shrank the crew's range to 2 numbers, so the setup was always perfect, and the only feedback came after the race). The setup is a knob from -8 (tighter) to +8 (looser). Each track's ideal per series is fixed for the career, -5 to 5 (`base`), and the weekend's weather moves it up to 2 rounds (`weather`: hot is tighter). The crew's guess is off by up to round(3 - 2 × quality) rounds (`errWorst` 3, `errBest` 1), quality 0 to 1 from the chief's stars (0.5), a specialty that matches (0.2), the team's shops (0.15) and your rating there (0.15); the best crew is right on about a third of the time. A chief under 3 stars (`weatherStars`) doesn't allow for the weather. The radio's read: rating 60 for words (`readFair`), 85 for the rounds (`readSharp`), and a 4-star chief adds a step (`readChief`). Under each caution you change it up to 2 rounds; each AI crew comes a round closer.

A miss of m rounds costs `grip` 0.12 and `speed` 0.03 × (m / `reach` 8)^2: 1 round 0.19% grip, 2 rounds 0.75%, 4 rounds 3%. Your car also feels it: tight takes `tight` 0.06 a round off how hard it turns in the turns, loose takes `loose` 0.015 a round off the rear's bite on the gas from mid-turn out.

A lone lap with the playtest critic's braking thumb (`NAIVE=1 NAIVE_BALANCE=m NAIVE_STYLES=brake`, Legend, Premier power), Sunflower, Cedar Hollow, Red Mesa and Blue Ridge, summed (on the ideal: 81.86 s):

| Miss | Sum of four laps | Cost |
| --- | --- | --- |
| 2 tight | 82.12 | +0.26 s |
| 4 tight | 83.99 | +2.13 s |
| 2 loose | 82.50 | +0.64 s |
| 4 loose | 84.00 | +2.14 s |

Tried first: tight 0.025 and loose 0.035 a round made 2 tight free (+0.06 s) and 2 loose cost +0.73 s and wrecks; 0.045 and 0.02 still left 2 tight at +0.06 s.

The test driver from 13th of 20, Legend, 6 races a track (`TUNE_RACES=6 npx vitest run tools/setup-check/tune`, grip and speed only, the AI's misses from `aiBalance`): Sunflower none P11.5, on the ideal P12.5, 1 off P11.8, 2 off P14.0, 3 off P16.2, 4 off P17.8; Millbrook none P16.0, 0 P14.8, 1 P15.7, 2 P16.5, 3 P16.5, 4 P18.5. AI cars' average finish by miss: 0 P9.8, 1 P10.4, 2 or more P10.6.
## Fans, rep and rivals

`FANS` in `src/career/fans.ts`. A career starts with 500 fans and 60 rep (0 to 100). Fans per race: 600 for a win, 250 for a top 5, 120 for a top 10, 40 otherwise; +25% for a race with no contact and −150 for each car wrecked. There is no fan zone shop any more (Nolan, 2026-12-09): fans come from results, streaks and interviews. Rep: +3 for a clean race, −8 per car wrecked, −1 per contact past the second.

A car you wreck (hit it into a spin) or hit three times in a race becomes a rival for 4 races; another incident restarts the count. In the race (`rivals` in the plan, `runFor` in `src/chase/plan.ts`) a rival drives the `aggressive` style, and one that fired back in the press (`heated`) races `INTERVIEW.heatStars` (0.3) stars better.

Streaks (`STREAK`, `FanState.streak`; Nolan, 2026-12-09: momentum moves the fans, it isn't a morale stat). A top 10 adds one to a hot streak; a race where yours ended or you wrecked a car adds one to a wreck run; anything else resets it. From 3 top 10s in a row a race's fans get +25% per race of the streak (3rd +25%, 4th +50%, up to +100%). From 2 wrecks in a row each race costs 150 more fans per race of the run (2nd −150, 3rd −300, up to −600). Home shows "Hot streak 4" or "Wreck run 2" on the fans box.

Post-race interviews (`src/career/interview.ts`, Retro Bowl's press conference): after a new rival, a race you didn't finish, a win, a wreck run, a hot streak reaching 3 (then every 5th), a charge of 10 or more spots into the top 10, or beating a rival, one question with three answers. Answers move fans −50 to +300 and rep −4 to +4; rival answers end the feud or keep it going 2 races longer (`INTERVIEW.heatRaces`). Quiet races get none; the back arrow is "no comment".

Sponsor appeal (0 to 1): 0.5 × fans (full at 100,000) + 0.2 × rep + 0.3 × stars (0.5 to 5).
## Season points

`src/career/season.ts`. 40 for a win, 35 for second, then one less each spot down to 1 for 36th (NASCAR's table); 37th and back get 1 too. Leading at least one lap is worth 1 more. Ties in the standings go to wins, then top fives, then best finish. A driver knocked out on Legend is scored last.
## Facilities

`FACILITY` and `UPGRADE_COST` in `src/career/facilities.ts`. Level 5 is a neutral car (quick races); each level away from 5 changes the player's car by:

| Shop | Effect per level | Level 1 | Level 10 |
|---|---|---|---|
| Engine | top speed +0.15% | −0.6% | +0.75% |
| Chassis | grip +0.2% | −0.8% | +1% |
| Body | damage taken −6% | +24% | −30% |

Buying a level costs 20 CC (level 2), 30, 45, 65, 90, 120, 160, 210, then 270 CC for level 10.

**AI team cars** (Dec 8, Nolan): AI cars get pace from their team's shops too, `TEAM_CAR.perLevel` 0.15% per level of team rating (the shops' average), measured from the average team of the field's five best drivers, so the front of the field runs as before. A series' best and worst teams are about 4 levels apart: 0.6% pace. Career races build each AI car by your car's rules (`aiCareerCar`: its team's shops, a chief at its team's level, the team's strength and its driver's rating; Nolan, Dec 18).

Upkeep (`UPKEEP`): at the end of each season every shop gains 0.35 wear, plus another 0.35 if it hasn't been upgraded in 2 or more seasons. A full point of wear drops the shop a level (never below 1); upgrading clears the shop's wear. A shop nobody touches loses its first level after season 2, then about one every season and a half.

## Driver ratings

`DRIVER` in `src/career/driver.ts`. Ratings run 0 to 100 (Nolan, Dec 9) and set the stars, rounded down to the half star: 70 is 3 stars and each star is 12 points, so 52 is 1.5, 82 is 4 and 94 and up is 5 (`starsOf`). A new driver is 19 at 52 in every rating; 64 (2.5 stars) is the neutral car. The car effect is continuous, per 12 points away from 64:

| Rating | Effect per star |
|---|---|
| Track type (short, intermediate, superspeedway) | grip +0.3% (and the grid spot) |
| Racecraft | damage taken −5% |
| Drafting, Restarts | count toward your stars |

Growth: one unit of progress is half a star, 6 points. A race can't lift a rating past its difficulty's cap (`DRIVER.cap`: Rookie 75, Pro 90, Legend 100), and an easier race never pulls a higher rating down. From 90 up, gains come at 60% of the pace, shrinking to 10% at 100 (`slowFrom`, `slowStart`, `slowest`), so a Legend win at 90 is worth about 3 points and one at 97 about 1. A crew chief's boost is its stars × 0.2 in half stars at 12 points a star (a 5-star chief adds 12). Track type: win 1, top 3 0.7, top 5 0.5, top 10 0.3, top half 0.15. Drafting 0.2 per minute in the draft (0.5 a race at most). Racecraft 0.04 per pass (0.4 at most) less 0.05 per contact, down to −0.2. Restarts 0.15 per spot gained in the 10 s after a restart (0.5 at most). A season averaging in the back 40% of the field takes 0.6 (3.6 points) off each track-type rating. From age 35 the best rating drops 6 points each season, from 40 twice.

### Skill (outside the career)

`SKILL` in `src/skill/skill.ts`. Per race, per area it can judge, a score 1 to 100, capped by difficulty (Rookie 75, Pro 90, Legend 100). Track type: 70% pace, 30% finish. Pace is 75 at the field's best green lap and 10 points per 1% faster or slower (your lap × your car's speed setup, so upgrades don't count). Finish: 100 for a win down to 0 for last. Racecraft: 60 + 8 per pass a minute (1 on superspeedways, at most 30) − 12 per contact − 20 per car wrecked. Drafting (not on short tracks): 40 + 100 × share of the race in the draft. Restarts (with cautions): 60 + 10 per spot gained per restart. Each area is the plain average of its first 5 races, then each race counts a fifth. A race on a difficulty capped below an area's rating leaves it alone.

## Crew chiefs

`CREW_CHIEF` in `src/career/crew-chief.ts`. Four chiefs are on the market each season, 1 star up to the best on offer (3.5 at first). A chief adds 0.04% car speed per star (0.5% more at a track of their specialty type), works the car setup (Car setup), adds 20% of their stars (to the nearest half star) to the driver's rating in their specialty, and makes progress there grow 15% faster per star. Salary is 8 CC × stars² × the series' `pay` a season (Nolan, Dec 18: much dearer, and paid in full when you hire, mid-season too): 8 CC at 1 star, 72 at 3, 200 at 5 in the regional tour, 800 at 5 in the Premier Series. Hiring needs the whole season's salary in the bank (`hireChief`); there's no salary race by race. Each new season's salary is paid when it starts, at the new series' rate (`closeSeason`, `SeasonReport.chiefPaid`); if the money isn't there the chief leaves (`chiefLeft`) and the free half-star chief is back.

## Sponsors

`SPONSOR` in `src/career/sponsor.ts`. A career starts with no sponsor. Sponsors pay only for goals, and only when the goal is met: there is no money per race. Offers set the Regular goal's pay from 4 to 16 CC in the regional tour (times the series' `pay`), by appeal (0 to 1) with a ±15% spread, for 1 to 3 seasons; three offers each off-season. The same spread sets the sponsor's `level` (0 to 1): Small below 0.34, Mid-size below 0.67, then Big.

Before each race the driver picks a goal on Deals (it stays picked; Regular to start). Every goal is a finish, worked out from the starting spot (the expected finish):

- **Easy:** 3 spots worse than the start, but never worse than 75% of the field (`easyFloor`; from 24th of 24 Easy was 24th or better, free money); pays 0.4 × the Regular pay.
- **Regular:** 75% of the start, at least one spot better than Easy; pays the Regular pay.
- **Hard:** 45% of the start, at least one spot better than Regular; pays 2 × the Regular pay.

A Big sponsor (level 1) moves Easy up 3 spots and Regular and Hard up 2 (in between, in proportion). Targets stay inside the field and stop at a win. Knocked out of the race, no goal counts. Pay rounds to whole CC, at least 1.
## Starting grid

No qualifying (`GRID` in `src/sim/grid.ts`): score = 0.45 × team + 0.55 × stars (each scaled 0–1) + 0.35 × a seeded random number from −0.5 to 0.5, highest on pole. Over 500 seeds a 5-star driver on a level-9 team starts in the top two of four more than 90% of the time, and a 1-star rookie on a level-2 team almost never takes pole.

Form (Dec 16): in a career your grid stars move up to 1.25 either way with your last 3 finishes (a mid-field average is no change) (`CAREER.formRaces`, `formStars`), so a rookie who just ran 3rd doesn't start 24th of 24 again.

In a quick race the team ratings come from the roster's teams (`gridTeam`), and you take the picked driver's car and stars.

## AI drivers

Every AI driver has a star rating (0.5 to 5, half steps) and a style from the roster (`src/data/roster.ts`, `src/data/series.ts`). In the race (`aiEntry` in `src/chase/sim.ts`) stars set skill (`CHASE.skillPerStar`, how close to the limit it drives) and pace (`CHASE.pacePerStar`) around each difficulty's `CHASE.ai`; styles are `CHASE.styles` (boldness, the gap it leaves, how late it brakes, lap to lap wobble; blockers move over).

**Stars mean the same in every series** (Nolan, Dec 7): a 3-star driver is one of the best in the regional tour and near the back in the Premier Series. Rosters: regional tour 1.5–3 (mostly 2–2.5), Truck 2–4, National 2.5–4.5, Premier 3–5 (`drawDrivers` bands in `series.ts`, with ±0.4 jitter).

## Car classes

`CAR_CLASSES` in `src/data/car-class.ts`. Each series races its own class, and `classTrack` sets the track up for it. Nolan (Dec 8): lower series cars have less power and are easier to drive, and the Premier car is faster by a good margin.

| Class | Series | Power | mph shown |
|---|---|---|---|
| Stock car | Regional tour | ×0.84 | ×0.91 |
| Pickup | Truck Series | ×0.90 | ×0.97 |
| Stock car | National Series | ×0.95 | ×1.03 |
| Premier stock car | Premier Series | ×1 | ×1.08 |

- **Power** (`Track.power`): the race's speeds scale with it (`chaseTrack(track, power)`), and grip with it too (`CHASE.powerGrip`), so slower cars still lift on mid-size ovals. The Premier car is the reference (power 1).
- **Lap times:** `chaseLapSeconds(track, power)`, so a race length still takes the same minutes (fewer, slower laps; see Race length).

## Team contracts

`CONTRACTS` in `src/career/contracts.ts` (it replaced ride offers). Before each season the team board shows your series and the one above.

- **Team stars:** a team's average shop level against its series, 1.5 stars for the weakest up to 5 for the best, in half stars (the starter teams sit under the field at 1). Tiers: Powerhouse 4½ and up, Contender 3½, Midfield 2½, Backmarker below.
- **What a team wants:** driver stars on Nolan's scale for its series, from the back of the field to the front: regional 1 to 2.5, Truck 2.5 to 3.5, National 3 to 4, Premier 3.5 to 4.5. A team's bar runs across that range by its stars (1½ at the bottom, 5 at the top), plus 1 for an ordinary season.
- **What you bring:** your overall stars plus last season: 1 × the points finish (1 for the title), 0.2 a win (at most 1), 0.5 × sponsor appeal, and 0.75 more for a title (`title`, Dec 16: a 7-win champion only drew the two worst Truck teams). Last season counts in full in your series, 0.6 for the series above (0.5 until Dec 16), 0.15 two up and nothing three up, so skipping a series takes the stars for it. Teams in a higher series only call after a top-half points finish.
- **Makes and camps (Nolan, 2026-12-18):** you drive for your team's make. What you bring gets +0.5 stars with your own organization's teams (your team, the big team it develops drivers for, and its other development teams), nothing extra with other teams of your make and −0.75 with a team of another make (`tieStars`), so switching takes most of a star more than staying. Bot careers (`npm run balance:economy`, the bot starts on a starter team with no camp): Premier in season 5, 6 and 5, against 6, 6 and 5 on main; a first pass with +0.25 for any team of your make gave 5, 5 and 5. A camp team that you don't clear yet says "Develop to" the stars it wants. A team of another make pays half its salary and bonus (`switchPay`).
- A team you clear has an open seat 85% of the time for your make, 60% for another make and always in your own organization (`tieSeat`; seeded by career, year and team); your own team always does.
- **A new career:** you pick a manufacturer on the New career screen, then that make's tour teams up to 2 stars want you, plus the make's weakest team (`rookieStars`, `rookieBoard(seed, make)`), so each make has a way in; the bigger tour teams want a proven driver. The first deal's length comes from the team's tier like any other.
- **Contracts:** Powerhouse and Contender 2 to 3 seasons, Midfield and Backmarker 1 to 2. Mid-contract only a team 1 star better than yours, or one a series up, can buy you out.
- **Pay (Nolan, 2026-12-08):** regional teams only offer the seat: no salary, no bonus. Above it a team pays a **salary** of 6 CC × its stars × the series' pay at the start of each season of the deal (a 3-star Truck team 29 CC, a 5-star Premier team 120 CC), plus a one-time **signing bonus** of 4 CC × its stars × the series' pay, half that to re-sign. Deals signed before save version 8 pay no salary.

The team's shop comes with the seat; the shop you leave stays with that team. You get 60% of what your upgrades cost back when you leave (`CAREER.buyout` in career.ts: the levels you bought over the team's own levels, at `UPGRADE_COST`), so a season's upgrades aren't wasted on a move (Dec 16, the playtest critic). Rivals clear when you change series.

**Target (Phase 4 exit check):** a bot career on Pro reaches the Premier Series in 6 to 10 seasons. The bot drives Short races, signs with the strongest team that wants it (highest series first) and buys the cheapest level it can.

Measured with `npm run balance:economy` (3 careers):
- Ride offers (before contracts): Premier in season 7, 8 and 7.
- Contracts, first pass (season worth plus a series bonus, the same on both sides): season 5, 5 and 5, with one Truck to Premier jump. Too easy: a P14 regional season got a Truck seat.
- Contracts, star scale per series, a season counting 0.75 one series up: season 6, 6 and 5.
- As above, 0.6 one series up, par 1: season 6, 7 and 6.
- On main after "Stars mean the same in every series" (#77), same constants: season 6, 6 and 5. The bot now places 7th to 11th in its first regional season, so it climbs sooner.
- 0.5 one series up, 0.15 two up, top-half rule: season 6, 6 and 5. The top-half rule didn't bind for the bot: each move came after a top-half season. The climb is set by how fast the driver's stars grow; at the low edge of the target, so the next economy pass should look at driver growth rather than contracts.
- With the test driver in the 3D race (Dec 18, same rules): season 7, 9 and not within 10 (see Economy).

## Owner goals (Dec 9)

`OWNER` in `src/career/owner.ts` (Nolan approved owner expectations, 2026-12-09). Each season your team's owner sets a points finish to reach, fixed when the season starts from the team's stars and the field size.

- **Goal:** the field size × a share that runs from 85% for a 1-star team to 15% for a 5-star team, rounded to the nearest of 3, 5, 10, 15, 20, 25, 30 or 35 (ties go to the easier one, always inside the field). The starter teams (1 star, 24 cars) ask for the top 20; a 3-star Premier team the top 20 of 40; a 5-star Premier team the top 5. With the Chase its order (`seasonRank`) counts.
- **Let go:** miss the goal 2 seasons in a row with the same team and it lets you go, even mid-contract: your row on the team board is locked ("Let you go") and any team can sign you as if your contract were up. If no team wants you, the weakest other team in your series offers one season. A new team starts with no misses; a met goal clears them.
- The goal reads the team's own shop levels, not the ones you bought (`baseFacilities` in career.ts), so upgrading doesn't raise the bar (Dec 16).
- Older saves without `career.owner` work the goal out from the team's own shop (`ownerOf`).

## The Chase

`chase` on the Truck, National and Premier series (Nolan, 2026-12-16: "a chase format, playoff format just like NASCAR", in the top three series). It follows NASCAR's 2026 return to the Chase, scaled to our shorter seasons (the real Chase is the last 28% of the season in all three series). The regional tour has none: the points leader is champion.

| Series | Regular season | Chase drivers | Chase races | Seed step |
|---|---|---|---|---|
| Truck (14 races, 34 cars) | 10 | 10 | 4 | 2 |
| National (17 races, 38 cars) | 12 | 10 | 5 | 3 |
| Premier (20 races, 40 cars) | 14 | 16 | 6 | 3 |

- **Reset:** after the regular season the top drivers in points go to `CHASE_BASE` (2,000) plus their seed: the last seed 2,000, each place up one step, 2nd two steps over 3rd, 1st five steps over 2nd (`chaseSeed` in season.ts). With NASCAR's step of 5 that is its 2,100, 2,075, 2,065 ... 2,000; our steps are smaller because the Chase is shorter. Premier: 2,060, 2,045, 2,039, 2,036 ... 2,000.
- **Win points:** a win pays 55 in these three series all season (`CHASE_WIN_POINTS`; 40 in the regional tour), as NASCAR did in 2026 when wins stopped guaranteeing a spot. Every other place pays as before.
- **No eliminations, no locked spots:** the most points after the last race is champion. Ties go to more Chase wins, then the better seed.
- **Final order:** the Chase drivers first, in Chase order, then everyone else by points (`seasonRank`). From the first Chase race the owner goal reads this order too.

## Economy

Prize money is `WINNER_PURSE` and `LAP_LED_SHARE` in `src/data/purse.ts`: the regional tour's winner takes 15 CC whatever the field size, last place 12% of that, on a curve that pays the top spots most, plus a share of the winner's purse per lap led. Each series has a `pay` that scales its purse, sponsor offers, salaries and shop bills: regional 1, Truck 1.6, National 2.4, Premier 4. Quick races pay the regional tour's purse.

Shops above level 5 cost money to run, every race: `RUNNING_COST` in `facilities.ts` a race per shop at levels 6 to 10, times the series' `pay` (`shopBills`). The garage shows the bill and the results screen takes it out.

`npm run balance:economy` runs careers on Pro with the test driver in the 3D race (`ECONOMY_SKILL`, default 0.985): Short races, the cheapest shop level it can buy while keeping 25 CC and 5 races of bills, the best paying sponsor, and the strongest team that wants it. About 1.5 minutes a career for 6 seasons.

Dec 18, 3 careers, 10 seasons (CC; shop is the average of the three shops at season end):

| Career | Seasons in each series | Titles | Bank after 10 seasons | Shop in the Premier Series |
|---|---|---|---|---|
| 1 | Regional 3, Truck 2, National 1, Premier 4 (from season 7) | Truck, National | 206 | 9.7–10 |
| 2 | Regional 9, Truck 1 (never reached the Premier Series) | Regional | 113 | — |
| 3 | Regional 5, Truck 2, National 1, Premier 2 (from season 9) | National | 240 | 8.7–9 |

Season income runs about 40–110 CC in the regional tour, 170–370 in the Truck Series, 400–490 in the National Series and −30 to 360 in the Premier Series, where the shop bills eat most of it. In the Premier Series the test driver finished 2nd to 22nd in points with no title: the AI career cars and 3–5 star fields make it hard at the top. Reaching the Premier Series took 7 and 9 seasons (target 6 to 10), and one career stalled in the regional tour, where a test driver who never makes a mistake still finished 13th to 24th for six seasons on the starter team.

## The chase-view race (Dec 11)

The race is the 3D chase-view race in `src/chase/` (Nolan's pick, Dec 11). Its numbers live in `src/chase/tuning.ts`.

**Tracks** (Dec 11): each track drives its own outline (`shape` in tracks.ts: tri-ovals, quad-ovals, D-ovals, eggs, the paperclip, the triangle, the rectangle; a stadium oval of its straight and radius without one), scaled to its lap (`CHASE.lapBase` 300 m + `lapPerMile` 580 m a mile, clamped to the kind's range). Its turns are the lane game's (`turnsOf`: doglegs and long sweeps aren't turns), each with its own radius, so the AI brakes for the tight end of an egg and not the wide one. The kind's template (`TEMPLATES`) gives width, speed, draft and the grip at its reference radius and banking; grip falls with the tightest turn's radius (to the power 0.6, so a bigger turn of a kind is a little faster), moves `gripPerDegree` 1.2% per degree of banking, and stays between `gripFloor` 85% and `gripCeil` 140% of the template's.

| Kind | Straight / radius | Width | Top speed | Pull | Grip | Draft / push | Banking (turn / straight) | Lap range | Lap pace |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Short | 120 / 42 | 15 | 40 | 7.5 | 16 | 0.07 / 0 | 13 / 4 | 480 to 920 | 0.73 |
| Speedway | 330 / 80 | 17 | 52 | 6 | 25 | 0.10 / 0.01 | 18 / 5 | 820 to 1760 | 0.90 |
| Superspeedway | 520 / 135 | 18 | 56 | 4 | 34 | 0.17 / 0.05 | 27 / 9 | 1500 to 1950 | 0.99 |

**A stronger draft that carries** (Nolan, Dec 18: "if a car is in the lead it's hard to stay there because the guy behind you is getting a strong draft. And allow that draft to carry momentum ... the second I was out of it my car would just go back down to [its] speed rather than slowly losing it"). The template drafts went up (short 0.05 → 0.07, speedway 0.07 → 0.10, superspeedway 0.15 → 0.17, road 0.06 → 0.08; the table above has the new ones), so a car tucked in at a Premier intermediate tows about 5% over the leader's top speed (was about 3.4%). The draft reaches `CHASE.draftReach` 40 m off pack tracks (was 30; pack tracks keep 55), and when you pull out it fades at `draftFade` 1 a second (it dropped at 1.6 before). The momentum: on the gas, speed over your car's own top speed bleeds off at `carry` 0.4 of the drag that would pull it back, so the tow carries you down the straight. Lone laps don't change (the draft needs a car ahead). `TOW=1 npx vitest run tools/chase-probe/tow --silent=false` measures it: three equal Legend AI cars (the follower's best speed over the leader, lead changes) and how long a car keeps half of 5% extra speed alone.

| Half-life of 5% extra speed, alone on the gas | Before | After |
| --- | --- | --- |
| Neon Valley (1.5-mile) | 2.4 s | 4.7 s |
| Sand Coast (superspeedway) | 4.3 s | 10.3 s |
| Thunder Flats (superspeedway) | 4.6 s | 11.1 s |

Short and flat tracks lift for the turns before the tow runs out, so the half-life doesn't apply there. Career probe (`CAREER_PROBE`, Legend, the bot in a top team's car, after the AI career cars above): Premier average finish 7.4 → 6.9 (wins 2 → 1 of 17), from 13th 10.2 → 9.8, lead changes 2.5 → 2.1 a race; National 5.3 → 7.1 (wins 3 → 2 of 14), from 13th 9.3 → 11.9, lead changes 2.4 → 2.6. Pack tracks (`tools/chase-probe/push`, 3 races, 40 cars): lead changes Sand Coast 6.3 → 5.7, Thunder Flats 5.0 → 9.0, Peach State 11.0 → 4.7; hard hits 3.3 → 7.0, 33 → 8.7, 8.7 → 5.7 (few races, noisy). The AI didn't use those runs to pass on its own; racing for position below does.

**Racing for position** (Nolan, Dec 18: "I want the AI to be more aggressive for position. They should fight more for position than for the line"; `CHASE.fight`, ovals that aren't pack tracks). Before, the AI started a pass anywhere it was closing at all, most of them mid-turn from 10 m back and out of the draft, and gave it up after 1.4 s: 95% of passes failed (the end gap was usually 8 to 20 m back). Now an AI driver following a car drops back to `hang` 6 m of room into each turn (from `hangFrom` 70 m before it), out of the dirty air, and gets a run off the turn in the draft. With the next turn at least `straight` 60 m off it pulls out once it is within `reach` 3 m of room (× 0.6 + 0.8 × boldness, plus a meter per m/s of closing) and closing at `closing` 0.4 m/s or more, or when it would have to lift for the car (`lift` 6 a second × boldness); elsewhere only a late lunge (`lunge` 2 m of room closing at `lungeClosing` 1.2 m/s), a spun car, or 1.5 s stuck behind with 3 m of room. A pass gets `time` 5 s, is dropped only once it has lost `lose` 2 m on the car after `give` 2.6 s, costs `offLine` 0.35 of the usual off-line speed, and a car alongside the car it is passing holds its ground instead of lifting. Tried and left out: bold drivers defending like blockers (`defend` at 0.8 or 0.5 boldness: fewer lead changes, 1.9 to 2.1, and more hits, 9 a race).

`FIGHT=6 npx vitest run tools/chase-probe/fight --silent=false` (20 Legend AI cars of 3 to 5 stars in a seeded grid order, 10 laps, six ovals: Sunflower, Neon Valley, Music City, Red Mesa, First State, Millbrook):

| Per race | Before | After |
| --- | --- | --- |
| Passes started | 501 | 140 |
| Passes that stick | 5% | 47% |
| Lead changes | 1.8 | 2.5 |
| Hard hits | 7.2 | 7.6 |
| Spins | 0.5 | 0.1 |
| Spots the five quickest cars gained | 0.0 | 0.6 |

Career probe (the bot in a top team's 5-star car, Legend, pack tracks skipped): Premier average finish 6.9 → 9.8 (wins 1 → 1 of 17), from 13th 9.8 → 13.3, lead changes 2.1 → 2.8 a race; National 7.1 → 6.9 (wins 2 → 3 of 14), from 13th 11.9 → 13.2, lead changes 2.6 → 2.4.

**The first lap** (Nolan, Dec 26; `CHASE.firstLap`, ovals that aren't pack tracks). His race log (Legend career, 7 races from 7th or worse): 7.1 spots gained on lap 1 and 2.1 over the rest of the race. The AI drove the first lap like any other: it hung back into the turns, lifted for the car ahead and gave up a spot door to door. Now, for `start` 0.8 of a lap after the green and `restart` 0.5 after a restart, fading over `fade` 0.4 of a lap, AI cars don't hang back, look for a pass `close` 50% nearer the car ahead, take a gap within `look` 4 m about `dive` 3 times a second (× 0.5 + boldness), lose less off the line, hold their ground door to door, and drivers bolder than `coverBold` 0.6 cover the side you come on.

That first version still gave up 4.1 spots on lap 1 (Nolan, Dec 27: "That's still a lot of gains in one lap"). About 90% of those passes were on the inside, for two reasons. With everyone at full gas the bottom lane is the short way round, about 9 m a turn for each lane, so while the field is bunched up `laneEven` 0.9 of a higher lane's extra distance is made up in top speed, for every car, yours too, as on the pack tracks. And AI cars in the pack jabbed at the brakes behind each other, losing 7 to 13 m/s each over the lap, so now they sit `bumper` 0.2 m off the car ahead and match its speed (`follow` 1 m/s of closing for each meter of room). Tried and left out: AI cars running the bottom lane on lap 1 (no change), staying in the gas without matching speeds (no change), `bumper` 0.6 (2.0 to 2.6 spots).

**Pressure** (Nolan, Dec 26: "Stay on someone's bumper and they may miss a corner or spin"; `CHASE.pressure`, everywhere but the pack tracks). 8 of his 10 logged races had no caution, so he rarely got to use the tighter and looser changes. A car within `near` 5 m of an AI driver's bumper and `wideOf` 2.6 m across puts him under pressure, yours or another AI car. After `from` 3 s he may miss the next corner, up to `chance` 20% a turn at `full` 10 s (on two-turn tracks; shared out over more turns, × `road` 0.4 on a road course), × his share: `perStar` 25% less for each star over 3 and more for each under, and by style (`styles`: clean 0.8, blocker 0.9, aggressive 1.1, rookie 1.7). A mistake smokes the tires, runs him `wide` 3.5 m off his line (down off the wall where the groove is up there) and `cost` 7% slower for `time` 1.6 s. `spin` 10% of them are spins (not on Rookie, and fewer in fields over 24 cars), which bring out the caution. Nobody cracks in the first `calm` 12 s of a green.

With it, any AI car closing too fast on a slower one gets on the brakes in time, mid-pass too: most hard hits were a passing car running into the back of the next one at full gas.

`FIRST=12 npx vitest run tools/chase-probe/first-lap --silent=false` (a modeled thumb that brakes for the turns, FIRST_STYLES=brake, eight ovals, 7 laps, regional power, 24 cars, from 16th unless noted):

| Before → after | Spots gained, lap 1 | Spots gained, the rest | Mistakes a race | Hard hits a race | Cautions a race | Races with a caution | Wins |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Legend (96 races) | 6.9 → 1.9 | -2.5 → 2.2 | 0 → 5.1 | 10.3 → 7.8 | 0.24 → 0.81 | 22% → 54% | 3 → 3 |
| Legend from the pole (64) | -0.8 → -1.3 | -4.6 → -4.0 | 0 → 5.6 | 9.7 → 13.8 | 0.20 → 0.97 | 17% → 48% | 19 → 11 |
| Pro (64) | 7.6 → 3.0 | -0.8 → 3.8 | 0 → 5.8 | 9.7 → 5.6 | 0.28 → 0.69 | 23% → 45% | 6 → 7 |
| Rookie (48) | 8.8 → 5.8 | 1.6 → 4.6 | 0 → 5.0 | 7.3 → 2.9 | 0 → 0 | none | 18 → 16 |
| Premier, 40 cars, from 20th (32) | 5.6 → 0.4 | -8.2 → -3.1 | 0 → 10.4 | 36.6 → 29.2 | 0.28 → 0.81 | 28% → 47% | 0 → 0 |
| Road courses, 5 laps, the line thumb (24) | -3.7 → -2.8 | -4.3 → -5.0 | 0 → 3.0 | 14.3 → 15.6 | 0.58 → 0.83 | 33% → 54% | 0 → 0 |

**Track by track** (Nolan, Dec 27: "check which tracks need fixing still and adjust them one by one"). The table above is before this step. All 17 ovals measured with two thumbs (one brakes for the turns, one is flat out in the middle): ten still gave up 3 to 8 spots on lap 1. On the fast ones the AI took the green in two rows, then both rows moved up to the wall on the straights, so nearly nobody was left on the inside (1 to 5% of the cars ahead) and you drove up through the gap. `CHASE.firstLap.tracks` has a setting per track: `rows` is how firmly the two rows hold while the first lap lasts, the inside row at `rowAt` -0.35 of the half width or on its own line if that's lower, the outside row `rowGap` 2.7 m up from it; `look` is how close an AI car is before it dives for a gap (4 m elsewhere), since dives stacked up the cars behind at Crossroads and Granite State. Legend, 24 cars, regional power, from 16th, 14 races each before and 14 to 20 after:

| Before → after | Setting | Lap 1, brakes | Lap 1, flat out | Wins, flat out | Hard hits, brakes |
| --- | --- | --- | --- | --- | --- |
| Palmetto | rows 0.85 | 7.1 → 1.7 | 8.4 → 2.6 | 57% → 30% | 12.9 → 12.2 |
| Great Lakes | rows 1 | 7.5 → 3.0 | 7.5 → 3.1 | 43% → 14% | 8.1 → 5.3 |
| Crossroads | rows 1, look 2 | 7.7 → 1.8 | 7.4 → 2.6 | 36% → 10% | 8.8 → 6.5 |
| Tri-Peaks | rows 1 | 6.1 → 3.5 | 7.9 → 5.8 | 50% → 30% | 5.6 → 8.8 |
| First State | rows 1 | 4.4 → 1.9 | 5.1 → 2.0 | 0 → 0 | 5.2 → 4.6 |
| Sunflower | rows 1 | 4.0 → 0.4 | 3.3 → 1.1 | 0 → 0 | 6.1 → 6.0 |
| Queen City | rows 1 | 3.9 → 1.8 | 3.9 → 1.8 | 14% → 0 | 9.1 → 7.4 |
| Neon Valley | rows 1 | 2.7 → 1.8 | 5.4 → 4.2 | 43% → 10% | 13.6 → 11.3 |
| South Beach | rows 1 | 2.3 → -0.5 | 4.6 → 2.1 | 14% → 7% | 17.4 → 11.2 |
| Granite State | look 2 | 3.1 → 2.0 | 7.6 → 5.8 | 0 → 0 | 5.9 → 3.9 |

Left alone, lap 1 with the brakes and flat out: Windy City 2.4 and 4.1, State Line 1.5 and 4.0, The Handle 1.7 and 2.6, Valley of the Sun -0.9 and 1.4, Moonshine Hill -1.6 and 1.9, Blue Ridge -2.0 and 1.8, Music City -2.0 and -0.1. With 40 Premier cars, rows cut the hard hits on lap 1 at South Beach (60.7 → 12.5), Neon Valley (25.5 → 9.7) and Palmetto (24.6 → about 6), and left Tri-Peaks (20.5 → 21.4) and Queen City (5.3 → 6.5) about level; Queen City's over the whole race rose (19.8 → 25.6, 20 races). Tried and left out: AI cars carrying 3 to 10% more speed into the turns on lap 1 (pileups at Tri-Peaks with 40 cars, 21 → 42 hits), rows at Granite State (more hits, more spots given up). Still open: after lap 1 the thumbs go on gaining 6 to 10 spots over the race at Palmetto, Crossroads, Tri-Peaks and First State.

Pack tracks are unchanged (same results, race for race). Tried and left out before this step: more covering (no change), a harder first lap on road courses (more hits, 16.4 → 22 a race), 20% spins (1.1 cautions and 7.7 hits a race).

The fight probe (`FIGHT=6`, 20 Legend AI cars): lead changes 1.5 → 2.1 a race, passes 184 → 205, hard hits 8.9 → 5.5, spins 0.2 → 0.8, cautions 0.2 → 0.6.

**Real venues** (Nolan, Dec 16: "make them look and feel like the actual tracks"). Every oval's outline is built from its real venue's published straightaway lengths, turn radii and banking (`legs`, `eggLegs`, `threeTurns` in `src/data/track-shapes.ts`, the feet in comments in tracks.ts). Fixed on the way: Darlington's ends were swapped (turns 1 and 2 are the wide end), Pocono's straights were squashed to a third of their length by its turns, Phoenix's line is on the backstretch before the dogleg (since 2018), Talladega's is past the tri-oval toward turn 1 (`startAt`), and most tri-ovals and quad-ovals had the wrong proportions. Sunflower runs Kansas's tri-oval (`chaseShape`), each turn has its own banking (`banks`: Pocono 14/8/6°, Darlington 25/23°, Phoenix 11/9°, Bristol 28°, tri-ovals and straights their own), which the view rolls through and which moves grip `gripPerDegree` a degree against the track's banking (`bankGrip` in banking.ts; the racing line plans on it), and Michigan (1.12), Talladega (1.06), Pocono (1.04) and Darlington (0.94) have their width. The longest laps the speedway and short templates are sized to went up (1500 → 1760, 760 → 920) so Pocono and Indianapolis are as long as Daytona and New Hampshire is longer than Dover, as they are. Laps a race runs follow (`chaseLapSeconds`). `tools/track-check/sheet` draws every outline with its turns, radii and banking.

**Wall groove** (Nolan, Dec 16: "even in tracks like Miami where running the wall is usually the fast lane, the middle lane is actually the fastest"; `CHASE.wall`). He was right: a pair of hands flat out in one lane (`tools/track-check/hands`) was quickest in the middle on every intermediate, since the turns didn't bind there and the wall is the long way round. On tracks whose groove is the top lane in every turn (South Beach, Neon Valley, Windy City, Palmetto, State Line), the bottom of the turns is slick (`grip` 0.8 of the track's, `shortGrip` 0.92 at State Line, where you still brake) and the banking's grip is saved for the top (spread by the square of the way up, `pow` 2) to `gain` 1.1 more at the wall (`shortGain` 0.6); the AI's line stays within `band` 1.2 m of the top of its range, and the groove is drawn there.

| Hands flat out, best lap (s) | Bottom | Middle | Wall |
| --- | --- | --- | --- |
| South Beach before / after | 24.80 / 26.93 | **22.55** / 24.32 | 23.32 / **23.27** |
| Neon Valley before / after | 24.38 / 26.83 | **22.55** / 24.05 | 23.32 / **23.28** |
| Windy City before / after | 25.00 / 27.00 | **22.57** / 24.55 | 23.32 / **23.28** |
| Palmetto before / after | 21.93 / 23.58 | **21.05** / 21.90 | 21.77 / **21.72** |
| State Line before / after | 18.92 / 20.13 | 18.05 / 19.00 | **17.35** (7 wall hits) / **17.52** |

A lone Legend AI car on the line there: South Beach 23.27 s, Neon Valley and Windy City 23.1 to 23.3, Palmetto 21.70, State Line 18.15 (it was 17.50 at its best lane: about 0.6 s slower than a perfect run along the wall at Bristol now). With the field single file up top, it spreads less across the track (1.2 m mid-turn against 2.1) and lead changes hold (South Beach 4.0 a race, was 4.3); the bot from P13 (`tools/chase-probe`, Pro, 4 races) finished 8 to 15 at South Beach (was 7 to 16), 3 to 20 at Neon Valley with more damage (26 a race, was 0), 11 to 19 at State Line (was 6 to 9): passing on the wall tracks is harder, as it is at the real ones.

**Road courses** (Dec 11): the `road` template is 14 wide with no apron, top speed 50, pull 7, grip 19 (flat, the same in every turn), draft 0.08 (0.06 before Dec 18), and `CHASE.runoff` 7 m of grass each side before the barrier (grass has 55% grip and drags). Seneca Hollow is 2.45 mi, 1721 m; since Dec 16 it is traced from the real Watkins Glen 2.45-mile layout (OpenStreetMap): 12 arcs, radii 19.8 to 90 m, a lone car's lap 47.5 s (plan 47.0 s, skill 1) and 49.0 s at skill 0.945, no grass or wall (the old outline's lap was 44.7 s, so logged Seneca laps before Dec 16 aren't comparable). Hill Country (Dec 16, a Circuit of the Americas parody traced from the real turn positions, counterclockwise) is 3.41 mi, 2278 m, 20 arcs (11 lefts, 9 rights, like the real one), radii 21 to 55 m: a lone car's lap is 67.5 s (plan 66.7 s, skill 1) and 69.8 s at skill 0.945, no grass or wall.

**Hills** (Dec 16, Nolan: hills and elevation change; `CHASE.hills`, `src/chase/hills.ts`, heights in `src/data/elevation.ts`): the two road courses rise and fall with the real ground (SRTM 30 m survey along the real circuit), shrunk with the lap so the grades stay true, then drawn × `scale` 1.75 (a chase camera flattens hills; at 1.25 they barely showed) and felt × `feel` 0.7 of that (so the car feels about 1.25 × the real grades). As drawn, Hill Country climbs 23 m from the frontstretch to turn 1 (its high point), 18% at the steepest (13% felt); Seneca Hollow drops into the hollow at the Ninety and climbs 30 m through the esses to the Outer Loop, 15% at most (11% felt). `gravity` 9.8 m/s² × the felt grade slows a car up a climb and runs it on downhill; the tires' grip × `1 + v² × felt bend / gravity` (lighter over a crest, heavier in a dip), held between `loadMin` 0.55 and `loadMax` 1.3. The racing line plans with both (brakes later up a hill, earlier down one, slower over crests). The chase camera takes 45% of the grade, late (`HILL_CAM` in screen.ts), so a climb rises up in front of you. Road probe, 4 races (before, after): Seneca lone lap 47.48 → 47.68 s (plan 46.95 → 47.19), Hill Country 67.48 → 67.78 s (plan 66.68 → 66.85); no grass or wall hits in lone laps either way, and the 24-car races still run 1 to 3 lead changes and 5 to 9% side by side. Ovals have no hills.

**The road course driver** (Nolan, Dec 11: the AI didn't flow through the esses and was far too slow; `src/chase/line.ts`, `driveRoad`, `CHASE.road`). The AI drives a racing line worked out from the outline: the path inside the track's width (`edge` 1.7 m in from each side) that bends the least, solved coarse to fine. It uses all the road, straightens the esses and the bus stop into one flowing path and gives up one corner for the next. Speed along it is what the tires hold on the line's own curve, `cornerK` 0.98 of the speed at full grip, times the driver's skill; the driver looks down the road and brakes at `planBrake` 8 m/s² with pedals that ease on and off. Off the line a car loses `offLine` 4% of corner speed a meter. Race craft: nose to tail through the turns (0.8 m off the bumper on a straight for the draft, 1.6 m in a turn); a pass starts within `passRoom` 12 m of the car ahead on a straight with the next slow corner 70 to 420 m off, when the driver is closing or held up in the draft; it goes to the inside of that corner and brakes later (`diveBrake` 9.5), or round the outside only with a real run; a driver right on the bumper can lunge late; drivers with `bold` over 0.75 cover the inside (`defendMove` 2 m) with a car in their tracks. A pass is dropped when the other car wins the corner.

| Seneca Hollow, a lone car | Before | Racing line | No lift on the line (below) |
| --- | --- | --- | --- |
| Best Legend driver (skill 1.02) | | 46.9 s | 44.3 s |
| Perfect driver (skill 1) | 54.5 s | 47.3 s | 44.8 s |
| Pro 3-star (0.97) | about 56 s | 48.6 s | 45.6 s |
| Grass or wall | 0 | 0 | 0 |

**From the first logged race** (Nolan, Dec 11, Seneca Hollow, Legend, 39 cars: 18th to 1st, won by 13.3 s, best lap 44.30 against the field's best 46.63). The line's own plan is 44.19 s, so the AI was 2.7 s off its plan. The cause: a car drifting toward the grass lifted to 20% gas, and tracking out to the edge on corner exit is where the line goes, so every AI car lifted off every corner. Now a car only lifts for the grass when it is more than `breathe` 1.2 m off the line (passing, pushed wide). A lone car drives within 0.1 to 0.6 s of the plan with no grass; `lapOver` went from 1.08 to 1.03 to match. Sliding was not the gap: a lone car driven past the limit (skill 1.06 to 1.15, 3 to 20 s of slide a lap) laps 43.75 to 44.0, about what Nolan did with 14.8 s of slide. `RUN=/tmp/pace.json npx vitest run tools/road-probe/trace --silent=false` prints a logged run sector by sector against the plan and a lone AI car.

Races (`ROAD_RACES=4 npx vitest run tools/road-probe --silent=false`, 24 cars, 6 laps, a 4-star test driver). Pro before: from the pole 4th, 4th, 4th, 8th; from 13th 14th, 18th, 18th, 14th; from last 14th, 13th, 14th, 12th. Pro after: pole 3rd, 3rd, 3rd, 7th; 13th 17th, 21st, 11th, 13th; last 13th, 20th, 11th, 21st. Legend after: pole 4th, 5th, 3rd, 4th; 13th 19th, 16th, 16th, 14th; last 17th, 15th, 14th, 19th. The field gains 5 to 8 spots between them a lap, cars are side by side 6 to 11% of the time, under a second of grass a race, and first to last is about a third of a lap after 6 laps.

Race lengths count laps from `chaseLapSeconds`: a lone car's lap worked out from each turn's speed, braking at 7.5 and the engine's pull between turns. It is within 3% of a measured lap on every track (`lapPace` is no longer used). A road course's is its racing line's own lap times `road.lapOver` 1.03.

**Driving** (`CHASE`): brake 11 m/s², ramped in by the screen over 0.7 s from 15%. A car can turn 1.1× its grip limit by hand, the same as the AI (`overHands`; it was 1.3× until Dec 16, which let a driver who never braked win Pro). Past the limit it slides, and a slide scrubs speed (`scrub` 0.45, `slideScrub` 9 past 0.1 rad). A slide is caught at `slideHold` 0.2 rad, but on the gas the catch weakens (`slideGas` 0.8: at full gas only a fifth of it holds), so a car driven in too fast and kept on the gas can spin; lift or brake and it's caught. Dirty air costs 5% grip. Damage costs 0.12% grip (was 0.06%) and 0.12% speed a point. On Legend, 80 damage ends your race (`outAt`; you're scored last).

**Contact** (arcade, Nolan Dec 11): light contact costs nothing. A knock turns a car from impulse 0.9, a big hit from 2.4, and damage starts at a hard hit, 3.5 (4.5 on superspeedways), or a wall hit over 2.5 (`wallHard`, was 3.5). A wall hit costs speed once, by how hard it was (`wallCut` 6% a unit, at most 45%), and riding the wall costs 12% of your speed a second (`wallDrag`; it was 2.8% a tick, 82% a second, so a car on the wall couldn't drive off it). AI cars door to door with a car ahead of them back off the gas instead of leaning on it (`leanGap` 2.15 m), and an AI car stuck behind another for 1.5 s (`stuck`) looks for a pass anyway (off the pack tracks it gives a pass up by `CHASE.fight`'s rules since Dec 18, below; `passGive` 1.4 s before). A spin costs 8 damage and brings out the caution on Pro and Legend: 2.6 s to see it, then the field lines up double file in running order for a rolling 3-2-1 restart. The start and every restart roll at pace speed (`paceSpeed` 0.55 of top speed) with the front row placed so the green drops with the leader `greenShort` 15 m short of the start/finish line (Nolan, Dec 18: restarts went green 55 to 80 m past it); until the green your car rolls in line on its own, steering and pedals do nothing. Not on the leader's last lap. An AI car gets loose on its own about once every 230 s of green.

**AI** (`CHASE.ai`; raised Dec 11 after Nolan: he made a lot of mistakes and the field still couldn't catch him, even on Legend): skill (share of the perfect lap's corner speed) and pace by difficulty, plus 0.9% skill and 0.2% pace a star around 3 stars, capped at `skillCap` 1.02.

| Difficulty | Skill before | Skill now | Pace |
| --- | --- | --- | --- |
| Rookie | 0.915 | 0.935 | 0.985 |
| Pro | 0.945 | 0.98 (0.97 until Dec 16) | 0.995 |
| Legend | 0.965 | 1.0 (1.01 since Dec 16) | 1.0 |

Where the limit is (`LIMIT=1 npx vitest run tools/chase-probe/limit --silent=false`, a lone car by skill): laps get quicker up to about skill 1.02 and then the car slides and loses time on most ovals. At Sunflower the lap is 24.30 s at 0.945, 23.95 at 0.965, 23.55 at 0.99 and 23.23 at 1.02, so the old Legend 3-star gave away 0.7 s a lap to a driver at the limit and the new one about 0.2 s. Superspeedway laps don't depend on skill (flat out).

**From Nolan's logged races** (Dec 16: 26 races, Dec 11 to 15, `GET /api/chase?op=pace`). Truck Series on Legend, he won from the front at Millbrook, Sunflower, Queen City, Palmetto and The Handle with best laps 0.6 to 3.8% under the field's best. The traces show why: he is flat out (or nearly) through the turns in the middle of the track, while the AI dives to the bottom of its line and lifts. On short tracks the AI also used only `cornerK` 0.94 of the grip. Changes: the short template's `cornerK` 0.94 → 0.97, Legend skill 1.0 → 1.01 and `skillCap` 1.02 → 1.03 (at truck power a lone car is quickest at about 1.03 on every oval and slides from 1.04 on short tracks: `LIMIT=1 CHASE_POWER=0.9 npx vitest run tools/chase-probe/limit --silent=false`). Pace is unchanged: at truck power 0.5% more top speed doesn't move a lone lap (the turns set it).

| Truck power, lone car | Nolan's best | Legend 3★ / 4★ / 5★ before | After |
| --- | --- | --- | --- |
| Millbrook | 20.22 | 21.42 / 21.32 / 21.20 | 20.90 / 20.78 / 20.68 |
| Granite Falls | 23.92 | 24.73 / 24.62 / 24.50 | 24.20 / 24.10 / 24.00 |
| Sunflower | 24.68 | 25.23 / 25.10 / 24.97 | 25.08 / 24.95 / 24.83 |
| Queen City | 24.47 | 24.82 / 24.75 / 24.70 | 24.73 / 24.72 / 24.70 |
| Palmetto | 22.78 | 23.15 / 23.10 / 23.08 | 23.10 / 23.08 / 23.07 |
| The Handle | 23.15 | 23.60 / 23.57 / 23.55 | 23.57 / 23.55 / 23.53 |
| Music City | 23.08 | 23.28 / 23.18 / 23.12 | 23.17 / 23.12 / 23.10 |
| Red Mesa | 18.98 | 19.18 / 19.15 / 19.15 | 19.15 / 19.15 / 19.13 |
| South Beach | 24.82 | 25.42 / 25.28 / 25.17 | 25.27 / 25.15 / 25.03 |

In a race the field's best runs 0.1 to 0.4 s under the lone lap (the draft, a lap at the top of a driver's wobble). The intermediates' remaining gap is the line: the AI's least-bending line to the bottom leaves the middle lane's grip unused. Raising the line's floor to the quickest plan lap moved lone laps -0.34 to +0.13 s by track, so it isn't in; the track rebuild (lane grip per venue) is the place for it.

The test driver from 13th (`CHASE_RACES=4 CHASE_LEVEL=legend CHASE_POWER=0.9`, 24 cars, finishes) moved within noise: short tracks before Cedar Hollow 14, 14, 11, 13, Blue Ridge 14, 13, 15, 18, Millbrook 12, 17, 18, 22, Granite Falls 14, 22, 9, 17; after (short tracks' `cornerK` only) 11, 18, 17, 12; 14, 23, 11, 18; 20, 11, 12, 15; 15, 16, 16, 14. It drives with the AI's skill, so it moves with the field.

After the track rebuild (PR 142, same day) the lone-car limit still sits at about 1.02 to 1.03 (`LIMIT=1 CHASE_POWER=0.9`): 1.03 is quickest or within 0.13 s of it on every oval (Sunflower, Music City and Red Mesa peak at 1.02; short tracks slide from 1.04), and the wall-groove tracks are flat out at every skill. The rebuilt outlines changed lap lengths, so the logged laps above can't be compared with laps on them; check again once Nolan has raced the new tracks.

**Damage by difficulty** (`CHASE.hurt`, Dec 16; Nolan's Rookie quick races at The Handle reached 61, 66 and 100 damage in three to five laps, and he quit them): how much damage slows your car. Rookie 0 (only for show), Pro 0.6, Legend 1. AI cars take it in full.

**The oval driver's line** (Dec 11, from Nolan's logged race at The Handle on Legend: 22nd to 1st in three laps, won by 7.6 s, best lap 21.65 against the field's best 22.80, 94% of the lap flat out, no brake). The oval AI held one speed round each turn on a fixed wide-low-wide path. The least-bending line through the same width (`line.ts`, as on the road course) is 0.3 to 2.4 s a lap quicker on every oval that isn't a pack track, because it opens the turn up and keeps accelerating through the exit. Now those ovals drive it too (`CHASE.oval`: `line` on, `edge` 0.6 m off the wall-side limit, `planBrake` 7.5, `offLine` 1% of corner speed a meter, `lapOver` 1.03 for race lengths). A lane out from the line runs the same shape squeezed toward the wall. Superspeedways are unchanged (lanes and the draft). The player can also use the apron, which the AI's line doesn't: worth another 0.2 to 0.6 s on paper (`PLAN=1 npx vitest run tools/chase-probe/plan --silent=false`).

| Lone car, skill 1.02 | Before | After | The line's own lap |
| --- | --- | --- | --- |
| Cedar Hollow | 19.17 | 18.15 | 17.61 |
| Sunflower | 23.23 | 23.33 | 22.94 |
| Queen City | 23.23 | 22.75 | 22.36 |
| Neon Valley | 23.42 | 23.08 | 22.69 |
| South Beach | 23.45 | 23.53 | 23.14 |
| Windy City | 23.75 | 23.13 | 22.77 |
| Music City | 22.52 | 21.55 | 21.19 |
| Harbor Lights | 27.93 | 27.75 | 27.55 |
| Red Mesa | 19.60 | 18.07 | 17.72 |
| Palmetto | 22.37 | 21.20 | 20.84 |
| First State | 18.02 | 18.03 | 17.67 |
| Tri-Peaks | 30.17 | 28.88 | 28.55 |
| Crossroads | 32.17 | 30.17 | 29.76 |
| Blue Ridge | 21.05 | 19.67 | 19.04 |
| Millbrook | 22.30 | 20.57 | 19.98 |
| The Handle | 23.10 | 21.88 | 21.47 |
| Granite Falls | 25.35 | 23.60 | 22.97 |

No wall hits and no slides up to skill 1.02 on any of them (the lone car runs a seeded lane a little off the line, which is the gap to the line's own lap). Races after (Legend, 8 a track, the test driver at skill 0.985 from 13th of 24): finishes spread from 4th to 24th around the middle on every track, 0 to 3 cautions in the 8 races, little damage.

**Car setup and driving styles in the chase race** (Nolan, Dec 11: "spread the AI out a little more", "different drivers will be a little different driving styles"; `CHASE.setup`, `CHASE.styles`, `Template.high`, `setupGrip`). On ovals that aren't pack tracks:

- **Banking grip** (`high` by kind: short 2, speedway 3.4, none on superspeedways or road courses): grip rises from the bottom of the track to the wall by `high` × width / tightest radius. It pays for the longer way round, so a lap in a high lane takes about what a lap at the bottom does. An AI car a lane out also carries the speed of its wider arc.
- **Setup**: -2 (built for the bottom) to 2 (built for the wall). At the edge of the track on the setup's side at full tilt it adds `gain` 3% grip with a perfect crew chief and half that with the worst; on the far side it costs half the gain plus `loss` 4% × (1 - quality). Your pick comes from the Setup page or the Quick race stepper (`config.setup`), with your chief's quality. AI cars draw a setup from the seed (each step as likely), quality `aiQuality` 0.6, and run the lane it suits: `lane` 1.3 lanes out from the line, `lanePerStep` 0.55 more per step, a seeded `laneSpread` 0.4, at most `laneMax` 2.6 (a lane is 2.6 m).
- **Styles** (the roster's `style`, or drawn 45% clean, 25% aggressive, 15% blocker, 15% rookie):

| Style | Boldness | Gap left ahead | Brakes | Lap to lap skill |
| --- | --- | --- | --- | --- |
| Clean | 0.35 to 0.6 | ×1.2 | as planned | ±0.3% |
| Aggressive | 0.8 to 1 | ×0.7 | 7% later | ±0.6% |
| Blocker | 0.7 to 0.9 | ×1 | as planned | ±0.4% |
| Rookie | 0.3 to 0.6 | ×1.3 | 8% earlier | ±1.2% |

A blocker moves `blockMove` 1.2 m over on a car coming up behind and to one side. Every AI driver's corner skill moves within its style's range each lap, so nobody laps the same twice.

Measured (`SPREAD=14 npx vitest run tools/chase-probe/spread --silent=false`, Legend, 24 equal cars and drivers, 10 laps, 14 races each at Cedar Hollow, Sunflower, Crossroads and The Handle; `SPREAD_FLAT=1` is every car on one setup):

| | One setup | Setups |
| --- | --- | --- |
| Cars' spread across the track mid-turn | 1.3 to 2.0 m | 2.1 to 2.6 m |
| Share of the time a car has another alongside | 19 to 34% | 28 to 50% |
| Wall touches a race | 2 to 5.5 | 2 to 3.5 |
| Cautions a race | 0 to 0.3 | 0.1 to 0.4 |

Average finish by setup, equal drivers: -2 12.6, -1 11.2, 0 11.4, +1 12.3, +2 13.9 (12 is the middle). By style: clean 12.5, blocker 12.3, rookie 12.6, aggressive 11.6. A lone car at skill 1.02 with the banking's grip: The Handle 21.38, Sunflower 22.73, Cedar Hollow 17.53, Crossroads 29.45; no wall hits on any track. `oval.lapOver` is 1 (the estimate is within a second of a measured lap).

**Grip by series** (Nolan, Dec 11, from his logged South Beach race: pole to flag at 100% gas in the regional car; `CHASE.powerGrip`). A series' power scaled top speed and acceleration but not grip, so the regional and Truck cars were flat out at all 13 mid-size ovals. Grip is now × power^1.6 on mid-size ovals and × power^1 on short tracks (2 would be the Premier car's exact share; superspeedways and the road course are unchanged). Slowest speed of a lone lap as a share of the fastest, skill 1:

| Track | Regional before | Regional | Truck | National | Premier |
| --- | --- | --- | --- | --- | --- |
| South Beach | 1.00 | 0.96 | 0.95 | 0.94 | 0.94 |
| Sunflower | 1.00 | 0.97 | 0.96 | 0.96 | 0.95 |
| Music City | 1.00 | 0.95 | 0.94 | 0.93 | 0.92 |
| Red Mesa | 1.00 | 0.92 | 0.91 | 0.91 | 0.90 |
| The Handle | 1.00 | 0.93 | 0.92 | 0.91 | 0.90 |
| Harbor Lights | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| Granite State | 0.78 | 0.71 | 0.70 | 0.68 | 0.67 |
| Cedar Hollow | 0.84 | 0.78 | 0.76 | 0.75 | 0.74 |
| Blue Ridge | 0.73 | 0.68 | 0.66 | 0.65 | 0.63 |

Regional laps are longer for it (South Beach 26.0 to 27.0 s, Granite State 24.9 to 25.9 s); `lapsFor` counts laps from the new lap. `CHASE_POWER=0.84 CHASE_RACES=4 CHASE_LEVEL=legend npx vitest run tools/chase-probe/probe`: no wall hits on a lone lap at any track, 0 to 2 cautions a race. Harbor Lights stays flat out in every series.

**Measured before the line** (`npx vitest run tools/chase-probe --silent=false`, 3 races a track, the test driver (skill 0.985) in your car from 13th of 24): a lone AI car hits no wall on any track. With the old AI the test driver finished 2nd to 13th in most Pro races. Now, on Pro, the 60 oval finishes average about 11th (best 1st, worst 24th), and on Legend about 13th: a clean driver a little under the limit holds station on Legend and gains a few spots on Pro. Win-rate targets by difficulty for this race aren't set yet (see Balance check).

### Driving has to matter (Dec 16, the picky playtest)

A critic agent drove like a person (150 to 250 ms thumb lag) and found a driver that held the middle of the track and never braked beat one that braked, on every difficulty. `NAIVE=1 npx vitest run tools/chase-probe/naive --silent=false` reproduces it: average finish from 11th of 20 over the six ovals that aren't pack tracks or road courses, 8 laps, Premier car (lower is better).

| Driver | Rookie before | Rookie now | Pro before | Pro now | Legend before | Legend now |
| --- | --- | --- | --- | --- | --- | --- |
| Middle, never brakes | 6.9 | 9.5 | 10.3 | 13.5 | 11.7 | 15.7 |
| Middle, brakes at the limit | 9.2 | 4.2 | 13.5 | 9.0 | 16.1 | 13.5 |

What changed: `overHands` 1.3 → 1.1, `slideGas` (a slide on the gas can spin), the wall (`wallHard`, `wallCut`, `wallDrag` per second), `damageGrip` doubled, Legend's `outAt` 80, AI traffic (`leanGap`, `stuck`, `passGive`) and Pro skill 0.97 → 0.98. "Now" includes PR 143's Legend AI (skill 1.01, damage by difficulty). Hugging the wall or the inside is still 1 to 3 s a lap slower than the line; the critic's ask to bring those lanes within 0.2 s isn't done.

### Bump drafting on pack tracks (`CHASE.pack`, Dec 11)

Nolan: the AI never pushed the car ahead and wouldn't let him push them. Cause: an AI car lifted when it reached a bumper, pulled out to pass on any run, and steered 2.45 m away from a car on its own bumper (it counted as alongside).

| Number | Value | What it does |
| --- | --- | --- |
| `tuck` | 22 m | from here back the AI lines up square on the car ahead |
| `arrive`, `arriveRoom` | 1 m/s, 1.4 s | it lifts only when closing faster than this with less room than this |
| `run`, `runPushed` | 0.4, 1.4 m/s | the run it needs to pull out; more with a pusher behind |
| `pull` | 0.25 /s | how often it then pulls out (at once round a car under `slow` 0.93 of top speed) |
| `locked` | 1.8 m | this close to the bumper it is pushing, not passing |
| `breakaway` | 0.25 /s | second in line with a pusher: pulls out on the leader, its line follows |
| `seek`, `seekWide` | 60 m, 7 m | how far a lone car looks for a free bumper |
| `overlap` | 0.4 m | cars are alongside only when they overlap by this |
| `softHit` | 3 m/s | a nose to tail touch slower than this doesn't bounce, turn the cars or count as contact |

Legend, 40 cars, 8 laps, 3 races a track (`tools/chase-probe/push`), before and after:

| Track | On a bumper | Line speed (of top speed) | Hard hits | Spins | Lead changes |
| --- | --- | --- | --- | --- | --- |
| Sand Coast | 3% to 26% | 98.2% to 103.4% | 25.3 to 6.3 | 0 to 0.7 | 16.0 to 2.3 |
| Thunder Flats | 3% to 26% | about 98% to 103.8% | 28.0 to 9.7 | 0 to 0.3 | 15.0 to 3.7 |
| Peach State | 3% to 28% | about 98% to 103.7% | 26.3 to 8.3 | 0.3 to 0 | 10.7 to 2.3 |

Follow-up the same day (`wake` 4.5 m): a car that pulled out lost the whole draft 2.2 m to the side, so its run died before it was alongside. On pack tracks the draft now reaches 4.5 m to each side, so a car pulling out keeps part of the tow until its nose is ahead, and a line a little behind the one beside it gets a little tow too. Six races a track: lead changes 5.5 (Sand Coast), 10.0 (Thunder Flats), 8.7 (Peach State), up from 2 to 4; on a bumper 22 to 24%; hard hits 16 to 19 a race (26 before any of this).

Two cars locked together run 104.8% of a lone car's top speed, three about 106.5%. Lead changes fell because cars used to swap places by pulling out constantly; now a line stays together. Open: more passing between lines.


**Three wide, and going for the win** (Nolan, Dec 18: "we want the AI cars to try and win the races, not be content with just sitting in a drafting line. We want it to be 3 wide drafting races", and lane 2 "is definitely slower than the bottom even in perfect 2 wide racing"). He was right: a lone car held in a lane lost 0.37 s a lap in lane 2 and 0.74 s in lane 3, since a higher lane is the longer way round the turns. Now, in the turns, a car's top speed rises by `CHASE.pack.laneEven` 0.9 of how much longer its way round is than the bottom lane's (its height over the bottom lane over the turn's radius), so every lane laps the same. And nobody is content in line: a car that hasn't gained a spot in `content` 10 s looks for a run (pulling out, or taking its line out with it) `restless` 1 more times as often, and in the last `lateLaps` 2 laps every car `late` 2 more times as often.

`PACKLANES=1 npx vitest run tools/chase-probe/pack-lanes --silent=false`, a lone Legend car held in each lane, best lap (s):

| | Lane 1 | Lane 2 before / after | Lane 3 before / after |
| --- | --- | --- | --- |
| Sand Coast | 30.57 | 30.95 / 30.58 | 31.30 / 30.53 |
| Thunder Flats | 32.18 | 32.55 / 32.18 | 32.92 / 32.10 |
| Peach State | 26.12 | 26.48 / 26.15 | 26.85 / 26.08 |

`PUSH=6` (40 Legend cars, 8 laps, 6 races a track; the front 12 cars' lanes counted from the bottom lane in 3.3 m steps), Sand Coast / Thunder Flats / Peach State:

| | Before | Lanes even | Both |
| --- | --- | --- | --- |
| Front 12 single file | 17 / 16 / 15% | 3 / 2 / 6% | 5 / 6 / 10% |
| Front 12 three wide | 41 / 36 / 35% | 56 / 54 / 46% | 47 / 50 / 48% |
| Lead changes | 4.0 / 7.7 / 4.3 | 4.5 / 8.2 / 6.2 | 6.8 / 8.7 / 7.2 |
| Hard hits | 13.8 / 14.0 / 4.8 | 32.8 / 15.8 / 11.5 | 23.5 / 16.7 / 10.2 |
| Spins | 0.8 / 0.7 / 0.0 | 2.2 / 0.5 / 0.8 | 1.3 / 1.2 / 0.7 |

Three wide costs more contact: about 50% more hard hits and a spin a race, close to a big one every race.

### Your steering on pack tracks (`CHASE.pack.steerAngle`, `steerGain`, `steerKeep`, Dec 16)

Nolan: the slider is good, but on superspeedways it's too twitchy to stay in the draft. At 200 mph a thumb a few pixels off was a big sideways drift, and you had to hold the exact steer the banking needed. On pack tracks only, the car now follows the banking by itself and holds the lane you let go in (`steerKeep` 0.02 rad a meter, at most 0.03 rad), and the slider sets how far the nose points across the track: full lock `steerAngle` 0.11 rad (about 6 m/s sideways at top speed), reached at `steerGain` 3 a second. Still grip-limited (`overHands`). Other tracks are unchanged. AI cars and the test driver (null input) aren't touched, so the balance numbers don't move.

`tools/chase-probe/hands` (a modelled thumb: corrects five times a second, a little off each time, sits on the bumper of the car ahead in its lane; 25 cars on Pro, three races a track, the old steering given the exact banking steer, which flatters it). Best thumb for each: off line 0.64/0.59/0.62 m to 0.43/0.35/0.42 m (Sand Coast, Thunder Flats, Peach State). The bigger change is how forgiving it is: with the old steering a thumb a little too eager (gain 0.25) fell to last every race and one a little too slow (0.03) ran 1.2 to 1.5 m off line; with the pack steering every thumb from 0.2 to 1.2 stayed 0.35 to 0.54 m off line and in the draft 30 to 54% of the time.


## Interviews (Dec 16)

`INTERVIEW` in `src/career/interview.ts` (Nolan: "add all 6"). Money is small on purpose: a regional win pays 15 CC.

- **Owner:** an answer that credits the team pays `ownerCash` (2) × the series' pay; an excuse costs the same. Regional 2 CC, Premier 8 CC.
- **Sponsor:** a clean, fan-friendly answer pays `sponsorShare` (25%) of the sponsor's Regular goal pay; a villain's answer holds the same back. Nothing without a sponsor.
- **Rivals:** a career rival drives the chase race's `aggressive` style (it used to keep its roster style); one that fired back in the press (`heated`) also races `heatStars` (0.3) stars better. Careers only.
- **Points stories:** the cutoff bubble is the last `bubbleRaces` (3) before the Chase within `bubblePoints` (25) of the line; a title-fight question needs `closePoints` (20) or less behind. A bold quote comes back when the next race ends `burnedAt` (12th) or worse, or out.
