import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build, preview } from "vite";

const temp = await mkdtemp(join(tmpdir(), "poker-platform-"));
const config = {
  envDir: temp,
  logLevel: "error",
  build: { outDir: join(temp, "dist") },
  preview: { host: "127.0.0.1", port: 5389 }
};
let browser;
let server;
try {
  await writeFile(join(temp, ".env.local"), "VITE_GAME_PLATFORM=telegram\nVITE_SITE_URL=https://poker.example.org\n");
  await build(config);
  server = await preview(config);
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome" });
  for (const route of ["room/QUICK-PLAY", "league", "daily"]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    let attempts = 0;
    await page.route("https://telegram.org/**", async _route => {
      attempts++;
      if (route === "daily" && attempts === 1) return _route.abort();
      await new Promise(resolve => setTimeout(resolve, 600));
      await _route.fulfill({ contentType: "application/javascript",
        body: 'window.Telegram={WebApp:{ready(){},expand(){},initData:"test-proof"}}' });
    });
    const tickets = [];
    let refused = 0;
    await page.route("**/api/**", _route => {
      if (route === "league" && _route.request().url().endsWith("/api/ticket")) refused++;
      if (route === "room/QUICK-PLAY" && _route.request().url().endsWith("/api/ticket")) {
        tickets.push(_route.request().postDataJSON().proof);
        return _route.fulfill({ json: { ticket: "test-" + tickets.length } });
      }
      return _route.fulfill({ status: 401, body: "{}" });
    });
    const sockets = [];
    await page.routeWebSocket("**/ws/**", _socket => {
      sockets.push(_socket.url());
      if (sockets.length === 1) void _socket.close({ code: 1012 });
    });
    const firstRequest = page.waitForRequest(/\/api\/(ticket|daily)$/);
    await page.goto(server.resolvedUrls.local[0] + route, { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator('meta[name="platform"]').getAttribute("content"), "telegram");
    assert.match(await page.locator('meta[property="og:image"]').getAttribute("content"), /^https:\/\/poker\.example\.org\/pixel\/preview-v1\.jpg\?v=[a-f0-9]{16}$/);
    if (route === "daily") await page.getByText("Повторить вход").click();
    assert.equal((await firstRequest).postDataJSON().proof, "test-proof");
    if (route === "league") {
      await page.getByText("Повторить вход").waitFor();
      await page.waitForTimeout(900);
      assert.equal(refused, 1);
    }
    if (route === "room/QUICK-PLAY") {
      const deadline = Date.now() + 5000;
      while (sockets.length < 2 && Date.now() < deadline) await page.waitForTimeout(50);
      assert.deepEqual(tickets, ["test-proof", "test-proof"]);
      assert.deepEqual(sockets.map(_url => new URL(_url).searchParams.get("ticket")), ["test-1", "test-2"]);
    }
    await page.close();
    console.log(route, "OK");
  }
  const broken = await browser.newPage();
  await broken.route("**/api/counters", _route => _route.fulfill({ status: 204 }));
  let failures = 0;
  await broken.route("https://telegram.org/**", _route => _route.fulfill({
    contentType: "application/javascript",
    body: 'window.Telegram={WebApp:{ready(){},expand(){},initData:"test-proof"}}'
  }));
  await broken.route("**/assets/league-*.js", _route => {
    failures++;
    return _route.fulfill({ status: 404 });
  });
  await broken.goto(server.resolvedUrls.local[0] + "league", { waitUntil: "commit" });
  await broken.getByRole("button", { name: "Обновить" }).waitFor({ timeout: 8000 });
  assert.equal(failures, 1);
  await broken.getByRole("button", { name: "Обновить" }).click();
  await broken.getByRole("button", { name: "Обновить" }).waitFor({ timeout: 8000 });
  assert.equal(failures, 2);
} finally {
  await browser?.close();
  server?.httpServer.close();
  await rm(temp, { recursive: true, force: true });
}
