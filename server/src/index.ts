import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { createTickets } from "./auth";
import {accountLink} from "./auth/link";
import {daily} from "./api/daily";
import { apiHandler } from "./api";
import {collect,counters} from "./api/metrics";
import { connectAsync } from "./database";
import { PokerRoom } from "./rooms";
import { messageLimit } from "../../lib/room/limits";

async function mainAsync() {
  const port = Number(process.env.API_PORT ?? 8790);
  const host = process.env.API_HOST ?? "127.0.0.1";
  const origins = new Set((process.env.APP_ORIGINS ?? "http://localhost:3000,http://127.0.0.1:3000").split(",").map(value => value.trim()));
  if (!process.env.DATABASE_URL) throw new Error("Не задан DATABASE_URL");
  if (process.env.NODE_ENV === "production" && !process.env.APP_ORIGINS) throw new Error("Не задан APP_ORIGINS");
  const database = await connectAsync(process.env.DATABASE_URL, fail);
  const rooms = new Map<string, PokerRoom>();
  const tickets = createTickets(database);
  const sockets = new WebSocketServer({noServer:true, maxPayload:4096, perMessageDeflate:false});
  const alive = new WeakSet<WebSocket>();
  const limited = messageLimit();
  let stopping = false;
  const api = apiHandler(tickets.issueAsync, async () => {
    await database.healthAsync();
    return Response.json({ok:true,rooms:rooms.size,connections:sockets.clients.size});
  },collect(database.metricAsync),counters(database.countAsync),accountLink(database),daily(database),database.progress,database.training);
  const limits = new Map<string,number>();
  const heartbeat = setInterval(() => {
    limits.clear();
    for (const client of sockets.clients) {
      if (!alive.has(client)) client.terminate();
      else {
        alive.delete(client);
        client.ping();
      }
    }
  }, 30000);
  const server = createServer((request,response) => {
    if (request.headers.origin && !origins.has(request.headers.origin)) return response.writeHead(403).end();
    const address = process.env.TRUST_PROXY === "true" ? request.headers["x-real-ip"] : request.socket.remoteAddress;
    const key = String(address) + (request.url?.split("?")[0] === "/api/unlock" ? ":unlock" : ":api");
    const hits = (limits.get(key) ?? 0) + 1;
    if (hits > (key.endsWith(":unlock") ? 8 : 240) || limits.size > 20000) return response.writeHead(429).end();
    limits.set(key,hits);
    void api(request,response).catch(error => {
      if (!response.headersSent) response.writeHead(error instanceof SyntaxError ? 400 : 500);
      response.end();
    });
  });
  function getRoom(_code: string) {
    let room = rooms.get(_code);
    if (!room) {
      room = new PokerRoom(_code, database, () => rooms.delete(_code), fail);
      rooms.set(_code, room);
    }
    return room;
  }
  function quickTable(token:string){
    const tables=[...rooms.values()].filter(room=>room.quick);
    let target=tables.find(room=>room.hasPlace(token));
    if(!target){
      for(const table of tables){
        if(table.hasSpace() && (!target || table.activePeople()>target.activePeople())) target=table;
      }
    }
    if(!target){
      let index=1;
      while(rooms.has("quick:"+index)) index++;
      target=getRoom("quick:"+index);
    }
    target.reserve(token);
    return target;
  }
  server.on("upgrade", (request, socket, head) => {
    socket.on("error", () => socket.destroy());
    if (stopping || !origins.has(request.headers.origin ?? "")) return socket.destroy();
    const url = new URL("http://localhost" + request.url);
    const code = url.pathname.match(/^\/ws\/([A-Z0-9]{5}|ranked-v1|QUICK-PLAY)$/)?.[1];
    if (!code) return socket.destroy();
    const token = tickets.consume(url.searchParams.get("ticket") ?? "", code);
    if (!token) return socket.destroy();
    sockets.handleUpgrade(request, socket, head, client => {
      const room = code==="QUICK-PLAY"?quickTable(token):getRoom(code);
      const connection = {token, socket:client};
      alive.add(client);
      client.on("pong", () => alive.add(client));
      client.on("error", () => client.terminate());
      room.enqueue(() => room.connectAsync(connection));
      let queued = 0;
      client.on("message", (raw, binary) => {
        if (binary) return client.close(1003);
        if (queued >= 16 || limited(token, Date.now())) return client.close(1008, "Message limit");
        queued++;
        room.enqueue(async () => {
          try {
            await room.messageAsync(connection,raw.toString());
          } finally {
            queued--;
          }
        });
      });
      client.on("close", () => room.enqueue(() => room.disconnectAsync(connection)));
    });
  });
  async function shutdownAsync() {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 15000);
    deadline.unref();
    clearInterval(heartbeat);
    tickets.dispose();
    const closed = new Promise<void>(resolve => server.close(() => resolve()));
    for (const client of sockets.clients) client.terminate();
    sockets.close();
    await Promise.all([...rooms.values()].map(room => room.shutdownAsync()));
    await closed;
    await database.closeAsync();
    clearTimeout(deadline);
  }
  function fail(_error: Error) {
    console.error("Сбой игрового сервера:", _error.name);
    process.exitCode = 1;
    void shutdownAsync();
  }
  for (const code of await database.activeAsync()) getRoom(code);
  await Promise.all([...rooms.values()].map(room=>room.ready()));
  process.once("SIGTERM", shutdownAsync);
  process.once("SIGINT", shutdownAsync);
  server.on("error", fail);
  server.listen(port, host, () => console.log("Pixel Poker API: " + host + ":" + port));
}

void mainAsync().catch(error => {
  console.error("Не удалось запустить API:", error.code ?? error.message);
  process.exit(1);
});
