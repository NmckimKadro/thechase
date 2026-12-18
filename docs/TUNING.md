# Tuning

The current balance numbers from the prototype, and the targets the balance test checks.

## Targets (prototype scenario: 5 laps, starting P7 of 10)

These targets cover the prototype's restart-with-five-to-go scenario, which `npm test` checks on every push. Full races have their own targets, below.

Measured with the bot driver in `src/sim/bot.ts` (it started as the one in `tools/sim-harness.js`). The bot holds Gas, swoops into each turn (wall on the straight, down a lane in the sweet window, up past the middle, only into an open lane), lifts if it's still over the limit, and changes to the most open lane when it's within 22 units of the car ahead.

| | Target win rate | Target average finish | Now (1,000 seeds) | Prototype (150 races) |
|---|---|---|---|---|
| Rookie | 75–85% | P1.5–P2.5 | 80.0%, P1.55 (300 seeds, the swoop, Dec 9) | 80–84% wins, avg P1.6–2.1 |
| Pro | 20–30% | P2.75–P4 (P3–P4 with tire wear) | 22.7%, P3.47 (300 seeds, the swoop, Dec 9) | 29–40% wins, avg P3.1–3.2 |
| Legend | 3–12% (5–12% before the swoop) | P4–P5 | 4.0%, P4.83 (the swoop, Dec 9) | not built |

Time spent stuck behind a slower car should stay **under ~15 seconds** of a ~57-second, 5-lap run. The first prototype was at 44 seconds, and that's what made it feel impossible.

## Targets (full races: 25 laps, starting 60% of the way back)

`npm run balance:full` runs these (100 seeds each by default, a few minutes; CI skips them). A 20-car field from P12 is the low-series case and a 40-car field from P24 the top series. The 40-car field is meant to be harder: in the game, a good driver starts nearer the front (starting spots come from ratings and record), so the bot's P24 start is a worst case.

| | 20 cars: target wins | 20 cars: now (60 seeds, Dec 8) | 40 cars: target wins | 40 cars: now (60 seeds, Dec 8) |
|---|---|---|---|---|
| Rookie | 85–98% | 100%, top 5 100%, avg P1.00 | 50–75% | 67%, top 5 83%, avg P4.27 |
| Pro | 30–45% (25–40% before cautions) | 38%, top 5 90%, avg P2.67 | 5–15% | 8%, top 5 57%, avg P5.95 |
| Legend | 12–28% (7–16% with rare Legend cautions) | 23%, top 5 70%, avg P3.98 | 2–10% (was 1–6%) | 0%, top 5 35%, avg P7.93 (1.7% before, same seeds) |

Before tire wear was spread over the race length (`tireWearLaps`), tires ran out about 90 seconds in and full races were unwinnable on Pro and Legend: 20 cars Rookie 89.3%, Pro 0.7%, Legend 0%; 40 cars Rookie 54.7%, Pro 0%, Legend 0% (150 seeds).

## Track and car geometry (track units)

| Constant | Value | Meaning |
|---|---|---|
| `LS` | 200 | Straightaway length |
| `R` | 95 | Corner radius (centerline) |
| `TL` | ~997 | Lap length |
| `LW` | 9 | Lane width (3 lanes) |
| `CL` / `CW` | 13 / 7 | Car length / width |
| `BASE` | 88 | Base speed, units/sec (~11.3 s lap; shown as ~172 mph) |

## Player

| Constant | Value |
|---|---|
| Gas speed | ×1.06 |
| Draft speed (behind a car) | ×1.04 at full strength, scaled by the track's draft strength (below) and by the draft's strength at your gap (`DRAFT`: full up to 30 units center to center, fading to nothing at 55; superspeedways full to 40, gone at 80, about two and five lengths of air). The HUD's draft meter shows that strength in fifths; 0.3 or more counts as "in the draft" |
| Gas (held) | Target ×1.06 |
| Gas off (coasting) | Target ×0.7, slowing 8 units/s each second |
| Brake (held) | Target ×0.6; overrides Gas and the draft. It builds up: a lift (12 units/s², 6 in the draft) for the first 0.15 s, then up to 42 units/s² over 0.2 s (`brakeDecel` in race.ts) |
| Bump-draft (on the gas on a bumper) | ×1.03 |
| Launch boost (perfect / good) | ×1.08 for 1.3 s / 0.9 s, doubled acceleration |
| Start lineup | Double file, odd spots inside and even spots outside; no choice. The leader is 10 units short of the line at green |
| Rubbing doors (Pro: a lane change into a car) | You stay in your lane; you ×0.96 speed, them ×0.98, no wobble |
| Sliding up into a car (loose, Pro) | You ×0.85 speed, them ×0.95, 0.4 s wobble |

## Contact and damage

Damage runs from 0 to 100 and builds with every hit over a race. It's always fully repaired after the race. Damage slows the player's car by `damage% × aero` at full damage.

| Constant | Rookie | Pro | Legend |
|---|---|---|---|
| Damage taken (× base) | ×1 (cosmetic only) | ×0.7 | ×1 |
| Top-speed loss at 100% damage | none | 6% | 9% |
| Can end your race at 100% | no | no | yes |

| Contact | Value |
|---|---|
| Rubbing doors (bad lane change) | +4 damage |
| Sliding up into a car | +8 damage |
| Bump, hard bump, dump | Hitting the car ahead closing under 20 units/s is a bump (bump-draft, no damage). 20–35 is a hard bump: car hit ×0.95, you ×0.97, 2 + 0.3 × (closing − 20) damage, nobody spins. Over 35 is a dump |
| Dump damage | 6 + 0.8 × closing speed |
| Dump effect | Car hit ×0.8 speed (and spins for 0.9 s on Pro and Legend), hitter ×0.9 |
| Who can dump | You can dump anyone. AI cars only dump you on Legend; elsewhere they lift in time |

## Drafting by track type

Pack racing belongs on superspeedways. Elsewhere the draft is weaker, so faster cars pull away and the field strings out over a run. Each track has a draft strength; the draft bonus above is scaled by it (`DRAFT_BY_KIND` in `track.ts`).

| Track type | Draft strength | Player draft | AI draft |
|---|---|---|---|
| Short | 0.25 | ×1.01 | ×1.0075 |
| Intermediate (the prototype oval) | 0.5 | ×1.02 | ×1.015 |
| Superspeedway | 1.25 | ×1.05 | ×1.0375 |

There's no slingshot (Nolan, Dec 4: drafting stays, the slingshot goes). AI pace per star of rating went from ±0.002 to ±0.006 so ratings spread the field too. After a 25-lap run (about 3 minutes) the field covers 6–10 seconds on the intermediate, against about 2 seconds after the 5-lap restart scenario.

## Bump drafting (superspeedways)

Nolan's playtest (Dec 5): once you got to the front of a superspeedway race you couldn't lose it, and nobody could push anybody. `PUSH` in `tuning.ts`, only where the track's `push` is above 0 (superspeedways, `PUSH_BY_KIND`):

- A car within 4 units of the bumper ahead (`range`), on the gas, pushes it. A line pushes its front car harder the longer it is: +2%, +3.4%, +4.4%, +5% for 1, 2, 3 and 4 or more cars behind (`line`). This replaces the old bump boost (`PLAYER.bump`, `AI.bumpedBoost`) on these tracks.
- Side draft: a car with another car's nose at its rear quarter in the next lane loses 1% (`sideDraft`). It's what lets a line alongside get by.
- The lanes are nearly equal through the banking: the bottom lane keeps 30% of its usual shortcut (`laneShortcut`).
- Momentum (`SUPER` in tuning.ts, Nolan, Dec 9, from a Draftmaster clip): above 0.9 × BASE every car gains speed at 5 units/s² and loses it at 4 (instead of 30 and 45), so a run from the draft or the push builds over a second or two and pulling out of line costs you slowly. Braking, coasting, the launch and contact still act at once.
- Lane changes take about 0.75 s (1.35 lanes a second, against 3.5 elsewhere), so moving to another line is a commitment.
- The pack's speed comes from the push, not from running side by side: a three-wide row is only slower because nobody is pushing it (Nolan, Dec 9). There's no side-by-side drag beyond the side draft.
- AI cars run flat out at the track's cap (`AI.packSpread` 0), so the draft and the push decide it, not pace.
- The AI: the second car in a line, with at least 2 cars pushing it (1 if it's behind the leader), pulls out to pass at 0.25 a second (1 a second behind the leader) and takes up to 4 cars behind it along (`followGap` 14 units), and that line stays together for 10 s. A car catching a leader who is out front alone, with a line going after it in the next lane, joins that line (`joinRate` 1.5 a second). Your pusher follows you when you pull out, unless it holds a grudge.
- The balance bot rides in line on superspeedways and pulls out only with 2 cars pushing it.

`npm run balance:pack` (40 seeds, 25,000 units, Pro; Legend is within a few points). A lead change counts once the new leader holds it for a second:

| | Before | After |
|---|---|---|
| Bayshore, 20 cars, from the pole | 100% wins, leads 100%, 0 lead changes | 57%, leads 78%, 2.8 changes |
| Bayshore, 20 cars, from P13 | 40%, avg P4.1 | 28%, avg P4.5 |
| Bayshore, 40 cars, from the pole | 100%, 0 changes | 78%, 1.9 changes |
| Bayshore, 40 cars, from P25 | 18%, avg P9.3 | 3%, avg P7.6 |
| Thunder Flats, 20 cars, from the pole | 100%, 0 changes | 50%, leads 73%, 2.8 changes |
| Thunder Flats, 20 cars, from P13 | 48%, avg P4.4 | 33%, avg P3.4 |
| Thunder Flats, 40 cars, from the pole | 100%, 0 changes | 88%, 0.9 changes |
| Thunder Flats, 40 cars, from P25 | 3%, avg P12.4 | 8%, avg P8.2 |

The bot never blocks, so a player who blocks the runs will hold the lead more often than this. Other tracks don't push, so the balance test (Lone Pine) is unchanged.

### Surges and taking the line (Dec 5, second pass)

At 40 cars the lead was still sticky: two lanes of nose-to-tail cars left no room to pull out, every line maxed out at 4 pushers, and lines that drew alongside the leader stalled there. Two changes:

- Each line's pace surges and ebbs by up to 2.5% (`surge`) over about 52 s (`surgeRate` 0.12), with its front car (`car.head`), so the cars in a line stay together. Fields under 40 cars surge in proportion (`surgeField`). That's what gives a line a run at the leader.
- An AI leader that has cleared the line alongside by 2 units (`clearBy`) moves down in front of it (`takeLineRate` 2 a second) when that line is at least as long as its own, so the line it passed pushes it instead of passing it back.

Tried and dropped: draft from a car ahead in the next lane (packs froze two-wide), less push for the leader or for cars in clean air (the lead flickered nose to nose), and engines running hot after a long push (no change).

`npm run balance:pack`, 40 seeds, Pro (Legend within a few points):

| | After PR 66 | Now |
|---|---|---|
| Bayshore, 20 cars, from the pole | 57%, leads 78%, 2.8 changes | 50%, leads 75%, 6.5 changes |
| Bayshore, 20 cars, from P13 | 28%, avg P4.5 | 30%, avg P5.2 |
| Bayshore, 40 cars, from the pole | 78%, leads 89%, 1.9 changes | 35%, leads 52%, 7.7 changes |
| Bayshore, 40 cars, from P25 | 3%, avg P7.6 | 3%, avg P10.8 |
| Thunder Flats, 20 cars, from the pole | 50%, leads 73%, 2.8 changes | 40%, leads 72%, 7.2 changes |
| Thunder Flats, 20 cars, from P13 | 33%, avg P3.4 | 25%, avg P4.1 |
| Thunder Flats, 40 cars, from the pole | 88%, leads 94%, 0.9 changes | 40%, leads 56%, 7.5 changes |
| Thunder Flats, 40 cars, from P25 | 8%, avg P8.2 | 0%, avg P11.2 |

From deep in a 40-car field the bot gets to the top 10 but rarely wins: it only pulls out with two cars pushing it and never times a run, so a player who does will do better.

## Corners and the racing line

The prototype oval is 60% corners, so this is most of the lap.

| Constant | Value |
|---|---|
| Corner speed limit | BASE × (1.00 on the bottom lane, up to 1.02 on the top) |
| Shorter bottom | Progress × (1 − 0.25 × lateral offset / radius): about +2.4% on the bottom lane, −2.4% on the top |
| Net corner speed (3 lanes) | Bottom 1.024, middle 1.01, top 0.996 × BASE, if you get in clean |
| AI | Lifts to its lane's limit, +0.006 per star of rating away from 3 |
| Loose | Into a corner more than the margin over the limit (2.5 units/s, 1.5 on Legend): the car scrubs at 15 units/s² down to 0.95 × the limit, or at the full brake with Brake held. Caught with Brake within the catch window (Pro 0.3 s, Legend 0.2 s) it only scrubs to 0.985 × the limit |
| Slide up | Loose for 0.45 s (scrubbing alone doesn't get there in time; a stab of Brake does): the car slides up a lane (contact on Pro if someone is there; on Rookie they make room) |

Flat out on the gas (×1.06) is 6% over the bottom lane's limit, so without the swoop (below) you have to brake or lift before the turn. The balance bot brakes when it's within its braking distance (with the brake building up) + 6 units of the corner, and stays on the brake down to the limit.

## Skill gap in the corners (Dec 8)

Nolan wants Legend to have a real skill gap, so equal cars and drivers don't post the same laps. Before, braking 4 units/s too early cost 0.03 s a lap at Sunflower: under the limit, Gas got the speed back at the full 30 units/s². `CORNER_FEEL` in tuning.ts, by difficulty:

| | Rookie | Pro | Legend |
|---|---|---|---|
| Speed back after braking for a turn (`cornerGain`, until the turn ends) | 30 units/s² (all of it) | 1.6 | 0.8 |
| Margin over the limit before the car goes loose | 2.5 units/s | 2.5 | 1.5 |
| Over the limit inside the margin (`edgeBleed`) | settles at once | settles at once | bleeds off at 3 units/s² (riding the edge is quicker) |
| Catch window for a slide (`catchWindow`) | none | 0.3 s | 0.2 s |
| Turn speed mark and draft cue on the HUD | yes | yes | no (assists off) |

Only braking counts: `race.cornerCap` is set to your speed when Brake goes down within 60 units of a turn (`LINE.capLook`) or in it, and climbs at `cornerGain` until the turn ends; only the last 6 units/s under the limit come back slowly (`LINE.capBand`), so a hard brake out of a box still gets most of its speed back. Being held up by a car ahead doesn't set it. The first try capped every under-limit speed in a corner, traffic included, and 40-car full races fell apart (Pro top 5 45% → 17%, Legend average P9.4 → P19.0).

Lap time by brake aim, a lone car, 6 laps (`npx vitest run tools/skill-probe --silent=false`; seconds lost against the best aim):

| Track | Level | 4 under | 2 under | 1 under | On the limit | 3 over (loose) |
|---|---|---|---|---|---|---|
| Sunflower (10.9 s laps) | Pro | +0.11 | +0.03 | +0.01 | +0.01 | +0.51 |
| | Legend | +0.20 | +0.05 | +0.02 | +0.01 | +0.37 |
| Valley of the Sun (9.3 s) | Pro | +0.22 | +0.08 | +0.03 | +0.02 | +0.80 |
| | Legend | +0.29 | +0.11 | +0.05 | +0.02 | +0.75 |

Before → after, 5-lap balance (1,000 seeds), and full 25-lap races (60 seeds), same seeds. No AI pace changed:

| | Before | After |
|---|---|---|
| 5-lap | Rookie 85.0% P1.56, Pro 23.1% P2.84, Legend 7.1% P3.95 | Rookie 85.0% P1.56, Pro 23.2% P2.84, Legend 6.9% P3.98 |
| Full, 20 cars | Rookie 98.3%, Pro 35.0%, Legend 23.3% | Rookie 98.3%, Pro 41.7%, Legend 18.3% |
| Full, 40 cars | Rookie 71.7%, Pro 3.3%, Legend 0% | Rookie 71.7%, Pro 5.0%, Legend 0% |

The bot brakes to just over the limit every turn, so it loses almost nothing; a player who brakes early pays for it. 40-car Legend was under its 2–10% target before and still is.

## Track grooves (Dec 9)

Nolan picked per-track grooves like the real tracks: the fast lane differs by track and sometimes by turn, and it never moves during a race. Each track's `groove` in `src/data/tracks.ts` (one for the whole track, or one per turn); superspeedways have none. In a groove lane a turn carries the bottom lane's speed for its distance (so a top groove is as quick as the bottom, not quicker), plus `GROOVE.bonus`. The other lanes are unchanged. `grooveGain` in race.ts.

| `GROOVE` | Value | |
|---|---|---|
| `bonus` | 0.015 | your corner limit in the groove |
| `aiExtra` | Rookie 0, Pro 0.01, Legend 0.005 | the AI's extra on top of `bonus` |

The AI gets the bonus (plus `aiExtra`) through every grooved turn in any lane, both as corner limit and as pace: it knows every track, and in traffic it can't hold the groove. So finding the groove gets you level with the field and missing it costs about 1.5% through the turn. The spotter names the groove at the green on Rookie and Pro (`grooveTip` in `src/ui/grooves.ts`); Legend gets no hint. The bot moves into the groove for the next turn when the lane is clear, so the balance numbers are for a driver who knows it.

What didn't work: the AI chasing the groove itself (lane changes toward the turn ahead, and the grid lined up on it) gave a bot coming from P13 easy passes as the AI hopped lanes: Pro wins went 8% → 98% at Queen City and 45% → 100% at The Handle. A flat AI pace bonus without the corner limit did nothing on Pro (there the AI's pace, not its limit, holds it back), and a flat 2.5% broke Peach State (Rookie 32% → 0%).

Per track, 20 cars from P13, before → after (30 races a track; superspeedways unchanged). Best laps are about 0.12 s quicker, since the bot now drives the groove:

| | Rookie | Pro | Legend |
|---|---|---|---|
| 20-track average | 79.8% → 79.7% | 27.2% → 24.8% | 14.9% → 16.3% |
| Sunflower | 88% → 90% | 25% → 53% | 15% → 33% |
| Peach State | 32% → 23% | 30% → 3% | 32% → 20% |
| Queen City | 92% → 93% | 8% → 3% | 5% → 0% |
| Windy City | 90% → 90% | 30% → 53% | 20% → 3% |
| State Line | 85% → 100% | 22% → 3% | 12% → 0% |
| Blue Ridge | 90% → 73% | 20% → 37% | 12% → 40% |
| Moonshine Hill | 90% → 73% | 18% → 47% | 18% → 47% |
| The Handle | 82% → 87% | 45% → 20% | 15% → 3% |

Tracks spread further apart than before (the groove suits some passing lines better than others), and 30 races a track is ±15 points of noise. The 5-lap test runs the prototype oval, which has no groove, and is unchanged.

Full 25-lap races (60 seeds, `npm run balance:full`, which also runs the prototype oval) are the same as before: 20 cars Rookie 98.3%, Pro 41.7%, Legend 18.3%; 40 cars Rookie 71.7%, Pro 5.0%, Legend 0%.

## The swoop (Dec 9)

Nolan's call (Dec 9): racing is better when the brake isn't needed, like Draftmasters, and some tracks should have a fast line on the straights, like Indianapolis (wall on the straights, bottom in the turns). He picked "the swoop" over softer corners alone and over keeping a lift on Legend. Superspeedways don't change: no groove, all drafting. `SWOOP` in tuning.ts, `turnLimit`, `swoopShare` and `trackSwoop` in race.ts.

| `SWOOP` | Value | |
|---|---|---|
| `window` (seconds to the turn, negative before it) | Rookie −1.4 / −0.95 to 0.15 / 0.5, Pro −1.0 / −0.7 to 0.05 / 0.3, Legend −0.8 / −0.5 to 0 / 0.2 | lanes dropped in the sweet part count in full, fading to nothing at the ends |
| `reach` | short 0.5, intermediate 0.8, superspeedway 0 | share of the gap between the groove lane's corner limit and your flat-out speed that a full dive closes, in every lane |
| `exitFrom` | 0.55 | from here through the turn the arc fades unless you drift up; over the limit the car only pushes (scrubs at `LINE.scrub`) |
| `riseFrom` | 0.4 | lanes climbed from here count as drifting up |
| `straightBonus` | 0.012 | the straightaway groove lane's speed (Crossroads, Tri-Peaks, Great Lakes, Music City, Granite State: the wall) |
| `aiArc` | short Rookie 0.4, Pro 0.25, Legend 0.2; intermediate 0.4, 0.18, 0.3 | AI share of a full dive's arc, in any lane, as limit and pace |

AI cars don't get the straight bonus: a share of it in any lane made the wall tracks much harder (Music City Legend 17.5% → 0%, Great Lakes 22.5% → 0%).

One dropped lane in the sweet window is a full dive. The top lane carries the whole arc without a dive where the top is the groove (ride the wall). At intermediates a full dive leaves flat out within the loose margin of the limit, so no lift is needed; short tracks still want one. Moonshine Hill's `aiCorner` went 0.98 → 0.97 and State Line's 0.98 → 1.01 to bring the short tracks back toward the targets (at State Line the bot rode the top groove flat out and won 97.5% on Pro).

Lap time, a lone car, 6 laps, Pro (`npx vitest run tools/swoop-probe --silent=false`): the bot's swoop, the old way (brake for every turn in the groove), and flat out without touching the brake in the bottom or the top lane:

| Track | Swoop | Brake | Flat, bottom | Flat, top |
|---|---|---|---|---|
| Crossroads | 17.82 | 18.48 | 18.48 | 18.48 |
| Tri-Peaks | 16.53 | 16.83 | 17.12 | 17.12 |
| Granite State | 7.88 | 8.22 | 8.13 | 8.20 |
| Sunflower | 10.70 | 10.83 | 10.83 | 10.83 |
| Blue Ridge | 5.67 | 5.90 | 5.75 | 5.88 |
| Neon Valley, South Beach, Windy City, Palmetto (top groove) | same as flat in the top lane | | | |

What didn't work: giving the AI a share of its own gap to flat out (Pro's AI pace is under the corner limit at Sunflower, so it gained nothing and the bot won 40%); AI arc from its own lane (top-groove tracks got harder, Legend 15% → 3%, since the player gains nothing there); AI losing its arc in traffic (full races got easier, 70%, the bot starts in traffic). The 5-lap test and full races pulled apart: a bot that swooped into lanes with a slower car just ahead lost time in the 5-lap pack, so the bot now only swoops into an open lane (no slower car within 40 units), which brought both into their targets at one AI share.

Before → after. 5-lap test (300 seeds, `npm run balance`): Rookie 83.0% P1.60 → 80.0% P1.55, Pro 19.7% P3.03 → 22.7% P3.47, Legend 5.7% P4.22 → 4.0% P4.83. Legend's floor in the test moved from 5% to 3%: every AI share that put Legend's full races in target left the 5-lap pack at 3–4.5%.

Full 25-lap races (60 seeds, `npm run balance:full`): 20 cars Rookie 93.3% → 95.0%, Pro 38.3% → 43.3%, Legend 31.7% → 20.0%; 40 cars Rookie 60.0% → 63.3%, Pro 16.7% → 20.0% (target 5–15%, over before too), Legend 3.3% → 0% (target 2–10%; 5% top 5, avg P13.1).

Per track, 20 cars from P13 (`npm run balance:tracks`, 40 seeds; * short tracks after their last tuning, 20 seeds, so ±20 points). Superspeedways and Peach State don't change. Best laps are 0.1–0.7 s quicker where the swoop pays (Crossroads 18.48 → 17.96):

| Track | Rookie | Pro | Legend | Pro best lap |
|---|---|---|---|---|
| State Line* | 98% → 100% | 2% → 30% | 0% → 10% | 6.46 → 6.30 |
| Sunflower | 98% → 92% | 50% → 72% | 40% → 28% | 10.82 → 10.70 |
| Sand Coast | 32% → 32% | 35% → 35% | 30% → 30% | 20.41 → 20.41 |
| Yellowhammer | 28% → 28% | 28% → 28% | 28% → 28% | 21.74 → 21.74 |
| Peach State | 22% → 22% | 8% → 8% | 15% → 15% | 11.03 → 11.03 |
| Queen City | 90% → 88% | 10% → 15% | 2% → 2% | 10.87 → 10.80 |
| Neon Valley | 85% → 95% | 52% → 75% | 15% → 25% | 10.82 → 10.81 |
| South Beach | 95% → 95% | 68% → 62% | 22% → 40% | 11.36 → 11.37 |
| Windy City | 95% → 95% | 55% → 58% | 15% → 40% | 10.82 → 10.81 |
| Music City (wall) | 95% → 88% | 15% → 15% | 18% → 5% | 9.58 → 9.51 |
| Great Lakes (wall) | 98% → 100% | 30% → 40% | 22% → 10% | 13.79 → 13.66 |
| Valley of the Sun | 95% → 90% | 0% → 38% | 0% → 5% | 9.32 → 9.15 |
| Palmetto | 95% → 92% | 48% → 55% | 10% → 28% | 9.66 → 9.66 |
| First State | 92% → 85% | 8% → 8% | 2% → 0% | 8.10 → 8.09 |
| Tri-Peaks (wall) | 98% → 100% | 0% → 40% | 0% → 5% | 16.98 → 16.64 |
| Crossroads (wall) | 85% → 88% | 58% → 70% | 20% → 42% | 18.48 → 17.96 |
| Blue Ridge* | 75% → 85% | 38% → 20% | 32% → 20% | 5.88 → 5.73 |
| Moonshine Hill* | 80% → 100% | 55% → 25% | 50% → 30% | 5.74 → 5.54 |
| The Handle | 88% → 82% | 45% → 35% | 2% → 8% | 9.65 → 9.62 |
| Granite State* (wall) | 95% → 90% | 28% → 30% | 28% → 35% | 8.20 → 7.97 |
| 20-track average | 81.9% → 82.4% | 31.5% → 37.9% | 17.6% → 20.2% | |

The spread across tracks is about as wide as before. Top-groove tracks (Neon Valley, South Beach, Windy City, Palmetto) got easier on Legend: the bot rides the wall flat out all lap. Pro at Sunflower went 50% → 72.5% (the prototype oval the targets use has no groove, and its numbers are in target).

## Car setup (Dec 9)

`SETUP` in `src/sim/tuning.ts`, `src/sim/setup.ts`. Five steps, More low (-2) to More high (+2), picked on Next race (career) or the quick race menu (a 3-star chief). Not on superspeedways. A step scales turn speed (`turnLimit`) by lane: the lane at the setup's edge gains `gain` × (`weakGain` + (1 - `weakGain`) × quality) a step, scaled down toward the far side; the far half loses `loss` × (1 - quality) a step, most at the far edge. Quality is the crew chief's stars, 0 at half a star to 1 at 5.

| Constant | Value | |
|---|---|---|
| `gain` | 0.006 | a step at your edge, 5-star chief (+1.2% at More low/high) |
| `weakGain` | 0.5 | share of it a half-star chief gets (+0.6%) |
| `loss` | 0.02 | a step at the far edge, half-star chief (-4% at More low/high); none at 5 stars |
| `aiFront`, `aiBack` | 1/3, 1/3 | AI setups by grid spot: the front third a step toward the groove, the back third split (even spots against it, odd with it), the middle balanced. Where the groove isn't to one side (`grooveSide` 0: Sunflower, Queen City, First State) every AI car runs balanced: a split there made 20-car Pro full races at Sunflower 43% → 53% |
| `aiQuality` | 0.5 | an AI car's chief quality is its stars' quality × this |

AI cars set up for a side prefer that side's edge lane (`preferredLane`) and get the factor in their limit and pace. A track's groove side (`grooveSide`) is its average groove lane over the turns. The bot drives the lane its setup made quickest when it has one.

The crew chief's specialty track type adds `CREW_CHIEF.specialtySpeed` (0.5%) car speed there. Teams carry track-type strengths from their real teams' 2026 Cup records (`TEAM_STRENGTH` in `src/data/team-strengths.ts`, -1 to 1, × `TEAM_STRENGTH_SPEED` 0.3%): Average Joe (Gibbs) short and intermediate +1; 7/11 (23XI) superspeedway +1, intermediate +0.5; Captain's (Penske) short +1, intermediate +0.5, superspeedway -0.5; Hen House (Hendrick) intermediate +0.5, short -0.5, superspeedway -1. AI cars on those teams get it as pace.

**AI career cars (Dec 18).** Nolan's logged races (40 kept: a Truck, a National and 3 Premier races on Legend) showed him winning 16 of 34 non-pack races, 12 of them from the first row, flat out all lap with the best lap in the field in 20 of 26. His car had the team's engine and chassis, his crew chief and his ratings (about +1.8% top speed and +1.9% grip on a top Premier team), while an AI car's pace only compared its team with the front-runners' teams (`teamCarPace`: the best AI teams +0%), with no chassis grip and no chief: his teammate in the same car was 1.5% slower. Now `aiCareerCar` in career.ts builds every AI career car by your rules: `carSetup` of its team's shops (speed and grip), a chief of half its team's level in stars with a specialty seeded by the team (`chiefSetup`), the team's strength, and its driver's stars as a rating through `driverSetup` (grip). Quick and weekly races keep `aiTraitsWithCars` (your car there is the neutral level 5).

Measured with `CAREER_PROBE=1 npx vitest run tools/chase-probe/career` (the bot in your career car at a 5-star Legend AI driver's hands, 1.028, a 5-star intermediate chief; one season, non-pack races, from the career's grid and from 13th):

| Season | Before: avg finish, wins | After | From 13th, before → after |
|---|---|---|---|
| Premier, Legend, Captain's Racing (shop 9.7), 5 stars | 5.4, 6 of 17 | 7.8, 4 of 17 | 11.7 → 11.3 |
| National, Legend, Senior Motorsports (7.7), 5 stars | 4.4, 6 of 14 | 6.8, 3 of 14 | 8.3 → 11.5 |
| Truck, Legend, LokiSport (6.7), 4 stars, 3-star chief | 2.5, 4 of 11 | 4.2, 2 of 11 | 9.9 → 11.5 |
| Premier, Pro, Timber Brothers (7.7), 4 stars, 3-star chief, hands 1.0 | 16.1, 1 of 17 | 18.2, 0 of 17 | 11.0 → 13.0 |
| Regional, Pro, Turbo Motorsports (4.3), 2.5 stars, 1-star chief, hands 0.995 | 3.7, 2 of 9 | 9.8, 1 of 9 | 10.9 → 12.1 |

Before → after, with the bot balanced. The 5-lap test and the full races run on Sunflower, whose groove isn't to one side, so they don't change: 5-lap (300 seeds) Rookie 80.0%, Pro 22.7%, Legend 4.0%; full 20 cars Rookie 95.0%, Pro 43.3%, Legend 20.0%; 40 cars 63.3%, 20.0%, 0%.

Per track, 20 cars from P13, 40 seeds (`npm run balance:tracks`). Superspeedways and middle-groove tracks don't change. On the others the back of the field splits off the groove, so traffic in it thins and the bot wins a little more on Pro:

| Track | Rookie | Pro | Legend |
|---|---|---|---|
| State Line | 90% → 90% | 20% → 25% | 5% → 5% |
| Sunflower | 92% (same) | 72% (same) | 28% (same) |
| Sand Coast | 32% (same) | 35% (same) | 30% (same) |
| Yellowhammer | 28% (same) | 28% (same) | 28% (same) |
| Peach State | 22% (same) | 8% (same) | 15% (same) |
| Queen City | 88% (same) | 15% (same) | 2% (same) |
| Neon Valley | 95% → 92% | 75% → 68% | 25% → 38% |
| South Beach | 95% → 98% | 62% → 70% | 40% → 40% |
| Windy City | 95% → 100% | 58% → 65% | 40% → 40% |
| Music City | 88% → 92% | 15% → 15% | 5% → 5% |
| Great Lakes | 100% → 100% | 40% → 38% | 10% → 0% |
| Valley of the Sun | 90% → 92% | 38% → 45% | 5% → 10% |
| Palmetto | 92% → 95% | 55% → 78% | 28% → 20% |
| First State | 85% (same) | 8% (same) | 0% (same) |
| Tri-Peaks | 100% → 100% | 40% → 42% | 5% → 2% |
| Crossroads | 88% → 88% | 70% → 82% | 42% → 42% |
| Blue Ridge | 80% → 90% | 18% → 30% | 15% → 5% |
| Moonshine Hill | 98% → 100% | 25% → 25% | 20% → 30% |
| The Handle | 82% → 95% | 35% → 45% | 8% → 5% |
| Granite State | 85% → 92% | 28% → 42% | 28% → 48% |
| 20-track average | 81.2% → 83.6% | 37.1% → 41.8% | 18.9% → 19.6% |

The setup probe (`tools/setup-probe`, Pro, 20 cars, 20 seeds; the bot drives the lane its setup made quickest): at Windy City (top groove) from P18, balanced won 50% (avg P4.7); More low with a half-star chief 5% (P7.4), with a 5-star chief 40% (P4.2). From P10, More low with a 5-star chief won 90% (P1.3) against 75% (P2.0) balanced. At Music City (bottom groove, wall straights) from P10, More low with a half-star chief averaged P11.3 (the top lane it exits into gets 4% slower) against P6.8 balanced; More high with a 5-star chief P4.6.

### The chase race's setup slider (checked Dec 14)

The chase race applies the slider through `CHASE.setup` (`setupGrip` in `src/chase/sim.ts`: grip on the setup's side of the track, `gain` 0.03, `loss` 0.04 with the worst chief), in career and quick races alike. A lone car (`tools/setup-check`, Premier power, Legend skill) held in a lane: at the bottom More low to More high is 23.05 → 23.35 s at Sunflower with a 5-star chief and 23.15 → 23.63 s with a half-star one; in the middle 22.68 → 22.87 s; Crossroads and The Handle move the same way. In the top lane on intermediates the car is flat out all lap at every series' power, so the slider changes nothing there.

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

The test driver from 13th of 20, Legend, 6 races a track (`TUNE_RACES=6 npx vitest run tools/setup-check/tune`, grip and speed only, the AI's misses from `aiBalance`): Sunflower none P11.5, on the ideal P12.5, 1 off P11.8, 2 off P14.0, 3 off P16.2, 4 off P17.8; Millbrook none P16.0, 0 P14.8, 1 P15.7, 2 P16.5, 3 P16.5, 4 P18.5. AI cars' average finish by miss: 0 P9.8, 1 P10.4, 2 or more P10.6. The lane race's balance test doesn't use it, so its win rates don't move.

## Brake that builds up (Dec 8)

Nolan leaned to Brake only as the controls for everyone, with the brake reworked: every press was a full brake, so feathering through a corner was choppy. Now a press lifts first and builds to a full brake, a loose car can be saved with a stab of Brake, and a lift in the draft costs half. Brake only is the default (older settings that never picked a scheme move to it).

A gentler start to every brake costs time each corner, so the full brake went from 30 to 42 units/s². Before → after (the same seeds):

| | Before | After |
|---|---|---|
| 5-lap, 1,000 seeds | Rookie 85.2% P1.57, Pro 23.4% P2.87, Legend 6.9% P4.05 | Rookie 85.0% P1.56, Pro 23.1% P2.84, Legend 7.1% P3.95 |
| Full, 20 cars (60 seeds) | Rookie 100%, Pro 38%, Legend 23% | Rookie 98.3%, Pro 35%, Legend 23.3% |
| Full, 40 cars (60 seeds) | Rookie 67%, Pro 8%, Legend 0% | Rookie 71.7%, Pro 3.3%, Legend 0% |

With the build-up but the brake left at 30, 20-car Legend fell from 22% to 15% (100 seeds). 40-car Pro is 2 wins in 60 against 5 before; at 40 units/s² it was 6% on 100 seeds, so it's mostly noise, but it's the one to watch.

## No tire wear (Dec 8)

Nolan: tire wear was more confusing than fun, so it's gone (damage stays). The player's grip is always 1, nothing wears in the corners, the tire meter, the tire saving rating and `balance:tires` are gone, and the chassis shop gives handling (corner speed +0.2% a level) instead of slower wear.

Tires were most of what made Pro and Legend hard: a 5-lap Pro race starts at 0.92 + 0.08 × tire grip and fades from there, and Legend's falloff came on top. With no wear and nothing else changed (300 seeds): Rookie 84.0% (no change, it had no wear), Pro 23.0% → 71.7%, Legend 7.0% → 70.3%. So the Pro and Legend AI run faster:

| | Before | Now |
|---|---|---|
| Pro AI pace | 0.968–1.003 | 0.986–1.021 |
| Legend AI pace | 0.968–1.003 | 1.002–1.037 |

5-lap, 1,000 seeds: Rookie 85.2% P1.57, Pro 23.4% P2.87, Legend 6.9% P4.05. Without a late fade the bot holds second more, so Pro's average finish runs a little better at the same win rate; no pace landed both 20%+ wins and P3.0 (0.988 gave 17.5% P3.05, 0.982–0.992 with other spreads the same tradeoff), so the test's floor is P2.75. Full races (60 seeds, same seeds before and after): 20 cars Pro 32% → 38%, Legend 18% → 23%; 40 cars Pro 5% → 8%, Legend 2% → 0%. All inside their targets except 40-car Legend, which was at the bottom edge before too.

By track (`balance:tracks`, 40 seeds, 20 cars from P13; Pro and Legend, before → after) most tracks move by about the noise (±8 points), with the short tracks a little easier and some intermediates easier: The Handle Pro 28% → 65%, Legend 15% → 35%; Crossroads Pro 40% → 68%; Palmetto Pro 35% → 62%; Cedar Hollow Pro 20% → 8%; Granite Falls Pro 5% → 22%; Bayshore Pro 32% → 15%. Those are next to tune per track.

## Tracks

Three fictional tracks in `src/data/tracks.ts`. Lone Pine is the prototype's oval, so every target above still applies there.

| | Cedar Hollow (short) | Lone Pine (intermediate) | Bayshore (superspeedway) |
|---|---|---|---|
| Lap, lanes | 0.5 mi, 3 lanes (straight 110, radius 55) | 1.5 mi, 3 lanes (200, 95) | 2.5 mi, 4 lanes (420, 170) |
| Corner limit (`corner`) | ×0.92: brake hard | ×1 | ×1.1: flat out |
| AI corner share (`aiCorner`) | 0.98: the brake point is where you pass | 1 | 1 |
| Top speed cap (`topSpeed`) | none | none | ×1.015 for everyone, so the draft decides |
| Draft | 0.25 | 0.5 | 1.25 |
| Tire wear (removed Dec 8) | ×1.3: you tear through them | ×1 | ×0.2: they barely wear |
| Shown speed at base | 124 mph | 172 mph | 196 mph |

Tire wear is now spread over race distance (`tireWearDistance` 5,000 units, about 5 laps of Lone Pine) rather than laps, so a short track's many short laps wear the same as fewer long ones.

`npm run balance:tracks` (60 seeds each, 20 cars from P13, about 25,000 units of racing):

| | Cedar Hollow, 44 laps | Lone Pine, 25 laps | Bayshore, 13 laps |
|---|---|---|---|
| Rookie | 77% | 85% | 70% |
| Pro | 25% | 43% | 30% |
| Legend | 10% | 23% | 40% |

Tire wear by track follows Nolan's direction (Dec 4): superspeedways almost none, intermediates medium, short tracks heavy. With the always-on-the-gas bot over 25,000 units, tires end at 0–4% at Cedar Hollow (×1.6 and ×1.3 tried: Pro 13% / 25%, Legend 8% / 10%, so ×1.3), about 29% at Lone Pine and 85–87% at Bayshore (×0.2; Pro 30%, Legend 40%, no change from ×0.7). Rookie has no tire wear, so its numbers don't move.

How they got there (40–60 seeds each): with the intermediate's corner model, Cedar Hollow was nearly unwinnable (Rookie 5%) because the corners are 60% of a lap and the AI matched the player through them. Bayshore was a lock (Rookie, Pro and Legend all 97–100%) because flat-out corners let the player's ×1.06 Gas run away; a 1.0 cap flipped it to 0–13%, and 1.015 lands in between. Per-track targets come with the race length setting; Legend over Pro on Bayshore and Pro over target on Lone Pine (seeds 9000+; 31% on seeds 5000+) are next to tune.

### The regional tour's tracks (Phase 3)

Five more tracks for the career, each with its kind's tuning (corner, aiCorner, topSpeed, tire wear, draft) and its own size, banking and scenery. Quick race still offers the first three. Lap times are the bot's lap-to-lap time at 20 cars (10 seeds), trimmed by the same 1–4% the first three needed to land Short races on 5 minutes start included.

| Track | Kind | Size, lanes | Lap |
|---|---|---|---|
| Millbrook Fairgrounds | short | 0.4 mi, 3 (straight 95, radius 50), 12° | 6.0 s |
| Granite Falls Speedway | short | 0.6 mi, 3 (130, 60), 20° | 7.6 s |
| Red Mesa Raceway | intermediate | 1 mi, 3 (170, 80), 18° | 9.5 s |
| Harbor Lights Speedway | intermediate | 2 mi, 4 (260, 120), 24° | 14.7 s |
| Thunder Flats Superspeedway | superspeedway | 2.66 mi, 4 (450, 180), 33° | 22.8 s |

`npm run balance:tracks` with all eight (60 seeds, 20 cars from P13, about 25,000 units; the balance bot always pushes, so Pro and Legend on short tracks show what not saving tires costs):

| | Rookie | Pro | Legend |
|---|---|---|---|
| Cedar Hollow | 77% | 10% | 0% |
| Millbrook | 50% | 7% | 0% |
| Granite Falls | 87% | 5% | 0% |
| Lone Pine | 85% | 47% | 20% |
| Red Mesa | 92% | 47% | 13% |
| Harbor Lights | 100% | 32% | 18% |
| Bayshore | 70% | 32% | 38% |
| Thunder Flats | 82% | 37% | 33% |

Millbrook's tight turns make Rookie hard (50%), and Harbor Lights' fourth lane makes it easy (100%). Both go into the career balance pass along with short-track Pro and Legend, which should be measured with a tire-saving bot.

### Twenty tracks (Dec 8)

Nolan asked for tracks that parody real venues (South Beach, Windy City, Music City, his own dirt track The Handle). The eight tracks keep their ids and get new names; twelve are new. Most have their own outline (`shape`, built in `src/data/track-shapes.ts`), and the sim now reads each turn from it (`turnsOf` in `track.ts`):

- An arc is a turn when it is under `TURNS.wide` (3) × the track's tightest radius, so doglegs and a D-oval's curved frontstretch stay flat out. Arcs with under `TURNS.join` (2 units) of straight between them are one turn.
- A turn's corner limit is scaled by 1 + `perLog` (0.1) × ln(r ÷ the tightest r), at most `maxSpeed` (1.06): Pocono-style triangles and eggs get a slow turn and quicker ones.
- The bottom lane's shortcut uses the turn's radius, at least `shortcutRadius` (55). On the paperclip's real radius the bottom lane was 12% shorter than the top, and the bot won 20% on Rookie; with the floor, 83%.
- `laneSpread` (progressive banking, × `LINE.spread`): South Beach 1.25, the top lane carries a little more speed. At 1.0 Pro was 40%, 1.5 gave 57%, 1.25 53% (30 seeds each): the bot finds the fast lane and the AI doesn't.
- Shaped tracks keep the lap length their `straight` and `radius` give. Sunflower (`lone-pine`) and State Line (`cedar-hollow`) have no shape, so the balance test and the 5-lap targets don't move (the 200-seed test passes unchanged).
- Lap times (`lapSeconds`) are the bot's best lap at 20 cars × 1.035 (× 1.07 on superspeedways), the ratio the first three tracks had.

Tuned after the first pass: Blue Ridge corner 0.86 → 0.9 and wear ×1.4 → ×1.3, The Handle corner 0.9 → 0.92, Moonshine Hill wear ×1.6 → ×1.4, concrete tracks back to ×1 wear (First State Pro was 3%), Palmetto ×1.3 → ×1.15, South Beach 4 lanes → 3, Great Lakes' extra draft dropped (Pro 47% → 40%). Then turns 1 and 2 of a tri-oval or D-oval (two arcs with a short chute between) counted as two turns, so `join` became 0.3 × the radius and the triangle's fillets shrank so its short chute stays a straight; Tri-Peaks then ran easy (Pro 57%), so its corner went 0.95 → 0.94 (0.9: 13%, 0.93: 13%, 0.94: 30%).

`npm run balance:tracks` with all twenty (30 seeds, 20 cars from P13, about 25,000 units; before → after for the eight that existed, on the same seeds; the bot always pushes, so short-track Pro and Legend show what not saving tires costs):

| Track (id) | Laps | Rookie | Pro | Legend |
|---|---|---|---|---|
| State Line Motor Speedway (`cedar-hollow`) | 44 | 70% → 70% | 27% → 27% | 7% → 7% |
| Sunflower Speedway (`lone-pine`) | 25 | 87% → 87% | 30% → 30% | 20% → 20% |
| Sand Coast International Speedway (`bayshore`) | 13 | 20% → 20% | 30% → 33% | 23% → 23% |
| Yellowhammer Superspeedway (`thunder-flats`) | 12 | 27% → 30% | 20% → 20% | 23% → 20% |
| Peach State Motor Speedway (`peach-state`) | 24 | 27% | 13% | 20% |
| Queen City Motor Speedway (`queen-city`) | 25 | 87% | 23% | 23% |
| Neon Valley Speedway (`neon-valley`) | 25 | 90% | 33% | 27% |
| South Beach Speedway (`south-beach`) | 24 | 93% | 53% | 30% |
| Windy City Speedway (`windy-city`) | 25 | 83% | 27% | 13% |
| Music City Raceway (`music-city`) | 28 | 87% | 47% | 27% |
| Great Lakes International Speedway (`harbor-lights`) | 20 | 100% → 100% | 30% → 27% | 23% → 30% |
| Valley of the Sun Raceway (`red-mesa`) | 30 | 93% → 70% | 33% → 27% | 23% → 27% |
| Palmetto Raceway (`palmetto`) | 28 | 90% | 37% | 17% |
| First State Speedway (`first-state`) | 33 | 90% | 23% | 20% |
| Tri-Peaks Raceway (`tri-peaks`) | 16 | 100% | 30% | 17% |
| Crossroads Motor Speedway (`crossroads`) | 15 | 90% | 37% | 13% |
| Blue Ridge Speedway (`blue-ridge`) | 49 | 83% | 7% | 3% |
| Moonshine Hill Speedway (`millbrook`) | 50 | 57% → 83% | 13% → 3% | 3% → 0% |
| The Handle (`the-handle`), before it grew | 52 | 80% | 13% | 0% |
| The Handle (`the-handle`), Darlington size | 28 | 93% | 30% | 13% |
| Granite State Speedway (`granite-falls`) | 35 | 87% → 90% | 17% → 3% | 13% → 3% |

The Handle grew to Darlington's size (Dec 8, Nolan's ask): 0.33 → 1.37 miles (`straight` 180, `radius` 85, the same lopsided egg), so it runs as an intermediate with dirt's tire wear ×1.15 (×1.5 before, the short tracks' ×1.3 base). Size alone didn't help: wear is spread over the race's distance, so a bigger short track wore tires the same. With a new career's car (1.5 stars, the starter shop) in a 20-car tour field, Medium race, 30 seeds:

| The Handle, weak career car | Pro, always pushing | Pro, saving tires | Legend, always pushing | Legend, saving tires |
|---|---|---|---|---|
| Before (0.33 mi short track) | 0% wins, avg P20.5, 0% tires left | 3%, P8.1, 25% | 0%, P22.7, 0% | 0%, P11.4, 15% |
| Darlington size, ×1.15 wear | 20%, P7.1, 8% | 23%, P5.8, 21% | 10%, P14.9, 1% | 10%, P11.7, 9% |
| Darlington size, ×1.25 wear (not taken) | 10%, P9.1, 2% | 30%, P7.6, 13% | 3%, P18.9, 0% | 20%, P12.8, 3% |

Superspeedway numbers swing a lot at 30 seeds (pack racing). Intermediates on Pro run 23–53% (South Beach the high one), above the 20–30% target the 5-lap test checks at Sunflower; short tracks on Pro run 3–27% with the always-push bot. Both are for the career balance pass with a tire-saving bot.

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

## Cautions

`CAUTION` in tuning.ts. Pro and up only. A spin (from a dump) brings out the yellow, and so does a random incident: 1 in 600 per second on Pro and Legend at 20 cars, scaled by field size. None in the first 60 seconds of green after the start or a restart, and none once the leader has 4 laps or fewer to go. The caution laps aren't driven (Nolan, Dec 5): the race skips 2 laps (`laps`), and the field is lined up in running order like the start, double file, odd spots inside and even spots outside (18 units a row, the outside car 0.5 back), with no lane choice. Lapped cars stay a lap down at the back of their row spot. 5 seconds after the yellow (`restartSeconds`) the green drops after a 3-2-1, 10 units short of the line, and Gas timing gives the launch as at the start.

Skipping the caution laps takes 2 laps of racing away, so there's a little less time to come back after a restart: full races (table below) went Pro 41% → 37% at 20 cars and 11% → 8% at 40, Legend 23% → 20% and 7% → 4%, all still inside their targets. The 5-lap test can't have a caution and is unchanged (Rookie 84.0%, Pro 25.0%, Legend 8.0%).

Before that (Dec 4) the caution was driven: the field closed up behind a pacing leader for 1–3 laps and you picked inside or outside for the restart.

A caution erases the leader's gap, which helps a fast car from the back a lot. On 100 full races (seeds 5000–5099, 20 cars from P12) the first version, with 1 in 420 per second on both, took Pro from 31% to 43% and Legend from 13% to 30%. Making the AI faster to compensate didn't work (Pro +0.003 and Legend +0.007 AI pace put the 5-lap test at Pro 15%, Legend 2%), and an AI restart boost or no restart jump for the bot changed little. So cautions stay a comeback chance on Pro (its 20-car target moved from 25–40% to 30–45%) and are rare on Legend.

| 100 full races, 25 laps | 20 cars Pro | 20 cars Legend | 40 cars Pro | 40 cars Legend |
|---|---|---|---|---|
| Before cautions | 31%, P3.56 | 13%, P4.96 | 9%, P8.68 | 0%, P12.80 |
| Cautions (Pro 1/600, Legend 1/2000) | 41%, P3.21 | 16%, P4.81 | 11%, P8.40 | 2%, P11.75 |
| Cautions (both 1/600, driven) | 41%, P3.21 | 23%, P4.35 | 11%, P8.40 | 7%, P11.11 |
| Caution laps skipped, lined up like the start (now) | 37%, P3.11 | 20%, P4.80 | 8%, P8.97 | 4%, P11.59 |

About 0.4 cautions per 5-minute Pro race at 20 cars and 0.6 at 40. The 5-lap test can't have one (it's under 60 seconds), and it's unchanged: Rookie 84.0%, Pro 23.7%, Legend 7.0% on 300 seeds. By track at 20 cars (60 seeds), Pro: Cedar Hollow 18% → 22%, Lone Pine 42% → 47%, Bayshore 30% → 32%; Legend: 12% → 12%, 20% → 20%, 42% → 38%.

Nolan's call (Dec 4): cautions work like a normal race on every difficulty that has them, so Legend now gets them as often as Pro. That made Legend full races easier (20 cars 16% → 23%, 40 cars 2% → 7%), so its full-race targets moved to 12–28% and 2–10%, as Pro's did. Legend stays well under Pro, and the 5-lap test (no cautions) is unchanged at Rookie 84.0%, Pro 25.0%, Legend 8.0%.

## Wall

Since the swoop (Dec 9) a car too fast in the top lane pushes against the wall and scrubs speed like any loose car; it no longer hits it (the old `DAMAGE.wall*` constants are gone). Going in hot costs time, not the race.

## Fans, rep and rivals

`FANS` in `src/career/fans.ts`. A career starts with 500 fans and 60 rep (0 to 100). Fans per race: 600 for a win, 250 for a top 5, 120 for a top 10, 40 otherwise; +25% for a race with no contact and −150 for each car wrecked. There is no fan zone shop any more (Nolan, 2026-12-09): fans come from results, streaks and interviews. Rep: +3 for a clean race, −8 per car wrecked, −1 per contact past the second.

A car you wreck (hit it into a spin) or hit three times in a race becomes a rival for 4 races; another incident restarts the count. In the race (`rivals` in the config, `AI.rivalPace`) a rival never moves over, blocks on Pro and up at the grudge rate, and has +0.006 pace. Pro, 5-lap scenario (200 seeds), rivals picked from the cars ahead: none 25.0% (P3.04), one 21.5% (P2.98), three 20.5% (P3.16). Without the pace bonus, three rivals made no difference (27.0%), because blocking also slows the blocker.

Streaks (`STREAK`, `FanState.streak`; Nolan, 2026-12-09: momentum moves the fans, it isn't a morale stat). A top 10 adds one to a hot streak; a race where yours ended or you wrecked a car adds one to a wreck run; anything else resets it. From 3 top 10s in a row a race's fans get +25% per race of the streak (3rd +25%, 4th +50%, up to +100%). From 2 wrecks in a row each race costs 150 more fans per race of the run (2nd −150, 3rd −300, up to −600). Home shows "Hot streak 4" or "Wreck run 2" on the fans box.

Post-race interviews (`src/career/interview.ts`, Retro Bowl's press conference): after a new rival, a race you didn't finish, a win, a wreck run, a hot streak reaching 3 (then every 5th), a charge of 10 or more spots into the top 10, or beating a rival, one question with three answers. Answers move fans −50 to +300 and rep −4 to +4; rival answers end the feud or keep it going 2 races longer (`INTERVIEW.heatRaces`). Quiet races get none; the back arrow is "no comment".

Sponsor appeal (0 to 1): 0.5 × fans (full at 100,000) + 0.2 × rep + 0.3 × stars (0.5 to 5).

## Season points

`src/career/season.ts`. 40 for a win, 35 for second, then one less each spot down to 1 for 36th (NASCAR's table); 37th and back get 1 too. Leading at least one lap is worth 1 more. Ties in the standings go to wins, then top fives, then best finish. A driver knocked out on Legend is scored last.

## Facilities

`FACILITY` and `UPGRADE_COST` in `src/career/facilities.ts`. Level 5 is a neutral car (quick races); each level away from 5 changes the player's car by:

| Shop | Effect per level | Level 1 | Level 10 |
|---|---|---|---|
| Engine | top speed on Gas +0.15% | −0.6% | +0.75% |
| Chassis | corner speed +0.2%, draft bonus +3% | corner −0.8% | corner +1%, draft +15% |
| Body | damage taken −6% | +24% | −30% |

Buying a level costs $20k (level 2), 30k, 45k, 65k, 90k, 120k, 160k, 210k, then $270k for level 10.

Effect on the bot (5-lap scenario, 200 seeds; then 24 cars, 20 laps at Lone Pine, 40 seeds):

| | Kettle Creek start (3/3/2/2) | Neutral (5s) | All 10s |
|---|---|---|---|
| Rookie | 84.0% / 70% | 84.0% / 78% | 84.5% / 78% |
| Pro | 11.5% / 20% | 25.0% / 33% | 49.5% / 43% |
| Legend | 2.0% / 3% | 8.0% / 8% | 42.5% / 33% |

Speed is the sharpest lever: an engine step of 0.4% per level took Pro from 6% (start) to 63% (all 10s), so it was cut to 0.15%. Quick races don't set a car, so the balance test is unchanged (Rookie 84.0%, Pro 25.0%, Legend 8.0%).

**AI team cars** (Dec 8, Nolan): AI cars get pace from their team's shops too, `TEAM_CAR.perLevel` 0.15% per level of team rating (the four shops' average), measured from the average team of the field's five best drivers, so the front of the field runs as before. A series' best and worst teams are about 4 levels apart: 0.6% pace, half a star of driver (stars are 1.2% each). Quick races and career races both pass it; the balance test has no roster, so it's unchanged.

Bot at Lone Pine, Pro, full fields, 20 laps, from mid-grid (team car off → on): regional tour 29% → 30% wins (P2.8 → P2.4, 100 / 60 seeds), Truck 1% → 0% (P8.2 → P8.1), National 0% → 0% (P11.0 → P11.3), Premier 0% → 0% (P14.0 → P14.9). First tries: measured from the field's average team, the front got faster (regional 30% → 15%); from the best team, everyone else got slower (regional 29% → 35%).

Upkeep (`UPKEEP`): at the end of each season every shop gains 0.35 wear, plus another 0.35 if it hasn't been upgraded in 2 or more seasons. A full point of wear drops the shop a level (never below 1); upgrading clears the shop's wear. A shop nobody touches loses its first level after season 2, then about one every season and a half.

## Driver ratings

`DRIVER` in `src/career/driver.ts`. Ratings run 0 to 100 (Nolan, Dec 9) and set the stars, rounded down to the half star: 70 is 3 stars and each star is 12 points, so 52 is 1.5, 82 is 4 and 94 and up is 5 (`starsOf`). A new driver is 19 at 52 in every rating; 64 (2.5 stars) is the neutral car. The car effect is continuous, per 12 points away from 64:

| Rating | Effect per star |
|---|---|
| Track type (short, intermediate, superspeedway) | corner speed limit +0.3% (and the grid spot) |
| Drafting | draft bonus +4% |
| Racecraft | damage taken −5% |
| Restarts | launch timing windows +15% |

Growth: one unit of progress is half a star, 6 points. A race can't lift a rating past its difficulty's cap (`DRIVER.cap`: Rookie 75, Pro 90, Legend 100), and an easier race never pulls a higher rating down. From 90 up, gains come at 60% of the pace, shrinking to 10% at 100 (`slowFrom`, `slowStart`, `slowest`), so a Legend win at 90 is worth about 3 points and one at 97 about 1. A crew chief's boost is its stars × 0.2 in half stars at 12 points a star (a 5-star chief adds 12). Track type: win 1, top 3 0.7, top 5 0.5, top 10 0.3, top half 0.15. Drafting 0.2 per minute in the draft (0.5 a race at most). Racecraft 0.04 per pass (0.4 at most) less 0.05 per contact, down to −0.2. Restarts 0.15 per spot gained in the 10 s after a restart (0.5 at most). A season averaging in the back 40% of the field takes 0.6 (3.6 points) off each track-type rating. From age 35 the best rating drops 6 points each season, from 40 twice.

Effect on the bot (5-lap scenario, 200 seeds / 24 cars 20 laps at Lone Pine, 40 seeds):

| | Pro | Legend |
|---|---|---|
| Neutral car | 25.0% / 33% | 8.0% / 8% |
| New driver (1.5 stars) | 19.0% / 23% | 6.5% / 3% |
| 5-star driver | 42.5% / 38% | 34.5% / 28% |
| New driver, starting team | 7.0% / 8% (avg P6.8 of 24) | 0.5% / 0% |
| 5-star driver, all-10 team | 68.5% / 53% | 63.5% / 55% |

### Skill (outside the career)

`SKILL` in `src/skill/skill.ts`. Per race, per area it can judge, a score 1 to 100, capped by difficulty (Rookie 75, Pro 90, Legend 100). Track type: 70% pace, 30% finish. Pace is 75 at the field's best green lap and 10 points per 1% faster or slower (your lap × your car's speed setup, so upgrades don't count). Finish: 100 for a win down to 0 for last. Racecraft: 60 + 8 per pass a minute (1 on superspeedways, at most 30) − 12 per contact − 20 per car wrecked. Drafting (not on short tracks): 40 + 100 × share of the race in the draft. Restarts (with cautions): 60 + 10 per spot gained per restart. Each area is the plain average of its first 5 races, then each race counts a fifth. A race on a difficulty capped below an area's rating leaves it alone.

The bot on Pro and Legend (20 cars, 10 minutes, 6 seeds) scores about 60 to 85 per area: intermediates 60 to 85, superspeedways 72, short tracks 78, racecraft 70 to 86, drafting 61 to 91, restarts 60 to 78. Best brake aim is worth about 1% of lap time on a lone car (`tools/skill-probe`), 10 points of pace.

## Crew chiefs

`CREW_CHIEF` in `src/career/crew-chief.ts`. Four chiefs are on the market each season, 1 star up to the best on offer (3.5 at first). A chief adds 0.04% car speed per star (0.5% more at a track of their specialty type), works the car setup (Car setup), adds 20% of their stars (to the nearest half star) to the driver's rating in their specialty, and makes progress there grow 15% faster per star. Salary is 8 CC × stars² × the series' `pay` a season (Nolan, Dec 18: much dearer, and paid in full when you hire, mid-season too): 8 CC at 1 star, 72 at 3, 200 at 5 in the regional tour, 800 at 5 in the Premier Series. Hiring needs the whole season's salary in the bank (`hireChief`); there's no salary race by race. Each new season's salary is paid when it starts, at the new series' rate (`closeSeason`, `SeasonReport.chiefPaid`); if the money isn't there the chief leaves (`chiefLeft`) and the free half-star chief is back.

With a 2.5-star driver at an intermediate-specialty track (Pro, 5-lap scenario, 200 seeds): no chief 25.0% wins (P3.04), 3-star chief 27.0% (P2.85), 5-star chief 30.0% (P2.69).

## Sponsors

`SPONSOR` in `src/career/sponsor.ts`. A career starts with no sponsor. Sponsors pay only for goals, and only when the goal is met: there is no money per race. Offers set the Regular goal's pay from 4 to 16 CC in the regional tour (times the series' `pay`), by appeal (0 to 1) with a ±15% spread, for 1 to 3 seasons; three offers each off-season. The same spread sets the sponsor's `level` (0 to 1): Small below 0.34, Mid-size below 0.67, then Big.

Before each race the driver picks a goal on Deals (it stays picked; Regular to start). Every goal is a finish, worked out from the starting spot (the expected finish):

- **Easy:** 3 spots worse than the start, but never worse than 75% of the field (`easyFloor`; from 24th of 24 Easy was 24th or better, free money); pays 0.4 × the Regular pay.
- **Regular:** 75% of the start, at least one spot better than Easy; pays the Regular pay.
- **Hard:** 45% of the start, at least one spot better than Regular; pays 2 × the Regular pay.

A Big sponsor (level 1) moves Easy up 3 spots and Regular and Hard up 2 (in between, in proportion). Targets stay inside the field and stop at a win. Knocked out of the race, no goal counts. Pay rounds to whole CC, at least 1.

## Starting grid

No qualifying (`src/sim/grid.ts`, `GRID` in tuning.ts): score = 0.45 × team + 0.55 × stars (each scaled 0–1) + 0.35 × a seeded random number from −0.5 to 0.5, highest on pole. Over 500 seeds a 5-star driver on a level-9 team starts in the top two of four more than 90% of the time, and a 1-star rookie on a level-2 team almost never takes pole.

Form (Dec 16): in a career your grid stars move up to 1.25 either way with your last 3 finishes (a mid-field average is no change) (`CAREER.formRaces`, `formStars`), so a rookie who just ran 3rd doesn't start 24th of 24 again.

Until the career has teams, AI team ratings follow their stars and yours is level 6 with 3 stars. That puts your median start at P8 of 10, P13 of 20 and P22 of 40 (10th–90th percentile P5–10, P8–17, P12–32), close to the 60%-back start the balance tests use.

## AI

| Constant | Rookie | Pro |
|---|---|---|
| Pace | 0.955–0.995 × BASE (0.94–0.98 in the prototype) | 0.986–1.021 × BASE (0.968–1.003 with tire wear; 0.972–1.007 before driver styles) |
| Pace from rating | ±0.006 per star away from 3 stars | same |
| Draft bonus | ×1.03 at full strength, scaled by the track | same |
| Moves over after being pressured on its bumper | 0.6 s | 1.6 s |
| Bumped car speed boost | ×1.03 for 0.4 s | same |

### Legend

| Constant | Value |
|---|---|
| AI pace | 1.002–1.037 × BASE (0.968–1.003 with tire wear) |
| Moves over after you've been on its bumper | 2.2 s (× style) |
| Who blocks | Blockers and aggressive drivers, 0.6 chances a second |
| Grudge | A car you hit (side contact or a dump) holds a grudge for 25 s: it won't move over for you and blocks at 2 chances a second |
| AI dumps | AI cars can dump you (Pro: they lift in time) |

Before tire wear was removed: the first try (Legend AI pace 0.975, tire wear ×1.25) won 0.5% of races. Pace went to Pro's 0.968 and wear to ×1.12: 10.4% wins, avg P4.29 on 1,000 seeds (8.0%, P4.42 on seeds 1000–1199). Tire wear is the touchiest lever: ×1.0 gives 20%, ×1.1 gives 12%.

### Driver styles and ratings

Every AI driver has a star rating (0.5 to 5, half steps) and a style. The roster in `src/data/roster.ts` sets both; a race with no roster (the balance test) draws them from the seed: ratings mostly 2.5 to 3.5, styles 35% Clean, 25% Aggressive, 20% Blocker, 20% Rookie.

| Style | Moves over when you're on its bumper (× the base time, Pro and up) | Other |
|---|---|---|
| Clean | ×0.6 | |
| Aggressive | ×1.5 | Pace +0.002; looks 45 units ahead for a car to pass (others 30) |
| Blocker | ×1.3 | Pro and up: moves into your lane when you're 18–40 units back in the next lane and closing (2+ units/s faster, or in the draft). 1.2 chances a second, then waits 4 s |
| Rookie | ×0.5 | Pace swings ±0.5%; wanders to another lane about every 7 s |

On Rookie difficulty every car moves over after 0.6 s whatever its style, and nobody blocks.

**Stars mean the same in every series** (Nolan, Dec 7): a 3-star driver is one of the best in the regional tour and near the back in the Premier Series. Rosters: regional tour 1.5–3 (mostly 2–2.5), Truck 2–4, National 2.5–4.5, Premier 3–5 (`drawDrivers` bands in `series.ts`, with ±0.4 jitter). Every race with a roster passes `starPar` 2.4 and `starPace` 0.012 (`STAR_PAR`, `STAR_PACE` in `roster.ts`): pace +0.012 per star above 2.4, so the Premier field (average 4) runs about 2% faster than the tour's. The tour's ratings were halved toward 1.5 and the pace per star doubled, so its field spreads out as before. Races without a roster (the balance test) keep 3 stars and 0.006 a star, so they're unchanged.

Quick race, Lone Pine, 20 cars, 5 laps from P11, 200 seeds:

| | Before | After |
|---|---|---|
| Rookie | 27.5% wins, avg P3.91 | 33.0%, P3.79 |
| Pro | 0.5%, P7.25 | 0.5%, P6.89 |
| Legend | 0%, P8.23 | 1.0%, P8.20 |

Career (`npm run balance:economy`, 3 bot careers on Pro): the bot used to win 9 of its 11 Premier seasons. Now it wins 6 of 16, finishes 7th–14th in its first season of each new series, and takes 2 to 5 seasons in the Premier Series to win a title. Tried first: the same 0.006 a star (the tour got easier, and the bot still won 13 of 17 Premier titles).

**Lapped cars** move over after 0.3 s for any car lapping them, whatever their style. Gaps between cars are measured around the track, so a car a lap down is "ahead" of you on the track (drafting, blocking a lane, drawn on screen) while the running order still counts it a lap down. The board shows "+1 lap" instead of seconds.

## Spacing rules

- **Bumper to bumper:** cars stop at `CL + 0.4` center to center (they're essentially touching).
- **Tuck in:** an overlap up to 0.8 units is fixed in one tick (normal bumper riding). A bigger one, from merging just behind a car, eases out at 30 units/s (at least 0.8 per tick) instead of snapping, so there's no position pop.
- **Lane change is blocked** only when a car in the target lane is between 7 units behind and 9 units ahead of you. That's door-to-door overlap. Anything outside that window is visible on camera and fair game.
- **Camera:** 24 units behind, 10 high. Cars up to 8 units behind you draw see-through, and cars further back are hidden.

## How to run the balance check

```bash
npm run balance                      # 300 seeded races per difficulty, prints the table
BALANCE_RACES=1000 npm run balance   # more races for small changes
```

`npm test` runs the same check on 200 fixed seeds (1000 to 1199) and fails if Rookie or Pro leaves its target or time stuck behind slower cars passes 15 seconds. Seeded runs are repeatable, but a different set of 100–150 seeds can still swing by about ±8 points, so use 300+ before you trust a small change.

Seeded results on seeds 1000–1199. The prototype on the same seeds is Rookie 82.5% (avg P1.88), Pro 37.0% (avg P3.22).

| | Wins | Average finish | Stuck behind a slower car |
|---|---|---|---|
| Rookie, tuck-in | 82.5% | P1.88 | 11.7 s |
| Pro, tuck-in | 36.0% | P3.23 | 10.5 s |
| Rookie, with contact and damage | 83.0% | P1.86 | 11.7 s |
| Pro, with contact and damage | 28.0% | P4.27 | 9.6 s |
| Rookie, with driver styles | 82.5% | P1.95 | 11.6 s |
| Pro, with driver styles (AI pace 0.968) | 28.0% | P4.18 | 8.6 s |
| Rookie, Gas/Brake and corners | 80.5% | P1.67 | 10.3 s |
| Pro, Gas/Brake and corners | 20.5% | P3.96 | 11.0 s |
| Rookie, no slingshot, draft by track | 81.5% | P1.54 | 6.2 s |
| Pro, no slingshot, draft by track | 26.0% | P3.03 | 7.7 s |
| Rookie, AI 1.5% slower in corners (`AI.rookieCorner`) | 84.0% | P1.52 | 7.1 s |
| Pro, tracks added (no change on the intermediate) | 26.0% | P3.03 | 7.7 s |

Draft by track type, no slingshot, and ±0.006 pace per star on 1,000 seeds: Rookie 80.6% → 75.1% and Pro 22.6% → 18.7% at first; the Rookie AI pace floor went back from 0.962 to 0.955 and Pro tire wear on the gas from 1.2 to 1.1%/s, giving Rookie 82.2% (P1.60) and Pro 25.1% (P3.04). Pro's average finish is inside P3–P4 for the first time, and the balance test now checks Pro against its real target (20–30%, P3–P4.5). The prototype comparison is retired: the slingshot was the prototype's main passing tool.

Gas, Brake and corner limits (playtest feedback) on 1,000 seeds: Rookie 79.2% → 80.6% (avg P1.68), Pro 23.2% → 22.6% (avg P3.82, now inside P3–P4). Getting there took the Rookie AI pace floor from 0.94 to 0.962 and Pro tire wear on the gas from 1.7 to 1.2%/s; the bottom lane's extra wear and its shortcut made the first try Rookie 86% and Pro 18%.

Driver styles made Pro harder. On 1,000 seeds (1000–1999), Pro went from 20.9% wins to 16.1% with styles, so the Pro AI pace floor came down from 0.972 to 0.968, which put it at 23.2%. The 200-seed set above runs a few points hot compared with 1,000 seeds, so check big changes on 1,000.

Contact and damage brought Pro into its 20–30% target, but the average finish (P4.27) is now a little past P3–P4: a dump costs the bot a lot of spots. The Phase 1 rebalance looks at that along with the full-race targets.

The old unseeded harness still works: `node tools/sim-harness.js prototype/index.html 150`. It prints the win count, finishing distribution, average finish and average seconds stuck, for each difficulty.

## Car classes

`CAR_CLASSES` in `src/data/car-class.ts`. Each series races its own class, and `classTrack` sets the track up for it. Nolan (Dec 8): lower series cars have less power and are easier to drive, and the Premier car is faster by a good margin. So the classes climb a ladder:

| Class | Series | Power | Handling | mph shown | Draft |
|---|---|---|---|---|---|
| Stock car | Regional tour | ×0.84 | ×2 | ×0.91 | ×1 |
| Pickup | Truck Series | ×0.90 | ×1.6 | ×0.97 | ×1.35 |
| Stock car | National Series | ×0.95 | ×1.3 | ×1.03 | ×1.05 |
| Premier stock car | Premier Series | ×1 | ×1 | ×1.08 | ×0.95 |

- **Power** (`Track.power`, `baseSpeed` in race.ts): every speed in the race is BASE_SPEED × power, for every car, and acceleration (`ACCEL`) scales with it too. The brakes are the same in every class, so a slower car stops sooner and the brake point is easier to hit. The Premier car is the reference (power 1), so the balance tests, which run without a class, are unchanged.
- **Handling** (`Track.handling`, `looseMargin`): × the difficulty's `CORNER_FEEL` margin (how far over a turn's speed you can enter before the car goes loose: 5 units/s on the regional car against 2.5 on the Premier car, on Pro) and × `LINE.slideSeconds` (how long a loose car hangs on before it slides up). The AI never goes loose, so this only forgives the player's mistakes; the bot brakes perfectly and doesn't feel it.
- **Lap times:** `classTrack` divides the track's `lapSeconds` by power, so a race length still takes the same minutes (fewer, slower laps). Measured with the bot at Sunflower (`tests/car-class.test.ts`, `CLASS_LAPS=1`): best laps 12.80 s regional, 12.03 s Truck, 11.45 s National, 10.93 s Premier, so the Premier car laps about 17% quicker. Lap times and lap records from before this change don't compare across series.
- **mph shown:** `toMph` reads speed against the class's base speed, × the class's `mph` (power × 1.08), so the Premier car shows what it did before and the regional car about 16% less.

Tried and dropped: a corner grip bonus for the lower classes (×1.025 on the corner limit for the regional car) made the corners nearly flat out and let the bot run away (Pro at Lone Pine 27% → 77% with grip alone).

`npm run balance:classes`, 30 races per cell (seeds 9000+), 20 cars from P13, about 25 intermediate laps, neutral car. Win % and average finish, before → after the ladder (Premier is unchanged):

| Class | Pro State Line | Pro Sunflower | Pro Sand Coast | Legend State Line | Legend Sunflower | Legend Sand Coast |
|---|---|---|---|---|---|---|
| Stock | 17% P4.6 → 30% P3.7 | 20% P3.6 → 20% P2.7 | 13% P4.6 → 37% P4.3 | 13% P5.1 → 23% P4.0 | 13% P4.4 → 17% P4.3 | 27% P4.6 → 27% P4.4 |
| Truck | 7% P5.5 → 30% P3.9 | 27% P2.9 → 33% P3.4 | 27% P6.3 → 10% P7.3 | 20% P6.1 → 27% P4.5 | 20% P4.0 → 10% P4.7 | 20% P6.7 → 23% P7.2 |
| National | 17% P4.6 → 23% P4.1 | 20% P3.5 → 23% P2.2 | 23% P4.8 → 23% P5.0 | 13% P6.3 → 20% P5.2 | 17% P4.6 → 10% P4.6 | 40% P3.6 → 37% P4.3 |
| Premier | 20% P4.4 | 27% P2.6 | 23% P5.4 | 3% P5.9 | 10% P4.6 | 37% P3.8 |

At 30 races a cell, ±8 points is noise. Averaged over the three tracks, regional Pro goes from 17% to 29% wins (P4.3 → P3.6), Truck 20% → 24%, National 20% → 23%; Legend moves less (regional 18% → 22%). Slower cars change lanes and close gaps over less road (lane change rate, draft range and the dump speed are the same in every class), so even a perfect driver gains a little in the lower series. That's in the direction Nolan asked for, and a human gains more from the handling. In a career, each series' AI ratings and the player's shop still set most of the difficulty.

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
- Now (0.5 one series up, 0.15 two up, top-half rule): season 6, 6 and 5. The top-half rule didn't bind for the bot: each move came after a top-half season. The climb is set by how fast the driver's stars grow; at the low edge of the target, so the next economy pass should look at driver growth rather than contracts.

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

Prize money is `WINNER_PURSE` and `LAP_LED_SHARE` in `src/data/purse.ts`: the regional tour's winner takes $15,000 whatever the field size, last place 12% of that, on a curve that pays the top spots most, plus 1% of the winner's purse per lap led. Each series has a `pay` that scales its purse and its sponsor offers: regional 1, Truck 1.6, National 2.4, Premier 4. Quick races pay the regional tour's purse.

Targets: a mid-pack regional season pays about $90k–130k, two or three low shop levels; a top-3 regional season about $180k. The shop should still have levels to buy going into the Premier Series.

Measured with `npm run balance:economy` (3 bot careers on Pro, Short races, 10 seasons; the bot buys the cheapest level it can while keeping $25k, and takes the best ride):

| | Before | After |
|---|---|---|
| Mid-pack regional season income | $270k–340k | $96k–130k |
| Top-3 regional season | $440k–500k | $179k |
| Average shop level after the first regional season | 4.0–4.3 | 3.3 |
| Average shop level entering the Premier Series | 9.3 (one season of National) | 7.0–8.5 |
| Truck Series season income | $880k–1.07M | $270k–440k |
| Premier Series season income | $1.8–2.3M | $1.1–1.9M |
| Bank after 10 seasons | $8.7–11.0M | $4.8–5.7M |

The bot still maxes the shop in its first or second Premier season and banks money after that, with nothing left to buy. Upkeep costs it $540k every other season. Once the shop is maxed, a Pro bot wins most Premier titles: the all-10s car wins about half its races on Pro (see Facilities).

### Shop bills (Dec 5)

Shops above level 5 now cost money to run, every race: `RUNNING_COST` in `facilities.ts` is $400, 900, 1,600, 2,500 and 3,600 a race per shop at levels 6 to 10, times the series' `pay` (`shopBills`). A maxed shop costs $14,400 a race in the regional tour and $57,600 in the Premier Series ($1.15M a season). The garage shows the bill and the results screen takes it out with the crew chief's salary. The economy bot keeps 5 races of the bigger bill in the bank before it buys a level.

`npm run balance:economy` (3 careers, 10 seasons; the "before" run predates the superspeedway surge change, which only touches superspeedway races):

| | Before | After |
|---|---|---|
| Regional and Truck seasons | same | same (bills start above level 5) |
| National Series season income, net | $580k–800k | $550k–590k |
| Premier Series season income, net | $1.5–1.9M | $320k–760k |
| Bank after 10 seasons | $5.6–8.9M | $0.3–1.3M |
| Shop level in the Premier Series | 10 | 9.5–10 |
| Premier titles won by the Pro bot | 15 of 15 seasons | 9 of 11 seasons |

Money now runs tight at the top: keeping a maxed shop eats most of a Premier season's prize and sponsor money. The titles barely changed. Making higher series' cars better (the same shop worth less in the Premier Series) didn't change them either, so it's the driver side: a Pro bot with grown star ratings is too strong for Premier fields. Stronger AI drivers in the upper series came next (Dec 7, see Driver styles and ratings under AI).

## Draft, momentum and contact (Dec 9)

From Nolan's Draftmaster clip: the draft fades with the gap (`DRAFT`), superspeedways change lanes in about 0.75 s and carry momentum near top speed (`SUPER`), and a little contact isn't brutal any more (rubbing doors, hard bumps without a spin, softer slide-up hits; `DAMAGE`).

Restart scenario (`npm run balance`, 1,000 seeds), before → after: Rookie 85.0% P1.56 → 86.0% P1.55, Pro 23.2% P2.84 → 22.4% P2.85, Legend 6.9% P3.98 → 6.8% P3.99. Rookie sat at the top of its 75–85% band before this change too.

`npm run balance:pack` (20 seeds a cell, Pro and Legend, pole and mid-pack, 20 and 40 cars on all three superspeedways) moved only within noise (±11 points); lead changes rose a little (Sand Coast 20 cars Pro from the pole 6.3 → 7.5).

`npm run balance:tracks` (30 seeds, ±9 points is noise): most cells moved within noise. The intermediates where the bot won most of the time came down: Sunflower Pro 80% → 53%, Windy City Pro 77% → 53%, Palmetto Pro 67% → 50%. Sand Coast Pro went 17% → 43%.

## The chase-view race (Dec 11)

The race itself is now the 3D chase-view race in `src/chase/` (Nolan's pick, Dec 11). The lane race above still builds the grid and takes the result, so its numbers set starting spots and career scoring but no longer how a race drives. The numbers for the new race live in `src/chase/tuning.ts`.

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

**Real venues** (Nolan, Dec 16: "make them look and feel like the actual tracks"). Every oval's outline is built from its real venue's published straightaway lengths, turn radii and banking (`legs`, `eggLegs`, `threeTurns` in `src/data/track-shapes.ts`, the feet in comments in tracks.ts). Fixed on the way: Darlington's ends were swapped (turns 1 and 2 are the wide end), Pocono's straights were squashed to a third of their length by its turns, Phoenix's line is on the backstretch before the dogleg (since 2018), Talladega's is past the tri-oval toward turn 1 (`startAt`), and most tri-ovals and quad-ovals had the wrong proportions. The 3D race only (the lane race keeps its numbers): Sunflower runs Kansas's tri-oval (`chaseShape`; the lane race keeps the prototype oval for its balance targets), each turn has its own banking (`banks`: Pocono 14/8/6°, Darlington 25/23°, Phoenix 11/9°, Bristol 28°, tri-ovals and straights their own), which the view rolls through and which moves grip `gripPerDegree` a degree against the track's banking (`bankGrip` in banking.ts; the racing line plans on it), and Michigan (1.12), Talladega (1.06), Pocono (1.04) and Darlington (0.94) have their width. The longest laps the speedway and short templates are sized to went up (1500 → 1760, 760 → 920) so Pocono and Indianapolis are as long as Daytona and New Hampshire is longer than Dover, as they are. Laps a race runs follow (`chaseLapSeconds`). `tools/track-check/sheet` draws every outline with its turns, radii and banking.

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

**Damage by difficulty** (`CHASE.hurt`, Dec 16; Nolan's Rookie quick races at The Handle reached 61, 66 and 100 damage in three to five laps, and he quit them): how much damage slows your car. Rookie 0 (only for show, like the lane race), Pro 0.6, Legend 1. AI cars take it in full.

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

**Measured before the line** (`npx vitest run tools/chase-probe --silent=false`, 3 races a track, the test driver (skill 0.985) in your car from 13th of 24): a lone AI car hits no wall on any track. With the old AI the test driver finished 2nd to 13th in most Pro races. Now, on Pro, the 60 oval finishes average about 11th (best 1st, worst 24th), and on Legend about 13th: a clean driver a little under the limit holds station on Legend and gains a few spots on Pro. Win-rate targets by difficulty for this race aren't set yet; that is the next balance step, and the lane race's targets above don't apply to it.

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

Nolan: the slider is good, but on superspeedways it's too twitchy to stay in the draft. At 200 mph a thumb a few pixels off was a big sideways drift, and you had to hold the exact steer the banking needed. On pack tracks only, the car now follows the banking by itself and holds the lane you let go in (`steerKeep` 0.02 rad a meter, at most 0.03 rad), and the slider sets how far the nose points across the track: full lock `steerAngle` 0.11 rad (about 6 m/s sideways at top speed), reached at `steerGain` 3 a second. Still grip-limited (`overHands`). Other tracks are unchanged. AI cars and the balance bot (null input) aren't touched, so the balance numbers don't move.

`tools/chase-probe/hands` (a modelled thumb: corrects five times a second, a little off each time, sits on the bumper of the car ahead in its lane; 25 cars on Pro, three races a track, the old steering given the exact banking steer, which flatters it). Best thumb for each: off line 0.64/0.59/0.62 m to 0.43/0.35/0.42 m (Sand Coast, Thunder Flats, Peach State). The bigger change is how forgiving it is: with the old steering a thumb a little too eager (gain 0.25) fell to last every race and one a little too slow (0.03) ran 1.2 to 1.5 m off line; with the pack steering every thumb from 0.2 to 1.2 stayed 0.35 to 0.54 m off line and in the draft 30 to 54% of the time.


## Interviews (Dec 16)

`INTERVIEW` in `src/career/interview.ts` (Nolan: "add all 6"). Money is small on purpose: a regional win pays 15 CC.

- **Owner:** an answer that credits the team pays `ownerCash` (2) × the series' pay; an excuse costs the same. Regional 2 CC, Premier 8 CC.
- **Sponsor:** a clean, fan-friendly answer pays `sponsorShare` (25%) of the sponsor's Regular goal pay; a villain's answer holds the same back. Nothing without a sponsor.
- **Rivals:** a career rival drives the chase race's `aggressive` style (it used to keep its roster style); one that fired back in the press (`heated`) also races `heatStars` (0.3) stars better. Careers only, so the balance tests don't see it.
- **Points stories:** the cutoff bubble is the last `bubbleRaces` (3) before the Chase within `bubblePoints` (25) of the line; a title-fight question needs `closePoints` (20) or less behind. A bold quote comes back when the next race ends `burnedAt` (12th) or worse, or out.
