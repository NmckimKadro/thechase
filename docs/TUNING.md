# Tuning

The current balance numbers from the prototype, and the targets the balance test checks.

## Targets (prototype scenario: 5 laps, starting P7 of 10)

These targets cover the prototype's restart-with-five-to-go scenario. The game now runs full races with fields of 24 to 40 cars, so Phase 1 redefines the targets for full races at 20 and 40 cars (see BUILD_PLAN.md).

Measured with the bot driver in `tools/sim-harness.js`. The bot holds Push (in Pro, it saves tires below 30% until the last lap) and changes to the most open lane when it's within 22 units of the car ahead.

| | Target win rate | Target average finish | Prototype (150 races) |
|---|---|---|---|
| Rookie | 75–85% | P1.5–P2.5 | 80–84% wins, avg P1.6–2.1 |
| Pro | 20–30% | P3–P4 | 29–40% wins, avg P3.1–3.2 (a little hot: tune down in Phase 1) |
| Legend | 5–12% | P4–P5 | not built |

Time spent stuck behind a slower car should stay **under ~15 seconds** of a ~57-second, 5-lap run. The first prototype was at 44 seconds, and that's what made it feel impossible.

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
| Push speed | ×1.06 |
| Draft speed (behind a car, gap < 45) | ×1.04 |
| Slingshot | ×1.16 for 1.7 s |
| Bump-draft (pushing on a bumper) | ×1.03, meter fills at 80/s |
| Draft meter fill / decay | 55/s while drafting, 12/s otherwise |
| Launch boost (perfect / good) | ×1.08 for 1.3 s / 0.9 s, doubled acceleration |
| Grip (Pro) | 0.92 + 0.08 × tire% |
| Tire wear (Pro) | 1.7%/s pushing, 0.3%/s otherwise |
| Contact (Pro) | You ×0.72 speed, them ×0.92, −8% tires, 0.7 s wobble |

## Contact and damage

Damage runs from 0 to 100 and builds with every hit over a race. It's always fully repaired after the race. Damage slows the player's car by `damage% × aero` at full damage.

| Constant | Rookie | Pro | Legend |
|---|---|---|---|
| Damage taken (× base) | ×1 (cosmetic only) | ×0.7 | ×1 |
| Top-speed loss at 100% damage | none | 6% | 9% |
| Can end your race at 100% | no | no | yes |

| Contact | Value |
|---|---|
| Side contact (bad lane change) | +14 damage |
| Bump vs. dump | Closing faster than 20 units/s when you hit the car ahead is a dump; slower is a bump (bump-draft, no damage) |
| Dump damage | 6 + 0.8 × closing speed |
| Dump effect | Car hit ×0.8 speed (and spins for 0.9 s on Pro and Legend), hitter ×0.9 |
| Who can dump | You can dump anyone. AI cars only dump you on Legend; elsewhere they lift in time |

## AI

| Constant | Rookie | Pro |
|---|---|---|
| Pace | 0.94–0.98 × BASE | 0.972–1.007 × BASE |
| Draft bonus | ×1.03 | ×1.03 |
| Moves over after being pressured on its bumper | 0.6 s | 1.6 s |
| Bumped car speed boost | ×1.03 for 0.4 s | same |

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

`npm test` runs the same check on 200 fixed seeds (1000 to 1199) and fails if Rookie leaves its target, Pro leaves the interim 20–45% band, or Rookie drifts more than 5 points from the prototype on the same seeds. Pro is no longer compared with the prototype: contact damage changed it on purpose. Seeded runs are repeatable, but a different set of 100–150 seeds can still swing by about ±8 points, so use 300+ before you trust a small change.

Seeded results on seeds 1000–1199. The prototype on the same seeds is Rookie 82.5% (avg P1.88), Pro 37.0% (avg P3.22).

| | Wins | Average finish | Stuck behind a slower car |
|---|---|---|---|
| Rookie, tuck-in | 82.5% | P1.88 | 11.7 s |
| Pro, tuck-in | 36.0% | P3.23 | 10.5 s |
| Rookie, with contact and damage | 83.0% | P1.86 | 11.7 s |
| Pro, with contact and damage | 28.0% | P4.27 | 9.6 s |

Contact and damage brought Pro into its 20–30% target, but the average finish (P4.27) is now a little past P3–P4: a dump costs the bot a lot of spots. The Phase 1 rebalance looks at that along with the full-race targets.

The old unseeded harness still works: `node tools/sim-harness.js prototype/index.html 150`. It prints the win count, finishing distribution, average finish and average seconds stuck, for each difficulty.
