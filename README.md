# Pixel Poker

Texas Hold’em with practice chips, solo training, private tables and ranked heads-up matches.
Based on [Jev Poker Tutor](https://github.com/Kundhan73/jev-poker-tutor) by Kundhan73.
The local coach works without API keys.
Ranked matches mark coaching and autoplay at the table.

## Run locally

Install Node.js 22, Bun 1.4.3 and Docker. Run `npm ci` and `npm run dev`.
Open http://127.0.0.1:5191. Vite serves the UI with HMR and proxies API and WebSocket requests to Bun on port 8790.
Run `npm run check` for lint, types, unused code and unit tests. Development uses an isolated PostgreSQL 16 database
that disappears when the process stops. For persistent data set `DATABASE_URL`
in `.env.local` and run `npm run dev:local` instead.
For Docker, voice credits and artwork see [LOCAL.md](LOCAL.md) and [ART.md](ART.md).

## Delivery

GitHub Actions checks lint, types, unit tests, PostgreSQL integration tests,
the SolidJS/Vite build and Compose. A successful main run requests a Dokploy
deployment via the repository secret `DOKPLOY_WEBHOOK`. The job verifies
the release fingerprint in both the live HTML and HTTPS `/health`.
The production proxy image includes its nginx configuration. Telegram uses
a separately pinned web image and does not follow main automatically.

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
| `lib/coach/analysis.ts` | Glues the math engine, opponent reads and grading together |
| `server/src/api/` | HTTP endpoints for coaching, owner access and connection tickets |
| `client/` | SolidJS browser entry, routes and client lifecycle |
| `server/src/index.ts` | Bun and Elysia: static files, API and WebSocket connections |
| `store/game.ts` | Solid signals: solo table, room updates and coaching loop |
| `server/src/rooms/` | Game server: seating, dealing, card privacy, timers, recovery |
| `server/src/database/`, `server/sql/` | PostgreSQL repository and migrations |
| `lib/room/` | Shared room protocol, card redaction, and per-browser player identity |
| `components/table/` | Table, action bar, coach panel and hand review |
| `components/cards/`, `components/arcade/`, `components/platform/` | Card artwork, controls and host SDK integration |

Use the coach for training in Pixel Poker. Respect the fair play rules of other platforms.
