import { checkPasscode, makeOwnerToken, OWNER_COOKIE, ownerCookieOptions } from "@/lib/jev/auth";

/** Unlock Jev for this browser with the owner passcode. */
export async function POST(req: Request) {
  let attempt = "";
  try {
    attempt = String((await req.json()).passcode ?? "");
  } catch {}
  if (!checkPasscode(attempt)) {
    // Slow down guessing
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: "Wrong passcode" }, { status: 401 });
  }
  const res = Response.json({ ok: true });
  setOwnerCookie(res, makeOwnerToken(), ownerCookieOptions.maxAge);
  return res;
}

/** Lock Jev again on this browser. */
export async function DELETE() {
  const res = Response.json({ ok: true });
  setOwnerCookie(res, "", 0);
  return res;
}

function setOwnerCookie(_response: Response, _value: string, _seconds: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  _response.headers.set("Set-Cookie", OWNER_COOKIE + "=" + _value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + _seconds + secure);
}
