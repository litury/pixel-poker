import { checkPasscode, makeOwnerToken, ownerCookie } from "@/server/src/auth/owner";

export async function postAsync(_req: Request) {
  let attempt = "";
  try {
    attempt = String((await _req.json()).passcode ?? "");
  } catch {}
  if (!checkPasscode(attempt)) {
    // Slow down guessing
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: "Wrong passcode" }, { status: 401 });
  }
  return Response.json({ok:true},{headers:{"Set-Cookie":ownerCookie(makeOwnerToken())}});
}

export async function deleteAsync() {
  return Response.json({ok:true},{headers:{"Set-Cookie":ownerCookie("")}});
}
