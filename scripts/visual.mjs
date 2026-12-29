import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright-core";
import {firstTurn} from "./firstTurn.mjs";

const port=Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port>0 && port<=65535,"Use npm run test:visual");
const base="http://127.0.0.1:"+port;
for(const [route,title] of [["room/ABCDE","Приглашение за стол"],["daily","Раздача дня"],["league","Дуэли"],["solo","Тренировка"]]){
  const response=await fetch(base+"/"+route);
  assert.equal(response.status,200);
  const html=await response.text();
  for(const tag of ["og","twitter"]) assert.ok(html.includes(tag+':title" content="Pixel Poker · '+title+'"'),route);
}
const output=process.env.PREVIEW_OUTPUT??".visual";
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL??"chrome"});
const deadline=setTimeout(()=>{
  console.error("Visual checks timed out");
  process.exit(1);
},180000);
const errors=[];
async function openPage(viewport,locale="ru-RU"){
  const page=await browser.newPage({viewport,reducedMotion:"reduce",locale});
  page.setDefaultTimeout(12000);
  page.on("pageerror",error=>errors.push(error.message));
  page.on("response",response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith("/api/") && response.status()>=400){
      console.log(path,response.status(),"retry-after",response.headers()["retry-after"]);
    }
  });
  page.on("console",message=>{
    if (/^Pixel Poker: (screen|coach) error/.test(message.text())) errors.push(message.text());
  });
  return page;
}

async function capture(page,name){
  await page.evaluate(()=>document.fonts.ready);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
  await page.screenshot({path:output+"/"+name+"-"+page.viewportSize().width+".png",animations:"disabled"});
}

async function languageCheck(){
  const page=await openPage({width:320,height:568},"en-US");
  await page.goto(base);
  await page.getByRole("link",{name:/Quick table.*200/}).waitFor();
  await capture(page,"english-lobby");
  await page.getByLabel("Settings",{exact:true}).click();
  const crt=page.getByRole("button",{name:"CRT effect"});
  assert.equal(await crt.getAttribute("aria-pressed"),"true");
  await crt.click();
  assert.equal(await page.locator("dialog").getByText("Privacy").count(),0);
  await page.getByText("Sound and voice",{exact:true}).click();
  assert.equal(await page.getByRole("slider",{name:"Music"}).inputValue(),"32");
  const modes=page.locator(".voice-modes");
  await modes.getByRole("button",{name:"Key"}).click();
  async function preview(label,path){
    const response=page.waitForResponse(item=>new URL(item.url()).pathname===path);
    await page.getByText(label,{exact:true}).click();
    assert.ok((await response).ok());
  }
  await preview("Preview voice","/voice/en/preview-0.mp3");
  await capture(page,"english-settings");
  await page.getByRole("button",{name:"Русский",exact:true}).click();
  assert.equal(await modes.locator("[aria-pressed=true]").innerText(),"Важное");
  await preview("Пример голоса","/voice/preview-0.mp3");
  await capture(page,"russian-settings");
  await page.reload();
  await page.getByLabel("Настройки",{exact:true}).click();
  assert.equal(await page.getByRole("button",{name:"Эффект ЭЛТ"}).getAttribute("aria-pressed"),"false");
  await page.getByText("Звук и голос",{exact:true}).click();
  assert.equal(await modes.locator("[aria-pressed=true]").innerText(),"Важное");
  await modes.getByRole("button",{name:"Всегда"}).click();
  await page.getByRole("button",{name:"Авто",exact:true}).click();
  await page.locator('html[lang="en"]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("pixel-language")),null);
  const clips=[];
  page.on("request",request=>{
    const path=new URL(request.url()).pathname;
    if(path.startsWith("/voice/")) clips.push(path);
  });
  await firstTurn(page);
  await page.locator(".coach-voice:enabled").waitFor();
  await page.locator(".coach .radio-prompt:enabled").waitFor();
  await page.locator(".table-title").click();
  await page.waitForFunction(()=>performance.getEntriesByType("resource").some(entry=>entry.name.includes("/voice/en/")));
  assert.ok(clips.length && clips.every(path=>path.startsWith("/voice/en/")));
  await capture(page,"english-coach");
  const actions=page.locator(".actions.choosing>.key");
  assert.ok(await actions.last().evaluate(button=>button.classList.contains("red")));
  await page.getByLabel("Settings",{exact:true}).click();
  await page.getByRole("button",{name:/Fold on the left/}).click();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({state:"detached"});
  assert.ok(await actions.first().evaluate(button=>button.classList.contains("red")));
  assert.ok(await actions.nth(1).evaluate(button=>button.classList.contains("mint")));
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("pixel-table")).foldLeft),true);
  await page.close();
}

async function duel(viewport){
  const players=await Promise.all([openPage(viewport),openPage(viewport)]);
  const aliases=new Set();
  for(const page of players){
    await page.goto(base+"/league");
    const alias=page.locator("form.join strong").filter({hasNotText:/^Player$/});
    await alias.waitFor();
    aliases.add(await alias.innerText());
    await page.locator("form.join button").click();
  }
  assert.equal(aliases.size,2);
  for(const page of players) await page.locator(".seat.mine").waitFor();
  await players[1].reload();
  await players[1].locator(".seat.mine").waitFor();
  const dealer=await players[0].locator(".mine .dealer").count()?players[0]:players[1];
  await dealer.locator(".coach .radio-prompt:enabled").waitFor();
  await dealer.locator(".mine .turn-meter").waitFor();
  const box=selector=>dealer.locator(".seat.mine "+selector).boundingBox();
  const [cards,chip,mark,meter]=await Promise.all([".pocket",".dealer",".ai-mark",".cord"].map(box));
  assert.ok(cards.y+cards.height<=chip.y,"Dealer overlaps cards");
  assert.ok(mark.x+mark.width<=meter.x || mark.y+mark.height<=meter.y,"AI overlaps timer");
  const [stack,seconds]=await Promise.all([".stack",".turn-meter b"].map(box));
  assert.ok(stack.y+stack.height<=seconds.y && seconds.x+seconds.width<=viewport.width,"Timer overlaps stack or leaves screen");
  await capture(dealer,"ranked");
  const auto=dealer.locator('[aria-label="Автоход"]');
  {
    assert.equal(await auto.count(),1);
    const tips=dealer.locator('[aria-label="Подсказки"]');
    await tips.click();
    await dealer.getByText("Подсказки выключены").waitFor();
    await tips.click();
    await dealer.locator(".coach .radio-prompt:enabled").waitFor();
    await auto.click();
    await dealer.locator(".mine .ai-auto").waitFor();
    await auto.click();
    await dealer.locator(".mine .ai-auto").waitFor({state:"detached"});
  }
  await players[0].getByRole("button",{name:"Сдаться",exact:true}).click();
  await players[0].locator("dialog .key.red").click();
  await players[1].locator(".duel-result .share-button").waitFor();
  await capture(players[1],"result");
  if(viewport.width===390){
    const winner=players[1];
    const visitor=await openPage(viewport);
    await winner.evaluate(()=>document.querySelector('meta[name="platform"]').content="vk");
    await winner.setViewportSize({width:390,height:490});
    const result=await winner.locator(".results-page").elementHandle();
    await result.evaluate(element=>element.scrollTop=100);
    await visitor.goto(base+"/ranking");
    await visitor.locator(".rank-name").first().click();
    await visitor.waitForFunction(()=>!!history.state?.pixelPanel);
    assert.equal(await result.evaluate(element=>element.scrollTop),100);
    const profile=await visitor.locator("dialog[open]").elementHandle();
    const online=await visitor.locator(".rank-heading [role=status]").textContent();
    await players[0].close();
    await visitor.waitForFunction(value=>document.querySelector(".rank-heading [role=status]")?.textContent!==value,online);
    assert.ok(await profile.evaluate(element=>element.isConnected && element.open));
    await visitor.close();
  }
  for(const page of players) await page.close();
}

async function ranking(viewport){
  const page=await openPage(viewport);
  await page.goto(base);
  const enter=()=>page.locator('a[href="/ranking"]').first().click();
  await enter();
  const rows=page.locator(".rank-rows tbody tr");
  await rows.nth(1).waitFor();
  await capture(page,"leaderboard");
  if(viewport.width===390){
    await page.evaluate(()=>document.querySelector('meta[name="platform"]').content="vk");
    await page.setViewportSize({width:911,height:460});
    const ranking=page.locator(".ranking-page");
    await page.mouse.move(450,340);
    await page.mouse.wheel(0,120);
    await page.waitForFunction(()=>document.querySelector(".ranking-page").scrollTop>0);
    const before=await ranking.evaluate(element=>element.scrollTop);
    const status=page.locator(".rank-heading [role=status]");
    const online=await status.textContent();
    const guest=await openPage(viewport);
    await guest.goto(base+"/ranking");
    await guest.locator(".rank-rows").waitFor();
    await page.waitForFunction(value=>document.querySelector(".rank-heading [role=status]")?.textContent!==value,online);
    assert.equal(await ranking.evaluate(element=>element.scrollTop),before);
    await guest.close();
    await page.setViewportSize(viewport);
    await page.evaluate(()=>document.querySelector('meta[name="platform"]').content="web");
  }
  await page.getByRole("button",{name:"Как меняется рейтинг?"}).click();
  await page.waitForFunction(()=>!!history.state?.pixelPanel);
  await page.goBack();
  await page.locator("dialog[open]").waitFor({state:"detached"});
  await rows.nth(1).waitFor();
  await page.getByRole("button",{name:"Фишки",exact:true}).click();
  await page.getByText("Прибыль за быстрым столом",{exact:false}).waitFor();
  await page.getByRole("button",{name:"Эта неделя"}).click();
  await page.getByText("Новый зачёт",{exact:false}).waitFor();
  await page.getByText("Загрузка…",{exact:true}).waitFor({state:"hidden"});
  assert.equal(await page.getByText("Балансы недоступны").count(),0);
  await capture(page,"weekly");
  const favorites=page.locator(".rank-filters .follow");
  await favorites.click();
  assert.equal(await favorites.getAttribute("aria-pressed"),"true");
  assert.equal(await page.locator(".rank-filters .segments>span").count(),0);
  await page.getByRole("button",{name:"Лига",exact:true}).click();
  await rows.nth(1).waitFor();
  const dialog=page.locator("dialog[open]");
  assert.equal(await dialog.count(),0);
  for(const row of [rows.first(),rows.nth(1)]){
    await row.locator("td").first().click();
    assert.equal(await dialog.count(),0);
    const name=row.locator(".rank-name");
    await name.click();
    await dialog.waitFor();
    assert.equal(await dialog.getAttribute("aria-label"),await name.textContent());
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"detached"});
  }
  await page.getByRole("button",{name:"Как меняется рейтинг?"}).click();
  await dialog.waitFor();
  if(viewport.width<=760) await dialog.locator(".popup-return button").click();
  else await page.keyboard.press("Escape");
  await dialog.waitFor({state:"detached"});
  const lobby=page.locator('a[href="/"]:visible');
  assert.equal(await lobby.count(),1);
  if(viewport.width<=760){
    const box=await lobby.boundingBox();
    assert.ok(box.y>viewport.height*.75 && box.x>=viewport.width/2);
  }
  await lobby.click();
  await enter();
  await rows.first().waitFor();
  assert.equal(await dialog.count(),0);
  await page.close();
}

async function privateSeatExitCheck(){
  const pages=await Promise.all([0,1,2].map(()=>openPage({width:911,height:700})));
  const [host,second,third]=pages;
  try{
    for(const page of pages){
      await page.emulateMedia({reducedMotion:"no-preference"});
      const ticket=page.waitForResponse(response=>new URL(response.url()).pathname==="/api/ticket");
      await page.goto(base+"/room/EXIT3");
      const response=await ticket;
      const retry=response.status()===429 ? Number(response.headers()["retry-after"]) : 0;
      assert.ok(Number.isFinite(retry) && retry>=0 && retry<=30);
      await page.locator(".room-panel form strong").filter({hasNotText:/^Player$/}).waitFor({timeout:12000+retry*1000});
      if(page===third){
        await host.getByRole("button",{name:"Начать",exact:true}).hover();
        await host.mouse.down();
      }
      await page.locator(".room-panel form button").click();
      await page.getByRole("button",{name:"Выйти из-за стола"}).waitFor();
    }
    await host.locator(".room-code").filter({hasText:"3/6"}).waitFor();
    await host.mouse.up();
    await second.locator(".move-feed button.table-back").hover();
    await second.mouse.down();
    await host.getByRole("button",{name:/^Рейз$/i}).click();
    await host.locator(".submit-bet").click({delay:350});
    await second.getByRole("button",{name:/^Колл /i}).waitFor();
    await second.mouse.up();
    await second.getByRole("button",{name:"Продолжить",exact:true}).click();
    for(const page of [third,second]){
      await page.getByRole("button",{name:"Выйти из-за стола"}).click();
      await page.getByRole("button",{name:"Выйти сейчас",exact:true}).click();
      await page.locator(".lobby").waitFor();
    }
    await host.waitForFunction(()=>document.querySelectorAll(".stage button.seat-tag").length===1 ||
      document.body.innerText.includes("Не удалось открыть экран"));
    assert.equal(await host.locator(".stage button.seat-tag").count(),1);
  }finally{
    await Promise.all(pages.map(page=>page.close()));
  }
}

async function interruptedExitCheck(){
  const page=await openPage({width:390,height:844});
  try{
    let interrupt=true;
    await page.routeWebSocket("**/ws/**",socket=>{
      const server=socket.connectToServer();
      socket.onMessage(message=>{
        if(interrupt && JSON.parse(String(message)).type==="leave"){
          interrupt=false;
          socket.close();
          server.close();
        }else server.send(message);
      });
    });
    await page.goto(base+"/room/RETRY");
    await page.locator(".room-panel form strong").filter({hasNotText:/^Player$/}).waitFor();
    await page.locator(".room-panel form button").click();
    await page.locator("button.table-back").click();
    await page.getByRole("button",{name:"Выйти сейчас"}).click();
    await page.locator("dialog[open]").getByRole("button",{name:"Повторить"}).click();
    await page.locator(".lobby").waitFor();
  }finally{
    await page.close();
  }
}

try{
  await languageCheck();
  for(const [width,height] of [[320,568],[390,844],[1280,800]]){
    const viewport={width,height};
    const page=await openPage(viewport);
    await page.goto(base);
    await page.locator(".lobby").waitFor();
    await capture(page,"lobby");
    const lobby=await page.evaluate(()=>({
      readyMs:Math.round(performance.now()),
      transferredKiB:Math.round([...performance.getEntriesByType("navigation"),...performance.getEntriesByType("resource")].reduce((total,entry)=>total+entry.transferSize,0)/1024),
    }));
    console.log("Lobby",width,lobby);
    assert.ok(lobby.transferredKiB <= 250, "Lobby exceeds 250 KiB at " + width);
    await page.getByRole("button",{name:"Мои фишки"}).click();
    await page.locator(".progress-total").filter({hasText:"Сегодня"}).waitFor();
    await capture(page,"progress");
    await page.getByText("Итоги быстрого стола",{exact:true}).click();
    await page.locator("dialog .segments button").last().click();
    await page.getByText("Здесь раздачи",{exact:false}).waitFor();
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({state:"detached"});
    const artwork=await page.evaluate(()=>performance.getEntriesByType("resource")
      .filter(entry=>entry.decodedBodySize>0).map(entry=>new URL(entry.name).pathname));
    const background=await page.evaluate(()=>matchMedia("(max-aspect-ratio: 4/5)").matches?"portrait":"lake");
    assert.ok(artwork.some(path=>path==="/pixel/"+background+".avif"||path==="/pixel/"+background+".webp"),"Missing lobby background");
    assert.ok(!artwork.some(path=>path.startsWith("/voice/")),"Unexpected lobby voice download");
    const quick=page.locator(".lobby-menu .gold");
    assert.equal(await quick.getAttribute("href"),"/room/QUICK-PLAY");
    if(width===390){
      await quick.click();
      await page.locator(".seat.mine .pocket").waitFor();
      await page.locator(".table-back").click();
      await page.locator(".exit-sheet .key.red").click();
      await page.locator(".lobby").waitFor();
    }
    await firstTurn(page,()=>page.locator('.lobby-menu a[href="/solo"]').click());
    await page.locator(".seat.mine .pocket").waitFor();
    const navigation=page.locator(".table-back:visible");
    assert.equal(await navigation.count(),1);
    assert.equal(await navigation.evaluate(button=>!!button.closest(".move-feed")),true);
    await page.locator(".coach .radio-prompt").waitFor();
    await capture(page,"solo");
    const moves=page.locator(".recent");
    const actions=page.locator(".actions");
    const before=await actions.boundingBox();
    const coach=page.locator(".coach");
    const coachBefore=await coach.boundingBox();
    await moves.click();
    const log=await page.locator(".move-log").boundingBox();
    const pocket=await page.locator(".seat.mine .pocket").boundingBox();
    assert.ok(log.y+log.height<=pocket.y || log.x>=pocket.x+pocket.width,"Log covers cards");
    assert.ok(log.y>=0 && log.y+log.height<=(await moves.boundingBox()).y,"Log must open above the feed");
    assert.deepEqual(await coach.boundingBox(),coachBefore,"Log shifts coach");
    assert.equal(await moves.getAttribute("aria-expanded"),"true");
    assert.equal((await actions.boundingBox()).y,before.y,"Log shifts controls");
    await page.keyboard.press("Escape");
    await page.locator(".move-log").waitFor({state:"detached"});
    assert.ok(await moves.evaluate(button=>document.activeElement===button));
    await moves.click();
    await page.locator(".table-title").click();
    await page.locator(".move-log").waitFor({state:"detached"});
    const raise=page.locator(".actions.choosing>.key.gold");
    await raise.waitFor();
    if(await raise.isEnabled()){
      await raise.click();
      const amount=page.locator(".wager input[type=range]");
      await amount.press("ArrowRight");
      const selected=await amount.inputValue();
      assert.ok(await coach.isVisible());
      await moves.click();
      await page.keyboard.press("Escape");
      assert.equal(await amount.inputValue(),selected,"Log resets the bet");
      await page.locator(".wager .cancel").click();
    }
    await page.locator('[aria-label="История"]').click();
    await page.locator("dialog[open]").waitFor();
    await capture(page,"history");
    await page.goto(base+"/profile");
    await page.locator(".profile-id").waitFor();
    await page.getByRole("button",{name:"Стиль игры онлайн"}).click();
    await page.locator(".play-comparison").waitFor();
    await page.locator(".play-comparison").getByRole("button",{name:"Дуэли"}).click();
    await page.locator(".play-comparison").getByRole("button",{name:"Автоход"}).click();
    await capture(page,"comparison");
    await page.getByRole("button",{name:"Мой аккаунт"}).click();
    await page.getByRole("button",{name:"Получить код"}).click();
    const qr=page.locator(".account-links img");
    await qr.waitFor();
    await page.waitForFunction(()=>document.querySelector(".account-links img")?.naturalWidth>0);
    await capture(page,"account");
    if(width===390){
      const code=await page.locator(".account-links .account-id").last().innerText();
      const other=await openPage(viewport,"en-US");
      await other.goto(base+"/profile#pair="+code.trim().toLowerCase());
      await other.locator(".account-links .mint").click();
      await page.getByRole("button",{name:"Подтвердить",exact:true}).click();
      await other.locator(".account-links .account-row span").nth(1).waitFor();
      assert.equal(await other.evaluate(()=>location.hash),"");
      await other.close();
    }else await page.locator(".account-links").getByRole("button",{name:"Отменить"}).click();
    await page.close();
    await duel(viewport);
    await ranking(viewport);
    console.log(width+"×"+height+" OK");
  }
  await privateSeatExitCheck();
  await interruptedExitCheck();
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  clearTimeout(deadline);
}
process.exit(process.exitCode??0);
