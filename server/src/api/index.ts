import { postAsync as review } from "./review";
import { getAsync as status } from "./status";
import { postAsync as unlock, deleteAsync as logout } from "./unlock";

type Handler = (_request: Request) => Promise<Response>;

export function apiRoutes(_ticket: Handler, _health: Handler, _metrics:Handler, _counters:Handler, _link:Handler, _daily:Handler,_progress:Handler,_training:Handler) {
  return new Map<string, Handler>([
    ["POST /api/ticket", _ticket],
    ["POST /api/account/link",_link],
    ["POST /api/daily",_daily],
    ["POST /api/progress",_progress],
    ["POST /api/training",_training],
    ["GET /health", _health],
    ["POST /api/metrics",_metrics],
    ["POST /api/counters",_counters],
    ["GET /api/status", status],
    ["POST /api/review", review],
    ["POST /api/unlock", unlock],
    ["DELETE /api/unlock", logout],
  ]);
}
