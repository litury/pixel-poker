import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { createTickets, verifyLogin } from "./index";

afterEach(() => vi.unstubAllEnvs());

it("проверяет подпись, время и уникальность параметров Telegram", () => {
  vi.stubEnv("TELEGRAM_BOT_TOKEN","bot-test");
  const secret = createHmac("sha256","WebAppData").update("bot-test").digest();
  const hash = createHmac("sha256",secret).update('auth_date=10000\nuser={"id":42}').digest("hex");
  const proof = new URLSearchParams({user:'{"id":42}',hash,auth_date:"10000"}).toString();
  const login = {provider:"telegram" as const,proof};
  expect(verifyLogin(login,10000000)).toBe("42");
  expect(verifyLogin(login,14000000)).toBeUndefined();
  expect(verifyLogin({...login,proof:proof.replace("42","43")},10000000)).toBeUndefined();
  expect(verifyLogin({...login,proof:proof+"&user=other"},10000000)).toBeUndefined();
});

it("проверяет приложение и подпись VK", () => {
  vi.stubEnv("VK_APP_ID","123");
  vi.stubEnv("VK_APP_SECRET","vk-test");
  const fields = "vk_app_id=123&vk_ts=10000&vk_user_id=42";
  const sign = createHmac("sha256","vk-test").update(fields).digest("base64url");
  const proof = "?sign="+sign+"&"+fields;
  expect(verifyLogin({provider:"vk",proof},10000000)).toBe("42");
  expect(verifyLogin({provider:"vk",proof:proof.replace("42","43")},10000000)).toBeUndefined();
  vi.stubEnv("VK_APP_ID","456");
  expect(verifyLogin({provider:"vk",proof},10000000)).toBeUndefined();
});

it("ограничивает гостевой вход и выдаёт одноразовый билет на конкретный стол", async () => {
  const tickets = createTickets({playerAsync:async () => "guest"});
  const request = () => new Request("http://localhost/api/ticket", {
    method:"POST",body:JSON.stringify({provider:"web",proof:"a".repeat(36),room:"ABCDE"}),
  });
  try {
    vi.stubEnv("ALLOW_GUESTS","false");
    expect((await tickets.issueAsync(request())).status).toBe(401);
    vi.stubEnv("ALLOW_GUESTS","true");
    const issueAsync = async () => (await (await tickets.issueAsync(request())).json()).ticket;
    expect(tickets.consume(await issueAsync(),"OTHER")).toBeUndefined();
    const ticket = await issueAsync();
    expect(tickets.consume(ticket,"ABCDE")).toBe("guest");
    expect(tickets.consume(ticket,"ABCDE")).toBeUndefined();
  } finally {
    tickets.dispose();
  }
});
