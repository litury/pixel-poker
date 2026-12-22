import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const OWNER_COOKIE = "jev_owner";
const MAX_AGE_S = 60 * 60 * 24 * 30;

const passcode = () => process.env.OWNER_PASSCODE?.trim() || "";

const sign = (_payload: string, _secret: string) =>
  createHmac("sha256", `${_secret}:jev-owner-cookie`).update(_payload).digest("base64url");

const sameText = (_a: string, _b: string) => {
  // Hash first so both sides have equal length, then compare in constant time
  const ha = createHash("sha256").update(_a).digest();
  const hb = createHash("sha256").update(_b).digest();
  return timingSafeEqual(ha, hb);
};

export function checkPasscode(_attempt: string): boolean {
  const secret = passcode();
  return !!secret && sameText(_attempt, secret);
}

/** Cookie value: "<expiry>.<signature>". Changing OWNER_PASSCODE invalidates every cookie. */
export function makeOwnerToken(_now = Date.now()): string {
  const expiry = String(Math.floor(_now / 1000) + MAX_AGE_S);
  return `${expiry}.${sign(expiry, passcode())}`;
}

export function ownerCookie(_value:string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return OWNER_COOKIE + "=" + _value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + (_value?MAX_AGE_S:0) + secure;
}

function readCookie(_req: Request, _name: string): string | null {
  const header = _req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === _name) return v.join("=");
  }
  return null;
}

/**
 * Is this request from the owner? Without OWNER_PASSCODE, only local development is trusted;
 * a production deployment with no passcode refuses everyone (fail closed).
 */
export function isOwner(_req: Request, _now = Date.now()): boolean {
  const secret = passcode();
  if (!secret) return process.env.NODE_ENV !== "production";
  const token = readCookie(_req, OWNER_COOKIE);
  if (!token) return false;
  const [expiry, sig] = token.split(".");
  if (!expiry || !sig || Number(expiry) * 1000 < _now) return false;
  return sameText(sig, sign(expiry, secret));
}
