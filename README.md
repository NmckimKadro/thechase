# The Chase

A mobile stock car racing game: Retro Bowl simplicity with real racing.
Start on Saturday nights at a short track and race your way up to the big show.

- **Two thumbs:** pick a lane, hold to push. Draft, bump, slingshot.
- **Moments, not marathons:** a full race in 3–5 minutes. The game simulates the long green-flag runs and drops you in for restarts, pit calls and the last 5 laps.
- **Rookie to Legend:** a 7-year-old can win on Rookie, and racing fans can grind on Pro.

## Try the prototype
Open `prototype/index.html` in any browser (it works on a phone). The prototype is the **"Last 5 to Go"** moment: a restart with five laps left, starting 7th.

Controls: **Low / High** buttons or ← →, hold **Push** or Space.

## Repo map
| Path | What |
|---|---|
| `docs/GAME_DESIGN.md` | The game: pillars, moments, controls, career |
| `docs/BUILD_PLAN.md` | Tech stack, architecture, phased build plan with checklists |
| `docs/TUNING.md` | Balance numbers and win-rate targets |
| `prototype/index.html` | Current chase-cam prototype (single file) |
| `prototype/topdown-v1.html` | First top-down prototype, kept for reference |
| `tools/sim-harness.js` | Runs hundreds of headless races with a bot to check balance |
| `CLAUDE.md` | Working rules for Claude Code |

## Status
Prototype done. Next up: **Phase 0**, porting to TypeScript + Vite (see the build plan).
