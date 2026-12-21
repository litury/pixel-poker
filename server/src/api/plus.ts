import type { Database } from "../database";
import { dailyReviews, plans } from "../../../lib/plus";
import { verifyLogin } from "../auth";
import { review } from "./review";

export function plusHandler(_database: Database, _databaseUrl: string) {
  const sandbox = process.env.PLUS_SANDBOX === "true" && process.env.NODE_ENV !== "production"
    && (process.env.API_HOST ?? "127.0.0.1") === "127.0.0.1" && new URL(_databaseUrl).pathname.endsWith("_test");
  const key = sandbox ? "" : process.env.POKER_REVIEW_KEY;
  return async function handlePlusAsync(_request: Request) {
    const body = await _request.json();
    const subject = verifyLogin(body);
    if (!subject) return new Response(null, { status: 401 });
    const account = await _database.plus.accountAsync(body.provider, subject, sandbox);
    if (body.action === "status") {
      return Response.json({
        sandbox,
        until: account?.active ? account.premium_until : null,
        remaining: Math.max(0, dailyReviews - (account?.used ?? 0)),
        reviews: sandbox || !!key
      });
    }
    if (body.action === "review") {
      if (!account?.active || (!sandbox && !key)) return new Response(null, { status: 403 });
      return review(new Request(_request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decisions: body.decisions, language: body.language })
      }), key ?? "", _database.plus.usage(account.player, sandbox));
    }
    if (!sandbox || body.provider !== "web") return new Response(null, { status: 403 });
    const plan = plans.find(_plan => _plan.days === body.days);
    if (!plan || typeof body.id !== "string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.id))
      return new Response(null, { status: 400 });
    const action: unknown = body.action;
    if (action !== "create" && action !== "activate" && action !== "refund") return new Response(null, { status: 400 });
    const player = account?.player ?? (action === "create" ? await _database.playerAsync(body.provider, subject) : undefined);
    if (!player) return new Response(null, { status: 403 });
    const order = await _database.plus.demoOrderAsync(player, body.id, plan, action);
    return order ? Response.json(order) : new Response(null, { status: 404 });
  };
}
