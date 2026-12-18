# The Chase

A mobile stock car racing game: Retro Bowl simplicity with real racing.
Start in a regional tour and race your way up to the big show.

- **Two thumbs:** steer with the left, Gas and Brake with the right, in a 3D chase view behind your car. Draft and bump.
- **Full races, short distances:** drive every lap, from the green flag to the checkered flag, in about 3, 6 or 10 minutes. Fields grow from about 24 cars to 40 as you climb.
- **Rookie to Legend:** a 7-year-old can win on Rookie, and racing fans can grind on Pro and Legend.

## Play it
Run `npm install` then `npm run dev` (Node 22.12 or newer) and turn your phone sideways. The live build is on Vercel.

Controls: slide a thumb on the left half to steer (or ← →), hold **Gas** far right (or ↑), **Brake** beside it (or Space).

## Repo map
| Path | What |
|---|---|
| `docs/GAME_DESIGN.md` | The game: pillars, race weekend, controls, career |
| `docs/BUILD_PLAN.md` | Tech stack, architecture, phased build plan with checklists |
| `docs/TUNING.md` | Balance numbers and targets |
| `src/chase/` | The race: the 3D chase view and its seeded sim |
| `src/career/` | The career: seasons, teams, sponsors, ratings, money |
| `tools/` | Probes and checks for tuning and screen fit |
| `CLAUDE.md` | Working rules for Claude Code |
