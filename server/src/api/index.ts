import { POST as decide } from "./decide";
import { POST as readOpponent } from "./readOpponent";
import { POST as review } from "./review";
import { GET as status } from "./status";
import { POST as unlock, DELETE as logout } from "./unlock";

type Handler = (_request: Request) => Promise<Response>;

export function apiRoutes(_ticket: Handler, _health: Handler, metrics:Handler, counters:Handler, link:Handler, daily:Handler,progress:Handler,training:Handler,plus:Handler) {
  return new Map<string, Handler>([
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
}
