# The Chase: Game Design

*"The Chase" is the name. "Last 5 to Go" is the name of the prototype's restart-with-five-to-go scenario.* A mobile stock car racing game in the spirit of Retro Bowl: easy for a 7-year-old to pick up and win on Rookie, with enough depth to keep a serious racing fan coming back on Pro and Legend.

## Pillars

1. **Simple to play, deep to master.** Two thumbs: one picks the lane, the other holds the brake when it's needed. The car is always flat out, like Draftmasters; the skill is the line, above all timing the swoop down into each corner and back up out of it.
2. **Full races, short distances.** You drive every lap from the green flag to the checkered flag. Races are far shorter than the real thing: you pick Short, Medium or Long (about 5, 10 or 15 minutes).
3. **The career is the hook.** You start in a regional tour and work your way up to the top series. Rides, sponsors, rivals, driver ratings and team facilities give you a reason to race again.
4. **Close racing.** Racing is bumper to bumper and three wide. Passing comes from the draft, the bump and picking your lane, not from raw speed.
5. **Crisp retro look.** Low-poly, flat-shaded, chase camera, dusk and night races. It should look designed, not generated.

## Core loop

```
Race weekend → starting grid → race → finish → earn money, fans, points
     ↑                                              ↓
Next race  ←  facilities / ratings / sponsor goals / team contracts  ←
```

## Race weekend structure

Every race is a full race, driven live from start to finish. Nothing is simulated in the background.

| Part | What you do | Notes |
|---|---|---|
| **Starting grid** | No qualifying. The game sets the grid from ratings (see below) | You see your starting spot and why before the race |
| **Start** | Time the green-flag launch, pick a lane, survive lap 1 | Built in the prototype |
| **Green-flag runs** | Work through traffic and hit your swoop into every turn | Prototype mechanics, longer runs |
| **Cautions and restarts** | Incidents bring out the yellow; the caution laps are skipped and the field restarts double file like the start, odd spots inside and even spots outside | Pro and up |
| **Final laps** | Draft, bump and nail your corners to the win | The prototype's whole scenario |

**Starting grid.** There's no qualifying session. Each driver gets a grid score from:

- **Team rating:** the average of the team's facility levels (see Management layer).
- **Track-type rating:** the driver's star rating for this type of track (short, intermediate, superspeedway). It grows with results, so a driver who has won every race at one short track for years builds a high short-track rating.
- **A seeded random spread,** so the grid isn't the same every week.

The grid is sorted by score. A veteran with maxed-out ratings and a strong record at that kind of track will usually start on the pole or in the top 3. A rookie on a weak team in the Premier Series will usually start near the back. The same rules set the AI drivers' grid spots.

**Damage.** Contact hurts the car's aero, and the more you bump and bang, the more damage builds up and the slower you get for the rest of that race. On Legend, enough damage ends your race. Every car is fully repaired after every race, whatever happened.

**No pit stops, no tire wear, no fuel** (Nolan, 2026-12-08: tire wear was more confusing than fun). Damage stays: contact slows the car for the rest of the race.

**Race length.** The player picks Short, Medium or Long (about 5, 10 or 15 minutes). Each track scales its lap count to fit, so a short track runs more laps than a superspeedway.

**Field size** grows as you climb: about 24–30 cars in the regional tour up to 40 in the Premier Series.

## Controls

| Input | Action |
|---|---|
| **Low / High** (left thumb, or ← →) | Move down or up a groove. Each track has 3 or 4 lanes |
| **Speed** | Always flat out. There's no Gas button |
| **Brake** (right thumb, or Space / Shift / S) | A tap lifts, a hold brakes. For traffic, getting out of a box and the tight ends of short tracks |
| **Corners** | Each lane has a corner speed limit: the bottom is shortest but carries the least speed, the top carries the most speed but is longer. Come in too fast and the car goes loose, scrubs speed and slides up a lane, into anyone there; in the top lane it pushes against the wall (no crash) |
| **The swoop** | Drop a lane as a turn starts and the dive straightens it, so you carry flat-out speed in; drift back up past the middle of the turn to keep it on the way out. Dive late and you push up; dive early and you give up the straight. At some tracks (Crossroads, Tri-Peaks, Great Lakes, Music City, Granite State) the wall is a little faster down the straights, so the line is wall, bottom, wall |
| **Car setup** (before the race) | Five steps on Next race (and on the quick race menu): More low, Low, Balanced, High, More high. Each step makes the lanes on that side quicker through the turns. A strong crew chief makes your line quicker and keeps the rest of the track good; a green one gives your side a little and makes the far side hard to drive (all the way low can ruin a top groove). Leading, lean into the groove; from the back, set up the other way for a lane of your own to work the draft in. The AI field sets up by starting spot: the front for the groove, the back split. None on superspeedways |
| **Draft** (automatic) | Sit behind a car in its lane for a little extra speed. It's strong on superspeedways (pack racing) and weak on short tracks, where the field strings out. No slingshot |
| **Launch** | Hold Brake on the countdown and let go as the green flag drops for a jump |

**Spotter.** Every lane button shows *Clear* / *Car low* / *Car high*. Red arrows on screen show cars alongside, and a track map shows the whole field.

**Running order.** A compact board in the top-left corner, above the lane buttons, shows the race order live. It always shows the leader. If you're back in the pack, it also shows the two cars ahead of you and the two behind, each with its gap to you in seconds (for example "+0.4" and "−1.2"). When you're near the front, it shows the top five in order. Each row has the position, number, driver name and the sponsor color as a chip. Positions update as cars pass, with a short slide so you can see who moved. It flips to the right side with the left-handed layout.

## Difficulty

| | Rookie | Pro | Legend |
|---|---|---|---|
| Bad lane change | Spotter blocks it | Contact | Contact, possible spin or DNF |
| AI | Slower, moves over under pressure | Races hard, yields slowly | Blocks, holds grudges |
| Damage | Cosmetic | Lighter: hurts aero and costs speed | Heavier: hurts aero, costs more speed, can end your race |
| Target win rate (skilled player, from mid-pack) | ~80% | ~25–30% | ~10% |

## Career ladder

All series, teams and drivers are **fictional**. Real series names, logos and driver names need a license, so they never appear in the game.

| Tier | Series (working names) | Car | Season | Feel |
|---|---|---|---|---|
| 0 (later) | Karts / Sprint cars | Kart, winged sprint | 6 races | Tutorial, dirt flavor |
| 1 (update) | **Saturday Night Late Models** | Late model, 16–20 cars | 8 races | Short tracks, beating and banging |
| 2 | **Regional Stock Car Tour** (ARCA tier) | Stock car, 24–30 cars | 11 races | First trip to big tracks |
| 3 | **Truck Series** | Pickup, 32–36 cars | 14 races | Big draft, tight packs |
| 4 | **National Series** | Stock car, 36–38 cars | 17 races | Top teams scout you here |
| 5 | **Premier Series** | Premier stock car, 40 cars | 20 races, the last 6 the Chase | The big show |

**Season length** grows as you climb, from 11 races in the regional tour to 20 in the Premier Series.

**At launch:** tiers 2 to 5. The career starts in the regional tour; Saturday nights comes in an update.

**Team contracts:** before each season you pick your team, like picking a team to coach in Retro Bowl. The team board lists every team in your series and the one above (and any higher series where a team wants you), best first. Each team has 1 to 5 stars and a tier: Powerhouse, Contender, Midfield or Backmarker. Better teams want a better driver (stars, points finish, wins and sponsor appeal), so a rookie hears from the back of the field and the powerhouses open up as you improve; a locked team says what it takes ("Needs a 3½★ driver"). Contracts run 1 to 3 seasons. While one runs, only a stronger team or one a series up can buy you out. Team names are winks at real teams (a Penske nod is Captain's Racing, 23XI is 7/11 Racing), never the real names.

**Long-term goal (post-launch):** start your own team. This is the Retro Bowl "coach" layer: hire a crew chief, sign a teammate, manage money.

## Management layer (keep it light)

The feel to aim for is Retro Bowl's: player star ratings that grow as you play, plus team facilities you spend money on.

- **Money:** Chase Cash (CC), like Retro Bowl's coaching credits: small whole numbers (a career starts with 50 CC, a regional win pays 15). Race winnings plus sponsor bonuses. It buys facility levels.
- **Driver ratings:** 0 to 100 in six areas (short tracks, intermediates, superspeedways, drafting, racecraft, restarts), earned with race experience, and they set your stars (70 is three stars, 94 and up five). The difficulty caps them: Rookie 75, Pro 90, Legend 100, and 97 is elite. They go with you when you change teams.

  | Rating | What it does in a race | How it grows |
  |---|---|---|
  | Short track | Grid spot and a small grip bonus at short tracks | Finishes at short tracks |
  | Intermediate | Same, at intermediates | Finishes at intermediates |
  | Superspeedway | Same, at superspeedways | Finishes at superspeedways |
  | Drafting | More speed from the draft | Laps spent drafting and passes made from the draft |
  | Racecraft | Less speed lost in contact, quicker tuck-in after a pass | Clean passes |
  | Restarts | Wider window for a perfect launch | Positions gained on restarts |

- **Team facilities:** levels 1 to 10, bought with money. They belong to the team: a better team comes with a better shop, and the levels you paid for stay with the team you leave (they're still there if you go back).

  | Facility | Retro Bowl equivalent | What it does |
  |---|---|---|
  | Engine shop | Training facilities | Top speed |
  | Chassis shop | Training facilities | Handling (corner speed) and draft strength |
  | Body shop | Rehab facilities | Contact does less damage, so you lose less speed |

- **No fan zone** (Nolan, 2026-12-09): fans come from results, hot streaks and post-race interviews, so shop money all goes into the car.
- **Team rating:** the average facility level; it sets the team's stars on the team board.
- **Ratings go both ways.** Driver ratings move with wins and finishing positions, so a bad season can cost stars, and they decline with age late in a career.
- **Facilities need upkeep.** Each facility slips slightly at the end of every season, and more if it hasn't been upgraded in a long time, so money has to keep going into the shop.
- **Sponsors:** each sponsor has a goal, such as a top 10, leading a lap, or no contact. Hitting it pays a bonus.
- **Fans / Rep:** wins and clean racing grow your fans. Wrecking people costs rep and creates **rivals**.
- **Rivals:** AI drivers you've wrecked race you harder and won't give you room.
- **Crew chief:** hired and fired like Retro Bowl's coordinators. Each crew chief has a star rating, a specialty (a track type, drafting or racecraft) and a salary paid from your winnings. A good one does three things: a small car speed bonus from better setups (bigger with more stars), a boost to your driver rating in their specialty while they're on your team, and faster rating growth in that specialty. They also give race tips. Between seasons you can fire yours and hire from a short list of available crew chiefs.

## Tracks

Each track is defined by data: length, corner radius, banking, lane count, draft strength and scenery.

| Type | Example (fictional) | Racing style |
|---|---|---|
| Short track, ~0.5 mi | Riverbend Speedway | Bumping, brake points, few drafts |
| Intermediate, ~1.5 mi | Prairie Motor Speedway | Balanced, lane choice matters |
| Superspeedway, ~2.5 mi | Gulf Coast Superspeedway | Huge pack, draft-heavy |
| Road course (later) | — | Needs braking zones and a new control layer |

## Art and audio direction

- Landscape only. Pseudo-3D chase camera, pulled back so you see the pack, with one camera view for everyone.
- Low-poly, flat-shaded cars. You mostly see rear bumpers, so each car shows its sponsor's colors and mark on the rear bumper with a small number in the corner. The car ahead and cars alongside get a short name tag; rivals get a colored tag.
- Dusk or night lighting with light towers.
- Paint schemes: you pick a car number and colors. Sponsor logos are simple invented marks.
- Audio: engine pitch tied to speed, a spotter voice ("clear high!", "car low!", "white flag"), and a crowd swell on a pass for the lead.
- Haptics: a light tick on lane changes, a thud on contact, a pulse when you go loose in a corner.

## Monetization

None. The game is built mainly for its creator to play, so there is no paid version, no in-app purchase and no ads. Everything is unlocked, and the only goal is that it's fun.

## Open questions

- Is there a kart or sprint car prologue at launch, or post-launch? (Leaning post-launch.)
- Fictional names for the four launch series (working names above).
