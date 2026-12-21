import { Elysia, t } from "elysia";
import { roomDirectory } from "./roomDirectory";
import { createTickets } from "./auth";
import {accountLink} from "./auth/link";
import {portraits} from "./auth/portrait";
import {daily} from "./api/daily";
import { apiRoutes } from "./api";
import { plusHandler } from "./api/plus";
import {collect,counters} from "./api/metrics";
import { connectAsync } from "./database";
import { PokerRoom } from "./rooms";
import { messageLimit } from "../../lib/room/limits";
import {LEAGUE} from "../../lib/room/league";


const port = Number(process.env.API_PORT ?? 5191);
if (process.env.NODE_ENV === "production" && !process.env.APP_ORIGINS) throw new Error("Missing APP_ORIGINS");
const origins = new Set((process.env.APP_ORIGINS ?? "http://127.0.0.1:" + port).split(","));
if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
const rooms = new Map<string, PokerRoom>();
const database = await connectAsync(process.env.DATABASE_URL, fail,
  () => rooms.get(LEAGUE)?.refreshVisibility(),
  (_player, _slot) => rooms.get(LEAGUE)?.updateAvatar(_player, _slot));
const { getRoom, quickTable } = roomDirectory(rooms, database, fail);
const photos = portraits();
const tickets = createTickets(database);
type Entry = NonNullable<ReturnType<typeof tickets.consume>>;
interface Client {
  room: PokerRoom;
  connection: Parameters<PokerRoom["connectAsync"]>[0];
  entry: Entry;
  release: ReturnType<typeof photos.register>;
  queued: number;
}
const entries = new WeakMap<Request, Entry>();
const clients = new Map<string, Client>();
const limited = messageLimit();
const limits = new Map<string, number>();
const reset = setInterval(() => limits.clear(), 30000);
const routes = apiRoutes(tickets.issueAsync, async () => {
  await database.healthAsync();
  return Response.json({ ok: true, rooms: rooms.size, connections: clients.size, runtime: Bun.version });
}, collect(database.metricAsync), counters(database.countAsync), accountLink(database), daily(database),
database.progress, database.training, plusHandler(database, process.env.DATABASE_URL));

async function handleAsync(_request: Request) {
  const path = new URL(_request.url).pathname;
  const handler = routes.get(_request.method + " " + path);
  if (!handler) return new Response(null, { status: 404 });
  if (_request.method === "POST") {
    const limit = ["/api/metrics", "/api/counters"].includes(path) ? 256 : 65536;
    const body = await _request.arrayBuffer();
    if (body.byteLength > limit) return new Response(null, { status: 413 });
    _request = new Request(_request.url, { method: "POST", headers: _request.headers, body });
  }
  const response = await handler(_request);
  response.headers.set("cache-control", "no-store");
  return response;
}

for (const code of await database.activeAsync()) getRoom(code);
await Promise.all([...rooms.values()].map(_room => _room.ready()));
const app = new Elysia({
  serve: { maxRequestBodySize: 65536 },
  websocket: { maxPayloadLength: 4096, backpressureLimit: 524288, closeOnBackpressureLimit: true, idleTimeout: 120 }
})
  .onRequest(({ request, status, server }) => {
    const origin = request.headers.get("origin");
    if (origin && !origins.has(origin)) return status(403);
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/api/") && !path.startsWith("/ws/")) return;
    const address = process.env.TRUST_PROXY === "true" ? request.headers.get("x-real-ip") : server?.requestIP(request)?.address;
    const key = String(address) + (path === "/api/unlock" ? ":unlock" : ":api");
    const hits = (limits.get(key) ?? 0) + 1;
    if (hits > (key.endsWith(":unlock") ? 8 : 240) || limits.size > 20000) return status(429);
    limits.set(key, hits);
  })
  .onError(({ error, status, code }) => {
    if (error instanceof SyntaxError || code === "VALIDATION") return status(400);
    if (code === "NOT_FOUND") return status(404);
    console.error("Ошибка запроса", code);
    return status(500);
  })
  .get("/health", ({ request }) => handleAsync(request))
  .get("/api/*", ({ request }) => handleAsync(request))
  .get("/api/portrait/:id", async ({ path, status }) => {
    const image = await photos.read(path);
    if (!image) return status(404);
    return new Response(new Uint8Array(image), { headers: {
      "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff"
    } });
  })
  .all("/api/*", ({ request }) => handleAsync(request), { parse: "none" })
  .ws("/ws/:code", {
    params: t.Object({ code: t.String({ pattern: "^([A-Z0-9]{5}|ranked-v1|QUICK-PLAY|QUICK-DEEP)$" }) }),
    query: t.Object({ ticket: t.String() }),
    beforeHandle({ request, params, query, status }) {
      if (!origins.has(request.headers.get("origin") ?? "")) return status(403);
      const entry = tickets.consume(query.ticket, params.code);
      if (!entry) return status(401);
      entries.set(request, entry);
    },
    open(_socket) {
      const entry = entries.get(_socket.data.request);
      if (!entry) return _socket.close(1008);
      entries.delete(_socket.data.request);
      const room = entry.room.startsWith("QUICK-")
        ? quickTable(entry.player, entry.room === "QUICK-DEEP") : getRoom(entry.room);
      const raw = _socket.raw;
      const connection = {
        token: entry.player, profile: entry.identity.profile,
        socket: {
          get readyState() { return raw.readyState; },
          get bufferedAmount() {
            return "getBufferedAmount" in raw && typeof raw.getBufferedAmount === "function"
              ? Number(raw.getBufferedAmount()) : 0;
          },
          send(_payload: string) { raw.send(_payload); },
          terminate() { raw.terminate(); }
        }
      };
      clients.set(_socket.id, { room, connection, entry, release: photos.register(entry.identity), queued: 0 });
      room.enqueue(() => room.connectAsync(connection));
    },
    message(_socket, _message) {
      const client = clients.get(_socket.id);
      if (!client || client.queued >= 16 || limited(client.connection.token, Date.now())) return _socket.close(1008);
      if (!_message || typeof _message !== "object" || ArrayBuffer.isView(_message)) return _socket.close(1003);
      if (!("type" in _message) || typeof _message.type !== "string") return;
      const { connection, room, entry } = client;
      client.queued++;
      room.enqueue(async () => {
        try {
          if (_message.type === "portrait") {
            if (connection.socket.readyState !== 1) return;
            const next = entry.refresh(_message);
            client.release?.();
            client.release = photos.register(next);
            connection.profile = next.profile;
            await room.refreshPortraitAsync();
          } else {
            await room.messageAsync(connection, _message as Parameters<PokerRoom["messageAsync"]>[1]);
          }
        } finally {
          client.queued--;
        }
      });
    },
    close(_socket) {
      const client = clients.get(_socket.id);
      clients.delete(_socket.id);
      client?.release?.();
      if (client) client.room.enqueue(() => client.room.disconnectAsync(client.connection));
    }
  })
  .get("/*", async ({ path, status, request }) => {
    if (/^\/(assets|pixel|voice)\/[\w./-]+$/.test(path) && !path.includes("..")) {
      const file = Bun.file("dist" + path);
      if (!await file.exists()) return status(404);
      const cache = path.startsWith("/assets/") ? "public,max-age=31536000,immutable" : "public,max-age=86400,stale-while-revalidate=604800";
      if (path.startsWith("/assets/") && /\.(js|css)$/.test(path) && /(?:^|,)\s*gzip\s*(?:,|$)/.test(request.headers.get("accept-encoding") ?? "")) {
        const compressed = Bun.file("dist" + path + ".gz");
        if (await compressed.exists()) return new Response(compressed, { headers: {
          "cache-control": cache, "content-type": file.type, "content-encoding": "gzip", vary: "Accept-Encoding"
        } });
      }
      return new Response(file, { headers: { "cache-control": cache, vary: "Accept-Encoding" } });
    }
    if (path === "/favicon.ico") return new Response(Bun.file("dist/favicon.ico"), { headers: { "cache-control": "public,max-age=86400" } });
    const route = path.length > 1 ? path.replace(/\/$/, "") : path;
    if (!/^\/(|solo|profile|league|ranking|duel|review|daily|playground|room\/[\w-]+)$/.test(route)) return status(404);
    if (route === "/duel" || route !== path) {
      const target = route === "/duel" ? "/league" : route;
      return new Response(null, { status: route === "/duel" ? 307 : 308, headers: {
        location: target + new URL(request.url).search
      } });
    }
    return new Response(Bun.file("dist/index.html"), { headers: { "cache-control": "no-cache" } });
  })
  .listen({ hostname: process.env.API_HOST ?? "127.0.0.1", port });

console.log("Pixel Poker API: http://127.0.0.1:" + port);
let stopping = false;
async function shutdownAsync() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => process.exit(1), 15000);
  deadline.unref();
  clearInterval(reset);
  tickets.dispose();
  await app.stop(true);
  await Promise.all([...rooms.values()].map(_room => _room.shutdownAsync()));
  await database.closeAsync();
  clearTimeout(deadline);
}
function fail(_error: Error) {
  console.error("Сбой игрового сервера", _error.name);
  process.exitCode = 1;
  void shutdownAsync();
}
process.once("SIGTERM", shutdownAsync);
process.once("SIGINT", shutdownAsync);
