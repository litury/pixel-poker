# Architecture

The SolidJS client connects to a Bun server over HTTP and WebSocket.
Web, Telegram and VK use separate frontends and share the room server.
PostgreSQL stores persistent data. The local coach evaluates hands without a hosted model.

## Development

Vite on port 5191 proxies API and WebSocket traffic to Bun on port 8790.
For persistent data, set `DATABASE_URL` in `.env.local` and use `npm run dev:local`.

## Delivery

[GitHub Actions](../.github/workflows/release.yml) checks pull requests and main.
In live registry mode, a successful main build publishes images and triggers Dokploy.
Verify the deployed revision on each frontend and the API.
See [operations](../deploy/OPERATIONS.md), [staging](../deploy/STAGING.md)
and [mobile builds](../MOBILE.md) for platform details.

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
