import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";


const { isOwner, makeOwnerToken, OWNER_COOKIE } = await import("@/server/src/auth/owner");
const { postAsync: unlock } = await import("@/server/src/api/unlock");
const { postAsync: review } = await import("@/server/src/api/review");
const { getAsync: status } = await import("@/server/src/api/status");

const PASS = "correct horse battery staple";
const withCookie = (cookie?: string, body?: unknown) =>
  new Request("http://x/api", {
    method: body ? "POST" : "GET",
    headers: cookie ? { cookie } : {},
    body: body ? JSON.stringify(body) : undefined,
  });

describe("owner-only review access", () => {
  beforeEach(() => {
    vi.stubEnv("OWNER_PASSCODE", PASS);
    vi.stubEnv("POKER_REVIEW_KEY", "test");
    vi.stubEnv("NODE_ENV", "production");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects review calls without the owner cookie and never touches the key", async () => {
    const res = await review(withCookie(undefined, {}));
    expect(res.status).toBe(401);
    const s = await (await status(withCookie())).json();
    expect(s).toMatchObject({ review: false });
  });

  it("rejects a wrong passcode", async () => {
    const res = await unlock(withCookie(undefined, { passcode: "guess" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("unlocks with the right passcode, then review calls work", async () => {
    const res = await unlock(withCookie(undefined, { passcode: PASS }));
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toContain(`${OWNER_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    const cookie = setCookie.split(";")[0];
    expect(await (await status(withCookie(cookie))).json()).toEqual({ review: true });
  });

  it("rejects forged, expired, and old-passcode cookies", () => {
    const good = makeOwnerToken();
    const [exp, sig] = good.split(".");
    const req = (v: string) => withCookie(`${OWNER_COOKIE}=${v}`);
    expect(isOwner(req(good))).toBe(true);
    expect(isOwner(req(`${Number(exp) + 999999}.${sig}`))).toBe(false); // extended expiry, same signature
    expect(isOwner(req(`${exp}.AAAA`))).toBe(false);
    expect(isOwner(req(makeOwnerToken(Date.now() - 31 * 86400 * 1000)))).toBe(false); // expired
    vi.stubEnv("OWNER_PASSCODE", "a new passcode");
    expect(isOwner(req(good))).toBe(false); // changing the passcode revokes old cookies
  });

  it("fails closed in production when no passcode is configured", async () => {
    vi.stubEnv("OWNER_PASSCODE", "");
    expect((await review(withCookie(undefined, {}))).status).toBe(401);
    expect((await unlock(withCookie(undefined, { passcode: "" }))).status).toBe(401);
  });

  it("allows local development without a passcode", () => {
    vi.stubEnv("OWNER_PASSCODE", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(isOwner(withCookie())).toBe(true);
  });
});
