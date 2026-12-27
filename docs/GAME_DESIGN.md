# The Chase: Game Design

*"The Chase" is the name.* A mobile stock car racing game in the spirit of Retro Bowl: easy for a 7-year-old to pick up and win on Rookie, with enough depth to keep a serious racing fan coming back on Pro and Legend.

## Pillars

1. **Simple to play, deep to master.** Two thumbs: the left steers, the right works Gas and Brake. The view sits behind your car like every stock car game; the skill is the line, how much speed you carry into each turn and when you get back to the gas.
2. **Full races, short distances.** You drive every lap from the green flag to the checkered flag. Races are far shorter than the real thing: you pick Short, Medium or Long (about 3, 6 or 10 minutes).
3. **The career is the hook.** You start in a regional tour and work your way up to the top series. Rides, sponsors, rivals, driver ratings and team facilities give you a reason to race again.
4. **Close racing.** Racing is bumper to bumper and three wide where the track allows. Passing comes from the draft, the bump and the line, not from raw speed.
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
| **Start** | A rolling start: your car rolls on its own until the green, which comes just short of the line | |
| **Green-flag runs** | Work through traffic, hit your marks into every turn, use the draft | |
| **Cautions and restarts** | Incidents bring out the yellow; the caution laps are skipped and the field restarts double file in running order, and your car rolls on its own until the green | Pro and up |
| **Final laps** | Draft, bump and nail your corners to the win | |

**Starting grid.** There's no qualifying session. Each driver gets a grid score from:

- **Team rating:** the average of the team's facility levels (see Management layer).
- **Track-type rating:** the driver's star rating for this type of track (short, intermediate, superspeedway). It grows with results, so a driver who has won every race at one short track for years builds a high short-track rating.
- **A seeded random spread,** so the grid isn't the same every week.

The grid is sorted by score. A veteran with maxed-out ratings and a strong record at that kind of track will usually start on the pole or in the top 3. A rookie on a weak team in the Premier Series will usually start near the back. The same rules set the AI drivers' grid spots.

**Damage.** Contact hurts the car's aero, and the more you bump and bang, the more damage builds up and the slower you get for the rest of that race. On Legend, enough damage ends your race. Every car is fully repaired after every race, whatever happened.

**No pit stops, no tire wear, no fuel** (Nolan, 2026-12-08: tire wear was more confusing than fun). Damage stays: contact slows the car for the rest of the race.

**Race length.** The player picks Short, Medium or Long (about 3, 6 or 10 minutes). Each track scales its lap count to fit, so a short track runs more laps than a superspeedway.

**Field size** grows as you climb: about 24–30 cars in the regional tour up to 40 in the Premier Series.

## Controls

| Input | Action |
|---|---|
| **Steer** (left half of the screen, or ← → / A D) | Slide your thumb left and right. The car turns as hard as its grip allows; ask for more and it slides, scrubbing speed |
| **Gas** (far right, or ↑ / W) | Hold for speed. Stay hard on it through a slide and the car can spin |
| **Brake** (beside Gas, or Space / S) | Into the tight turns, in traffic and to save a slide |
| **The line** | Each oval has a quick line through its turns, worked out from its shape: the bottom on most, by the wall on a few (Neon Valley, South Beach, Windy City, Palmetto, State Line). Road courses have their own racing line with braking zones |
| **Car setup** (before the race) | Five steps on Next race (and on the quick race menu): More low, Low, Balanced, High, More high. Each step gives the car more grip on that side of the track and costs some on the other; a strong crew chief makes your side better and keeps the rest of the track good. Leading, lean into the quick line; from the back, set up the other way for a lane of your own. None on superspeedways or road courses. On Legend careers it's tight or loose instead: a setting you guess from the crew's call and change under cautions |
| **Draft** (automatic) | Tuck in behind a car for a tow. It's strong on superspeedways (pack racing and bump drafting) and weaker on smaller tracks, where the field strings out |

**On screen.** Position and lap, the running order by car number and driver name, a track map with Last and Best lap times, a small speed readout and car damage. No spotter or pass callouts: only Green, Caution and Final lap.

## Difficulty

| | Rookie | Pro | Legend |
|---|---|---|---|
| AI | Slower, gives you room | Races hard | Quickest, races for every spot |
| Cautions | None | A spin brings out the yellow | A spin brings out the yellow |
| Damage | Cosmetic | Lighter: costs some speed | Full: costs speed, and enough of it ends your race |

**First laps and pressure.** AI drivers race the first lap and the restarts for every spot: they close up, take gaps, hold their ground and cover, so the spots you gain there are earned. On the bigger ovals the field holds its two rows for that lap, so the inside isn't left open. After that, patience pays: stay on a driver's bumper and they may lock up and run wide, or spin and bring out the yellow. Weaker drivers and rookies crack sooner, stars rarely. Not on superspeedways, where bumper to bumper is how the draft works.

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
  | Drafting | Counts toward your stars | Time spent drafting |
  | Racecraft | Contact does less damage | Clean passes |
  | Restarts | Counts toward your stars | Positions gained on restarts |

- **Team facilities:** levels 1 to 10, bought with money. They belong to the team: a better team comes with a better shop, and the levels you paid for stay with the team you leave (they're still there if you go back).

  | Facility | Retro Bowl equivalent | What it does |
  |---|---|---|
  | Engine shop | Training facilities | Top speed |
  | Chassis shop | Training facilities | Grip (corner speed) |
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

Each track is data: kind, outline, banking, length and scenery. The 20 tracks are parodies of real venues with their real shapes, plus road courses.

| Type | Example | Racing style |
|---|---|---|
| Short track, ~0.5 mi | Blue Ridge Speedway | Bumping, braking, few drafts |
| Intermediate, ~1.5 mi | Sunflower Speedway | Balanced, the line matters |
| Superspeedway, ~2.5 mi | Yellowhammer Superspeedway | Huge pack, bump drafting |
| Road course | Seneca Hollow | Braking zones, rights and lefts, hills |

## Art and audio direction

- Landscape only. A 3D chase camera behind your car, the same view for everyone.
- Low-poly cars, one body per series, painted by the sponsor on the car's number, with numbers on the doors and roof.
- Each venue has its own look: time of day, grandstands, skyline and landmarks.
- Audio: engine pitch tied to speed, the pack, wind and the crowd, all synthesized.
- Haptics: a thud on contact.

## Monetization

None. The game is built mainly for its creator to play, so there is no paid version, no in-app purchase and no ads. Everything is unlocked, and the only goal is that it's fun.

## Open questions

- Is there a kart or sprint car prologue at launch, or post-launch? (Leaning post-launch.)
- Fictional names for the four launch series (working names above).
