import { Elysia, t } from "elysia";
import { roomDirectory } from "./roomDirectory";
import { validInput } from "./messages";
import { createTickets } from "./auth";
import {portraits} from "./auth/portrait";
import {daily} from "./api/daily";
import { apiRoutes } from "./api";
import {counters} from "./api/metrics";
import { connectAsync } from "./database";
import { PokerRoom } from "./rooms";
import { messageLimit } from "../../lib/room";
import {LEAGUE} from "../../lib/room/league";
import {mobilePlatform} from "../../lib/platform";


const port = Number(process.env.API_PORT ?? 5191);
if (process.env.NODE_ENV === "production" && !process.env.APP_ORIGINS) throw new Error("Missing APP_ORIGINS");
const origins = new Set((process.env.APP_ORIGINS ?? "http://127.0.0.1:" + port).split(","));
if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
const rooms = new Map<string, PokerRoom>();
const database = await connectAsync(process.env.DATABASE_URL, fail,
  () => rooms.get(LEAGUE)?.refreshVisibility());
const { getRoom, quickTable, stopRecovery } = roomDirectory(rooms, database, _room => {
  for (const client of clients.values()) {
    if (client.room === _room) client.connection.socket.terminate();
  }
});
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
function rejoin(_entry:Entry) {
  const room=_entry.room.startsWith("QUICK-")
    ? [...rooms.values()].find(candidate=>candidate.quick && candidate.hasPlace(_entry.player))
    : rooms.get(_entry.room);
  return room?.canRejoin(_entry.player) ? room : undefined;
}
const clients = new Map<string, Client>();
const latestLogin = new Map<string, Entry>();
const accounts=database.accounts(
  player=>[...clients.values()].some(client=>client.entry.player===player) ||
    [...rooms.values()].some(room=>room.hasPlace(player) || room.canRejoin(player)),
  (login,session)=>{
    tickets.revoke(login.provider,login.subject,session);
    rooms.get(LEAGUE)?.refreshAlias(login.player);
    for(const client of clients.values()){
      if(client.entry.provider===login.provider && client.entry.subject===login.subject && (!session || client.entry.session===session)){
        client.release?.();
        client.connection.profile={platform:client.entry.identity.profile.platform,displayName:client.entry.alias};
        client.connection.socket.endSession?.();
      }
    }
  }
);
const limited = messageLimit();
const limits = new Map<string, number>();
const reset = setInterval(() => limits.clear(), 30000);
const revision = (await Bun.file("revision.txt").text().catch(() => "local")).trim();
const commit = (await Bun.file("commit.txt").text().catch(() => "")).trim();
const routes = apiRoutes(tickets.issueAsync, async () => {
  await database.healthAsync();
  return Response.json({ ok: true, draining: stopping, rooms: rooms.size, connections: clients.size, runtime: Bun.version, revision, commit });
}, counters(database.countAsync), accounts, daily(database),
database.progress, database.training);

async function handleAsync(_request: Request) {
  const path = new URL(_request.url).pathname;
  const handler = routes.get(_request.method + " " + path);
  if (!handler) return new Response(null, { status: 404 });
  if (_request.method === "POST") {
    const limit = path==="/api/counters" ? 256 : 65536;
    const body = await _request.arrayBuffer();
    if (body.byteLength > limit) return new Response(null, { status: 413 });
    _request = new Request(_request.url, { method: "POST", headers: _request.headers, body });
  }
  const session=["/api/ticket","/api/account/link","/api/progress","/api/training","/api/daily"].includes(path)
    ? await database.sessionAsync(_request) : undefined;
  const response = await handler(_request);
  if(session) response.headers.append("Set-Cookie",session);
  response.headers.set("cache-control", "no-store");
  return response;
}

for (const code of await database.activeAsync()) getRoom(code);
await Promise.all([...rooms.values()].map(_room => _room.ready()));
const app = new Elysia({
  serve: { maxRequestBodySize: 65536 },
  websocket: { maxPayloadLength: 4096, backpressureLimit: 524288, closeOnBackpressureLimit: true, idleTimeout: 120 }
})
  .onRequest(({ request, status, server, set }) => {
    const origin = request.headers.get("origin");
    const mobile=origin && mobilePlatform(origin);
    if (origin && !mobile && !origins.has(origin)) return status(403);
    const path = new URL(request.url).pathname;
    if(mobile && path.startsWith("/api/")){
      set.headers["Access-Control-Allow-Origin"]=origin;
      set.headers["Vary"]="Origin";
      set.headers["Access-Control-Expose-Headers"]="Retry-After";
      if(request.method==="OPTIONS"){
        set.headers["Access-Control-Allow-Methods"]="GET, POST";
        set.headers["Access-Control-Allow-Headers"]="Content-Type";
        return new Response(null,{status:204});
      }
    }
    if (!path.startsWith("/api/") && !path.startsWith("/ws/")) return;
    const address = process.env.TRUST_PROXY === "true" ? request.headers.get("x-real-ip") : server?.requestIP(request)?.address;
    const key = String(address) + (path === "/api/unlock" ? ":unlock" : path==="/api/account/link"?":pair":":api");
    const hits = (limits.get(key) ?? 0) + 1;
    if (hits > (key.endsWith(":unlock") ? 8 : key.endsWith(":pair") ? 60 : 240) || limits.size > 20000)
      return new Response(null, { status: 429, headers: { "Retry-After": "30" } });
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
    const image = await photos.readAsync(path) ?? await database.photoAsync(path.slice("/api/portrait/".length));
    if (!image) return status(404);
    return new Response(new Uint8Array(image), { headers: {
      "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff"
    } });
  })
  .all("/api/*", ({ request }) => handleAsync(request), { parse: "none" })
  .ws("/ws/:code", {
    params: t.Object({ code: t.String({ pattern: "^([A-Z0-9]{5}|ranked-v1|QUICK-PLAY|QUICK-DEEP)$" }) }),
    query: t.Object({ ticket: t.String(), join: t.Optional(t.String({pattern:"^[a-f0-9]{16}$"})), skip: t.Optional(t.String({pattern:"^[a-f0-9]{16}$"})) }),
    beforeHandle({ request, params, query, status }) {
      const origin=request.headers.get("origin") ?? "";
      if (!origins.has(origin) && !mobilePlatform(origin)) return status(403);
      const entry = tickets.consume(query.ticket, params.code);
      if (!entry) return status(401);
      if (stopping && !rejoin(entry)) return status(503);
      entries.set(request, entry);
    },
    open(_socket) {
      const entry = entries.get(_socket.data.request);
      if (!entry) return _socket.close(1008);
      entries.delete(_socket.data.request);
      const room = stopping ? rejoin(entry) : entry.room.startsWith("QUICK-")
        ? quickTable(entry.player, entry.room === "QUICK-DEEP", _socket.data.query.join, _socket.data.query.skip) : getRoom(entry.room);
      if (!room) return _socket.close(_socket.data.query.join && !stopping ? 4004 : 1013);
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
          endSession() { _socket.close(4001,"Session ended"); },
          terminate() { raw.terminate(); }
        }
      };
      latestLogin.set(entry.player,entry);
      const persistAsync = async () => {
        if(entry.provider==="web"){
          await database.saveGuestPlatformAsync(entry.player,entry.subject,connection.profile.platform);
          return;
        }
        const {photo,displayName}=connection.profile;
        const image=photo ? await photos.readAsync(photo) : undefined;
        if(latestLogin.get(entry.player)!==entry) return;
        await database.saveIdentityAsync(entry.player,entry.provider,entry.subject,displayName,image);
      };
      const persist = () => void persistAsync().catch(()=>console.warn("Could not save player portrait"));
      const release = photos.register(entry.identity, () => {
        room.enqueue(() => room.refreshPortraitAsync());
        persist();
      });
      clients.set(_socket.id, { room, connection, entry, release, queued: 0 });
      if(!entry.identity.vkId) persist();
      room.enqueue(() => room.connectAsync(connection));
    },
    message(_socket, _message) {
      const client = clients.get(_socket.id);
      if (!client || client.queued >= 16 || limited(client.connection.token, Date.now())) return _socket.close(1008);
      if (_message === "resume-probe") {
        _socket.raw.send("resume-ok");
        return;
      }
      if (!validInput(_message)) return _socket.send({ type: "error", message: "Неверное действие" });
      const { connection, room } = client;
      client.queued++;
      room.enqueue(async () => {
        try {
          const action=_message.type==="queue" || _message.type==="sit"
            ? {..._message,name:client.entry.alias} : _message;
          await room.messageAsync(connection, action);
        } finally {
          client.queued--;
        }
      });
    },
    close(_socket) {
      const client = clients.get(_socket.id);
      clients.delete(_socket.id);
      if(client && latestLogin.get(client.entry.player)===client.entry) latestLogin.delete(client.entry.player);
      client?.release?.();
      if (client) client.room.enqueue(() => client.room.disconnectAsync(client.connection));
    }
  })
  .get("/*", async ({ path, status, request }) => {
    if (/^\/(assets|pixel|voice)\/[\w./-]+$/.test(path) && !path.includes("..")) {
      const file = Bun.file("dist" + path);
      if (!await file.exists()) return status(404);
      const cache = path.startsWith("/assets/") ? "public,max-age=31536000,immutable" : "no-cache";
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
    const page = /^\/(daily|league|solo)$/.test(route) ? route.slice(1)
      : /^\/room\/[A-Z0-9]{5}$/.test(route) ? "room" : "index";
    return new Response(Bun.file("dist/" + page + ".html"), { headers: { "cache-control": "no-cache" } });
  })
  .listen({ hostname: process.env.API_HOST ?? "127.0.0.1", port });

console.log("Pixel Poker API: http://127.0.0.1:" + port);
let stopping = false;
async function shutdownAsync() {
  if (stopping) return;
  stopping = true;
  stopRecovery();
  const until=Date.now()+Math.min(180,Number(process.env.DRAIN_SECONDS??0))*1000;
  if (!process.exitCode && until>Date.now()) {
    const active=[...rooms.values()];
    for (const room of active) room.beginDrain();
    await Promise.all(active.map(room=>room.ready()));
    while (!process.exitCode && Date.now()<until && active.some(room=>room.busy)) {
      await Bun.sleep(200);
    }
  }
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
  console.error(JSON.stringify({ event: "server_failure", error: _error.name }));
  process.exitCode = 1;
  void shutdownAsync();
}
process.once("SIGTERM", shutdownAsync);
process.once("SIGINT", shutdownAsync);
