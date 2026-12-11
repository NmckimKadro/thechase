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

## Race log
Every finished race is logged (Nolan, 2026-12-11: track every run and tune each track from
them): `runOf` in `src/chase/run-log.ts` records the track, series, difficulty, start and
finish, your every green lap, the field's best and middle best lap, the margin to the winner
(or back to second) and each AI car's stars, best and average lap and gap at your flag. The
device keeps the last 60 under `thechase.runs.v1`, and each run is posted with no sign-in
(`op=run`, the device's random id only; every field is range-checked by `cleanRun`) into the
`runs` table. `GET /api/chase?op=pace` reads it back: runs counted, a table by track and
difficulty (your best lap less the field's best and less the middle car's, average margin and
finish; `paceTable`) and the newest 40 runs. A negative lap gap means players are quicker
than the AI there. The tutorial isn't logged and hands-free `?bot` runs aren't posted.

What a run carries beyond the laps (`drive`, from `src/chase/trace.ts`, which `stepChase` feeds):
your best lap cut into 64 sectors from the start line (speed, meters outside the centerline,
share on full gas, share on the brake), the fastest AI lap's speed by sector, each turn's
slowest speed for you and for that AI car and how far before it you braked, the shares of
green time on full gas, coasting and braking, seconds sliding and on the grass, wall hits,
your place at each lap's end, and the device's frame rate (average, and the share of frames
under 45 a second). A race is posted after every lap you finish (`state: 'live'`), when you
leave or restart it (`quit`) and at the flag (`done`) under one `id`, and the server keeps the
newest copy (`runs.run_id`), so a race left after one lap still counts. The pace table adds
average gas and brake shares, slide seconds and your turn speed less the AI's; margin and
finish count finished races only.
