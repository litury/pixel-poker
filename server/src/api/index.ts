import type { IncomingMessage, ServerResponse } from "node:http";
import { POST as decide } from "./decide";
import { POST as readOpponent } from "./readOpponent";
import { POST as review } from "./review";
import { GET as status } from "./status";
import { POST as unlock, DELETE as logout } from "./unlock";

type Handler = (_request: Request) => Promise<Response>;

export function apiHandler(_ticket: Handler, _health: Handler, metrics:Handler, counters:Handler, link:Handler, daily:Handler,progress:Handler,training:Handler,plus:Handler) {
  const routes = new Map<string, Handler>([
    ["POST /api/ticket", _ticket],
    ["POST /api/account/link",link],
    ["POST /api/daily",daily],
    ["POST /api/progress",progress],
    ["POST /api/plus",plus],
    ["POST /api/training",training],
    ["GET /health", _health],
    ["POST /api/metrics",metrics],
    ["POST /api/counters",counters],
    ["GET /api/status", status],
    ["POST /api/decide", decide],
    ["POST /api/read-opponent", readOpponent],
    ["POST /api/review", review],
    ["POST /api/unlock", unlock],
    ["DELETE /api/unlock", logout],
  ]);
  return async function handleAsync(_incoming: IncomingMessage, _outgoing: ServerResponse) {
    const path = _incoming.url?.split("?")[0];
    const handler = routes.get(_incoming.method + " " + path);
    if (!handler) return _outgoing.writeHead(404).end();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of _incoming) {
      size += chunk.length;
      if (size > (path==="/api/metrics" || path==="/api/counters"?256:65536)) return _outgoing.writeHead(413).end();
      chunks.push(chunk);
    }
    const request = new Request("http://localhost" + path, {
      method: _incoming.method,
      headers: {cookie:_incoming.headers.cookie ?? "", "content-type":_incoming.headers["content-type"] ?? ""},
      body: _incoming.method === "POST" ? Buffer.concat(chunks).toString("utf8") : undefined,
    });
    const response = await handler(request);
    _outgoing.writeHead(response.status, {...Object.fromEntries(response.headers), "cache-control":"no-store"});
    _outgoing.end(Buffer.from(await response.arrayBuffer()));
  };
}
