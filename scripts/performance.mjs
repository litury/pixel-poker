import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome" });
try {
  for (const [route, selector, budget] of [["/", "a[href='/solo']", 60], ["/solo", ".seat.mine", 105]]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference" });
    const session = await page.context().newCDPSession(page);
    await page.goto("http://127.0.0.1:" + port + route);
    await page.locator(selector).first().waitFor({ timeout: 10000 });
    const result = await page.evaluate(async () => {
      const frames = [];
      const start = performance.now();
      let previous = start;
      while (previous - start < 3000) {
        const now = await new Promise(resolve => requestAnimationFrame(resolve));
        if (now > previous) frames.push(now - previous);
        previous = now;
      }
      const scripts = performance.getEntriesByType("resource").filter(entry => new URL(entry.name).pathname.endsWith(".js"));
      const bytes = scripts.reduce((sum, entry) => sum + entry.encodedBodySize, 0);
      return {
        jsKiB: Math.ceil(bytes / 1024),
        fps: Math.round(frames.length * 1000 / (previous - start)),
        p95FrameMs: Math.round(frames.sort((left, right) => left - right)[Math.ceil(frames.length * .95) - 1])
      };
    });
    const heap = await session.send("Runtime.getHeapUsage");
    console.log(route, { ...result, heapMiB: Math.round(heap.usedSize / 1048576) });
    assert.ok(result.jsKiB > 0 && result.jsKiB <= budget, route + ": JS budget " + budget + " KiB");
    await page.close();
  }
} finally {
  await browser.close();
}
