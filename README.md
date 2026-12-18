# Pixel Poker

Texas Hold’em with practice chips, solo training, private tables and ranked heads-up matches.
Based on [Jev Poker Tutor](https://github.com/Kundhan73/jev-poker-tutor) by Kundhan73.
The local coach works without API keys. Optional Jev calls run on the server.
Ranked matches do not provide live advice.

## Run locally

Use Node.js 22 and PostgreSQL 16. Run `npm ci`, set `DATABASE_URL` in
`.env.local` for a dedicated database, then start `npm run dev:api` and
`npm run dev` in separate terminals. Open http://127.0.0.1:3000.
For Docker, voice credits and artwork see [LOCAL.md](LOCAL.md) and [ART.md](ART.md).

## Delivery

GitHub Actions checks lint, types, unit tests, PostgreSQL integration tests,
the Next.js build and Compose. A successful main run requests a Dokploy
deployment via the repository secret `DOKPLOY_WEBHOOK`. The job confirms
the request, not the rollout. Check the deployment log and HTTPS `/health`.

Use a Git source on main with `compose.production.yml`, a private random
hex `POSTGRES_PASSWORD` and `POKER_HOST` (hostname only). Do not register a
second push webhook. Keep the database volume and password across releases.
The external Traefik network must be attachable; match the trusted proxy
subnet in `deploy/traefik.conf` to that network before deploying.
See [staging](deploy/STAGING.md) for private test environments.

## Modules

| Path | Purpose |
| --- | --- |
| `lib/poker/` | Cards, 7-card evaluator, ranges, Monte Carlo equity, bet-size menu, EV model |
| `lib/game/index.ts` | Hold'em engine entry point shared by the client, trainer, league and room server |
| `lib/game/contracts.ts` | State, actions and engine interface for replacing the rules implementation |
| `lib/training/` | Solo progress, rewards and browser storage |
| `lib/game/bots.ts` | Five bot personalities |
| `lib/jev/` | Jev question builders, state payloads and the server-side SDK client |
| `lib/coach/analysis.ts` | Glues the math engine, opponent reads and grading together |
| `server/src/api/` | HTTP endpoints for coaching, owner access and connection tickets |
| `store/game.ts` | Zustand store: runs the solo table, applies room updates, and drives the coaching loop |
| `server/src/rooms/` | Game server: seating, dealing, card privacy, timers, recovery |
| `server/src/database/`, `server/sql/` | PostgreSQL repository and migrations |
| `lib/room/` | Shared room protocol, card redaction, and per-browser player identity |
| `components/table/` | Table, action bar, coach panel and hand review |
| `components/cards/`, `components/arcade/`, `components/platform/` | Card artwork, controls and host SDK integration |

Play-money practice only. Don't use real-time assistance tools on real-money poker sites.
