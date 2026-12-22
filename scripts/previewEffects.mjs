import assert from "node:assert/strict";
import { glob, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";

const origin = "http://127.0.0.1:" + (process.argv[2] ?? "5191");
for (const [source, target, status] of [["/solo/", "/solo", 308], ["/room/ABCDE/", "/room/ABCDE", 308], ["/duel", "/league", 307]]) {
  const response = await fetch(origin + source + "?ref=test", { redirect: "manual" });
  assert.equal(response.status, status);
  assert.equal(new URL(response.headers.get("location"), origin).href, origin + target + "?ref=test");
}
const cover = await fetch(origin + "/pixel/preview-v1.jpg");
assert.equal(cover.status, 200);
assert.match(cover.headers.get("cache-control"), /stale-while-revalidate=604800/);
const output = ".visual/effects";
await mkdir(output, { recursive: true });
const files = await Array.fromAsync(glob("public/{pixel,voice}/**/*.*"));
assert.ok(files.length > 0);
const assets = {};
for (const path of files) {
  const data = await readFile(path);
  assert.deepEqual(await readFile(path.replace(/^public/, "dist")), data, path);
  assets[path] = createHash("sha256").update(data).digest("hex");
}
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: "ru-RU", reducedMotion: "no-preference" });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", _error => errors.push(_error.message));
  await page.addInitScript(() => {
    window.effects = { audio: [], motion: [] };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (..._args) {
      start.apply(this, _args);
      if (this.context.state === "running") window.effects.audio.push(this.buffer?.duration);
    };
    document.addEventListener("animationstart", _event => {
      window.effects.motion.push(_event.animationName);
    });
    document.addEventListener("animationend", _event => {
      if (_event.target.matches(".key-flash") && _event.animationName === "kit-frames") window.effects.pressDone = true;
    });
  });
  await page.goto(origin);
  await page.getByText("Как играть?", { exact: true }).click();
  await page.getByRole("button", { name: "Комбинации" }).click();
  const example = page.locator("dialog .example-cards");
  const firstHand = await example.innerText();
  await page.getByRole("button", { name: "Слабее" }).click();
  await page.getByText("Каре", { exact: true }).waitFor();
  assert.notEqual(await example.innerText(), firstHand);
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.getByText("Стол с друзьями", { exact: true }).click();
  await page.locator("#code").fill("ab-1cD");
  assert.equal(await page.locator("#code").inputValue(), "AB1CD");
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.locator("a[href='/daily']").click();
  await page.locator(".daily-actions .mint").click();
  await page.locator(".daily [role=status]").waitFor();
  await page.locator(".menu-dock a").click();
  await page.evaluate(() => {
    window.originalRandom = Math.random;
    Math.random = () => 0.51;
  });
  await page.locator("a[href='/solo']").click();
  await page.locator(".actions.choosing .red:enabled").waitFor();
  await page.evaluate(() => { Math.random = window.originalRandom; });
  await page.locator(".coach .radio-prompt:enabled").waitFor();
  await page.locator(".table-title").click();
  await page.waitForFunction(() => window.effects.audio.some(_duration => _duration > 0.6));
  await page.locator(".actions.choosing .red:enabled").click();
  const pocket = page.locator(".mine.folded button.pocket");
  await pocket.waitFor();
  await page.waitForFunction(() => window.effects.pressDone);
  await page.evaluate(() => {
    window.foldAnimations = document.querySelector(".mine.folded .pocket").getAnimations({ subtree: true });
    for (const animation of window.foldAnimations) animation.pause();
  });
  for (const time of [0, 80, 160, 240]) {
    await page.evaluate(_time => {
      for (const animation of window.foldAnimations) animation.currentTime = _time;
    }, time);
    await page.screenshot({ path: output + "/fold-" + time + ".png" });
  }
  await page.evaluate(() => {
    for (const animation of window.foldAnimations) animation.play();
  });
  await pocket.click();
  await pocket.locator(".concealed").first().waitFor();
  await pocket.click();
  assert.equal(await pocket.locator(".concealed").count(), 0);
  const effects = await page.evaluate(() => window.effects);
  assert.ok(effects.motion.includes("pixel-strip"));
  assert.deepEqual(errors, []);
  await writeFile(output + "/report.json", JSON.stringify({ assets, effects }, null, 2));
  console.log(files.length, "assets;", effects.audio.length, "audio starts;", [...new Set(effects.motion)].join(", "));
} finally {
  await browser.close();
}
