# Crew boards (online)

Friends compare Skill and lap times on crew boards (Nolan, 2026-12-08/09). No login: each
device makes a random id and secret (`thechase.online.v1`); a crew is a 6-letter code anyone
can join (`src/online/`).

## How it runs
- **Server:** one Vercel function, `api/chase.ts` (`POST /api/chase?op=hello|create-crew|join-crew|leave-crew|sync|board|week`). The logic is `src/online/server.ts`, which creates its tables on first use.
- **Database:** Postgres through the Vercel marketplace (Neon, free tier). The function reads `DATABASE_URL` (or `POSTGRES_URL`). Without one it answers 503 and the game says the boards aren't switched on yet; everything else works.
- **Phone apps:** call the live site (`LIVE_ORIGIN` in `src/online/client.ts`); the function answers CORS.
- **Dev:** `npm run dev` serves `/api/chase` itself on an in-memory Postgres (PGlite) that starts empty each run. Tests use PGlite too (`tests/online-server.test.ts`).

## Switching it on (once)
1. Vercel dashboard → the `thechase` project → Storage → Create Database → Neon (free) → connect it to the project for Production and Preview. That sets `DATABASE_URL`.
2. Redeploy (or push to main). The first call makes the tables.

## What is sent
After every race, if you're in a crew: your Skill (six areas, whole numbers), races counted, and
your personal best laps (Pro and Legend races only) per track and series. The server keeps the
best per player and returns any crew record the race set. Laps are checked for range only;
replaying the race on the server to catch made-up laps is a possible next step.

## Weekly race
One race a week, the same for everyone (Nolan, 2026-12-09): `weeklyRace(week)` in
`src/ui/weekly.ts` picks the track (each of the 20 once every 20 weeks), the series, the car
(a mid-pack driver) and the seed; Pro, Short, up to 20 cars. A week turns Monday 08:00 UTC
(`src/online/week.ts`). Run it as often as you like: the device keeps your best and tries
(`Online.week`) and posts it (`op=week`); the server keeps each player's best (finish, then
best lap) in `week_results`, accepts only the current week (2 h grace after it turns), and
every board carries `week: { index, rows, last }` (last week's winner). Like laps, results
are range-checked only.
