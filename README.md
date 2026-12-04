# The Chase

A mobile stock car racing game: Retro Bowl simplicity with real racing.
Start in a regional tour and race your way up to the big show.

- **Two thumbs:** pick a lane, work the gas and brake into the corners. Draft and bump.
- **Full races, short distances:** drive every lap, from the green flag to the checkered flag, in about 5, 10 or 15 minutes. Fields grow from about 24 cars to 40 as you climb.
- **Rookie to Legend:** a 7-year-old can win on Rookie, and racing fans can grind on Pro.

## Play it
Run `npm install` then `npm run dev` (Node 22.12 or newer) and turn your phone sideways. For now the game is the prototype's **"Last 5 to Go"** scenario: a restart with five laps left, starting 7th. The original single-file prototype is still at `prototype/index.html`.

Controls: **Low / High** buttons or ← →, hold **Gas** or Space, hold **Brake** or Shift. Brake before the corners: each lane has a corner speed limit.

## Repo map
| Path | What |
|---|---|
| `docs/GAME_DESIGN.md` | The game: pillars, race weekend, controls, career |
| `docs/BUILD_PLAN.md` | Tech stack, architecture, phased build plan with checklists |
| `docs/TUNING.md` | Balance numbers and win-rate targets |
| `prototype/index.html` | Current chase-cam prototype (single file) |
| `prototype/topdown-v1.html` | First top-down prototype, kept for reference |
| `tools/sim-harness.js` | Runs hundreds of headless races with a bot to check balance |
| `CLAUDE.md` | Working rules for Claude Code |

## Status
**Phase 0** in progress: the sim, game loop and renderer run in TypeScript; next are the balance test port, CI and phone builds (see the build plan).
