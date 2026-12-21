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
    await page.route("**/api/**", _route => _route.fulfill({ status: 401, body: "{}" }));
    const firstRequest = page.waitForRequest(/\/api\/(ticket|daily)$/);
    await page.goto(server.resolvedUrls.local[0] + route, { waitUntil: "domcontentloaded" });
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute("content"), "https://poker.example.org/pixel/preview-v1.jpg");
    if (route === "daily") await page.getByText("Повторить вход").click();
    assert.equal((await firstRequest).postDataJSON().proof, "test-proof");
    await page.close();
    console.log(route, "OK");
  }
} finally {
  await browser?.close();
  server?.httpServer.close();
  await rm(temp, { recursive: true, force: true });
}
