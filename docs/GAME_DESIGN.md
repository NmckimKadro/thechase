# The Chase: Game Design

*Working title, matching the repo name. "Last 5 to Go" is the name of the final-laps moment and the prototype.* A mobile stock car racing game in the spirit of Retro Bowl: easy for a 7-year-old to pick up and win on Rookie, with enough depth to keep a serious racing fan coming back on Pro and Legend.

## Pillars

1. **Simple to play, deep to master.** Two thumbs: one picks the lane, the other pushes. Everything else is timing.
2. **Play the moments, not the whole race.** A 200-lap race takes 3–5 minutes. The game simulates the boring parts and drops you in where races are won.
3. **The career is the hook.** You start on Saturday nights at a short track and work your way up to the top series. Rides, sponsors, rivals and upgrades give you a reason to race again.
4. **Close racing.** Racing is bumper to bumper and three wide. Passing comes from the draft, the bump and picking your lane, not from raw speed.
5. **Crisp retro look.** Low-poly, flat-shaded, chase camera, dusk and night races. It should look designed, not generated.

## Core loop

```
Race weekend → play 3–5 moments → finish → earn money, fans, points
     ↑                                              ↓
Next race  ←  upgrades / sponsor goals / ride offers  ←
```

## Race weekend structure

A race is simulated lap by lap in the background. The player drops into **moments**:

| Moment | What you do | Notes |
|---|---|---|
| **Qualifying** | One timed lap: pick your line, push through the corners | Optional on Rookie (auto-qualify mid-pack) |
| **Start / Restart** | Time the green-flag launch, pick a lane, survive lap 1 | Built in the prototype |
| **Green-flag run** | About 10 laps of working through traffic, managing tires | Prototype mechanics, longer stint |
| **Pit call** | A decision card, not driving: 4 tires, 2 tires, fuel only, or stay out | Track position vs. grip tradeoff |
| **Final laps** | The last 5 laps: draft, bump, slingshot to the win | The prototype's whole scenario |

The game picks which moments you get based on what happened in the simulated race: cautions create restarts, and a fuel-mileage finish creates a "save fuel" final run. Every race always ends with **Final laps**.

Between moments, a short ticker shows what happened ("Lap 87: caution for the #24, you're P9"), so the race still feels like a whole race.

## Controls

| Input | Action |
|---|---|
| **Low / High** (left thumb, or ← →) | Move down or up a groove. There are 3 lanes, and some tracks may get 4 |
| **Push** (hold, right thumb, or Space) | About 6% more speed, and it wears your tires (Pro and up) |
| **Draft** (automatic) | Sit behind a car in its lane and the meter fills. Bumping fills it faster |
| **Slingshot** | With a full meter, a lane change gives a big burst for about 1.7 seconds |
| **Launch** | Hold Push as the green flag drops for a jump |

**Spotter.** Every lane button shows *Clear* / *Car low* / *Car high*. Red arrows on screen show cars alongside, and a track map shows the whole field.

## Difficulty

| | Rookie | Pro | Legend |
|---|---|---|---|
| Tire wear | Off | On | Aggressive, with falloff late in a run |
| Bad lane change | Spotter blocks it | Contact | Contact, possible spin or DNF |
| AI | Slower, moves over under pressure | Races hard, yields slowly | Blocks, holds grudges |
| Fuel | Off | Simple | Fuel-mileage finishes |
| Damage | Cosmetic | Costs speed | Can end your race |
| Target win rate (skilled player, from P7) | ~80% | ~25–30% | ~10% |

## Career ladder

All series, teams and drivers are **fictional**. Real series names, logos and driver names need a license, so they never appear in the game.

| Tier | Series (working names) | Car | Season | Feel |
|---|---|---|---|---|
| 0 (later) | Karts / Sprint cars | Kart, winged sprint | 6 races | Tutorial, dirt flavor |
| 1 | **Saturday Night Late Models** | Late model | 8 races | Short tracks, beating and banging |
| 2 | **Regional Stock Car Tour** (ARCA tier) | Stock car | 10 races | First trip to big tracks |
| 3 | **Truck Series** | Pickup | 10 races | Big draft, tight packs |
| 4 | **National Series** | Stock car | 12 races | Top teams scout you here |
| 5 | **Premier Series** | Premier stock car | 12 races + playoffs | The big show |

**Moving up:** after each season, teams in the next tier make **ride offers** based on wins, top-fives, rep and sponsor appeal. You can also stay put and build your rep.

**Long-term goal (post-launch):** start your own team. This is the Retro Bowl "coach" layer: hire a crew chief, sign a teammate, manage money.

## Management layer (keep it light)

- **Money:** race winnings plus sponsor bonuses. It buys upgrades.
- **Upgrades:** Engine (top speed), Aero (draft strength), Chassis (tire wear and grip), Pit crew (pit-call time). Five levels each, reset or carried over when you change teams.
- **Sponsors:** each sponsor has a goal, such as a top 10, leading a lap, or no contact. Hitting it pays a bonus.
- **Fans / Rep:** wins and clean racing grow your fans. Wrecking people costs rep and creates **rivals**.
- **Rivals:** AI drivers you've wrecked race you harder and won't give you room.
- **Crew chief (tier 3+):** gives a pit-call recommendation and adds a small bonus.

## Tracks

Each track is defined by data: length, corner radius, banking, lane count, tire wear, draft strength and scenery.

| Type | Example (fictional) | Racing style |
|---|---|---|
| Short track, ~0.5 mi | Riverbend Speedway | Bumping, tires, few drafts |
| Intermediate, ~1.5 mi | Prairie Motor Speedway | Balanced, lane choice matters |
| Superspeedway, ~2.5 mi | Gulf Coast Superspeedway | Huge pack, slingshot-heavy |
| Road course (later) | — | Needs braking zones and a new control layer |

## Art and audio direction

- Pseudo-3D chase camera, low-poly flat-shaded cars with numbers on the roof, and dusk or night lighting with light towers.
- Paint schemes: you pick a car number and colors. Sponsor logos are simple invented marks.
- Audio: engine pitch tied to speed, a spotter voice ("clear high!", "car low!", "white flag"), and a crowd swell on a pass for the lead.
- Haptics: a light tick on lane changes, a thud on contact, a pulse on the slingshot.

## Monetization (decision pending)

Follow the Retro Bowl model: free to play, with a one-time **Unlimited** purchase that unlocks unlimited upgrades and paint schemes and removes ads. **No pay-to-win speed.**

## Open questions

- Final game name ("The Chase" for now).
- Is it 3 or 4 lanes on superspeedways?
- Is there a kart or sprint car prologue at launch, or post-launch?
- How long is a season at launch (8 races per tier vs. a shorter path to the top)?
