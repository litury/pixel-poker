import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import {readFileSync} from "node:fs";
import {firstTurn} from "./firstTurn.mjs";

const version = JSON.parse(readFileSync("package.json","utf8")).version;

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
    const page = await browser.newPage({locale:"ru-RU"});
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
        assert.equal(_route.request().postDataJSON().version, version);
        assert.ok(Number.isInteger(_route.request().postDataJSON().protocol));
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
  const lobby = await browser.newPage({viewport:{width:360,height:740},locale:"en-US"});
  lobby.setDefaultTimeout(6000);
  await lobby.route("https://telegram.org/**", route => route.fulfill({
    contentType:"application/javascript",body:'window.Telegram={WebApp:{ready(){},expand(){},initData:"test-proof"}}'
  }));
  let denied=0;
  await lobby.route("**/api/**",route=>{
    if(route.request().url().endsWith("/api/version")) return route.fulfill({json:{latest:"999.0.0"}});
    if(route.request().url().endsWith("/api/ticket")){
      denied++;
      return route.fulfill({status:409,json:{error:"incompatible_client"}});
    }
    return route.fulfill({status:204});
  });
  await lobby.goto(server.resolvedUrls.local[0]);
  await lobby.getByRole("button",{name:/Later|Позже/}).click();
  const checkEnglish = async () => {
    assert.equal(await lobby.locator("html").getAttribute("lang"), "en");
    assert.doesNotMatch(await lobby.locator("body").innerText(), /\p{Script=Cyrillic}/u);
  };
  await checkEnglish();
  await lobby.getByRole("button",{name:"How to play"}).click();
  await lobby.getByText("Your cards",{exact:true}).waitFor();
  await checkEnglish();
  await lobby.keyboard.press("Escape");
  await lobby.getByRole("button",{name:"History"}).click();
  await lobby.getByText("Completed hands will appear here.").waitFor();
  await checkEnglish();
  await lobby.keyboard.press("Escape");
  await lobby.getByRole("button",{name:/Settings|Настройки/}).click();
  await lobby.getByRole("button",{name:/About|Об игре/}).click();
  await lobby.getByText(version,{exact:true}).waitFor();
  await lobby.getByRole("button",{name:/Copy diagnostics|Скопировать диагностику/}).waitFor();
  await lobby.goto(server.resolvedUrls.local[0]+"room/QUICK-PLAY");
  await lobby.getByText(/compatible version|совместимая версия/).waitFor();
  await lobby.waitForTimeout(900);
  assert.equal(denied,1);
  await firstTurn(lobby);
  await lobby.locator(".radio-prompt .coach-context").filter({hasText:/rival/}).waitFor();
  await lobby.locator(".actions.choosing .key.mint").click();
  await lobby.locator(".radio-prompt .coach-context").waitFor({state:"detached"});
  await lobby.locator(".seat.mine").waitFor();
  await lobby.close();
  const retry = await browser.newPage();
  await retry.route("https://telegram.org/**", route => route.fulfill({
    contentType:"application/javascript",body:'window.Telegram={WebApp:{ready(){},expand(){},initData:"test-proof"}}'
  }));
  const attempts = [];
  await retry.route("**/api/**",async route=>{
    if(!route.request().url().endsWith("/api/ticket")) return route.fulfill({status:204});
    attempts.push(Date.now());
    if(attempts.length>1) return route.fulfill({status:409,json:{error:"incompatible_client"}});
    await retry.evaluate(()=>Object.defineProperty(navigator,"onLine",{configurable:true,value:false}));
    return route.fulfill({status:429,headers:{"retry-after":"2"},json:{}});
  });
  const limited = retry.waitForResponse(response=>response.status()===429);
  await retry.goto(server.resolvedUrls.local[0]+"room/QUICK-PLAY");
  await limited;
  await retry.waitForTimeout(200);
  await retry.evaluate(()=>{
    delete navigator.onLine;
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("online"));
  });
  await retry.getByText(/compatible version|совместимая версия/).waitFor({timeout:5000});
  assert.equal(attempts.length,2);
  assert.ok(attempts[1]-attempts[0]>=1950);
  await retry.close();
  for (const locale of ["en-US","ru-RU"]) {
    const practice = await browser.newPage({locale,viewport:{width:360,height:740}});
    practice.setDefaultTimeout(12000);
    await practice.route("https://telegram.org/**",route=>route.fulfill({
      contentType:"application/javascript",body:'window.Telegram={WebApp:{ready(){},expand(){},initData:"test-proof"}}'
    }));
    await practice.route("**/api/**",route=>route.fulfill({status:204}));
    const errors=[];
    practice.on("console",message=>{
      if(/^Pixel Poker: (screen|coach) error/.test(message.text())) errors.push(message.text());
    });
    practice.on("pageerror",error=>errors.push(error.message));
    await practice.goto(server.resolvedUrls.local[0]);
    await firstTurn(practice);
    await practice.locator(".radio-prompt .coach-context").waitFor();
    const auto=practice.locator(".coach-switches button").last();
    await auto.click();
    await practice.locator(".radio-prompt").click();
    await practice.getByText(/Auto off|Авто выключено/).waitFor();
    assert.equal(await auto.getAttribute("aria-pressed"),"false");
    await practice.keyboard.press("Escape");
    await auto.evaluate(button=>{
      const original=button.setAttribute;
      button.setAttribute=function(name,value){
        if(name==="aria-pressed" && String(value)==="true"){
          delete button.setAttribute;
          throw new Error("test coach");
        }
        return original.call(this,name,value);
      };
    });
    await auto.click();
    await practice.getByText(/Retry coach|Вернуть тренера/).waitFor();
    const move=practice.locator(".actions.choosing .key.mint");
    const before=await move.elementHandle();
    await move.click();
    await practice.waitForFunction(button=>!button.isConnected,before);
    await practice.locator(".seat.mine").waitFor();
    assert.equal(errors.length,1,errors.join("\n"));
    assert.match(errors[0],/^Pixel Poker: coach error/);
    await practice.close();
  }
  const broken = await browser.newPage({locale:"ru-RU"});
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
