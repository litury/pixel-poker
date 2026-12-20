import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {chromium} from "playwright-core";

const port=Number(process.env.POKER_PORT??8080);
const base="http://127.0.0.1:"+port;
const output=".visual";
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL??"chrome"});
const errors=[];
async function openPage(viewport,locale="ru-RU"){
  const page=await browser.newPage({viewport,reducedMotion:"reduce",locale});
  page.setDefaultTimeout(12000);
  page.on("pageerror",error=>errors.push(error.message));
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
  await page.getByLabel("Settings",{exact:true}).click();
  await page.getByText("Music and coach voice",{exact:true}).click();
  async function preview(label,path){
    const response=page.waitForResponse(item=>new URL(item.url()).pathname===path);
    await page.getByText(label,{exact:true}).click();
    assert.ok((await response).ok());
  }
  await preview("Preview voice","/voice/en/preview-0.mp3");
  await capture(page,"english-settings");
  await page.getByRole("button",{name:"Русский",exact:true}).click();
  await preview("Пример голоса","/voice/preview-0.mp3");
  await page.reload();
  await page.getByLabel("Настройки",{exact:true}).click();
  await page.getByRole("button",{name:"Авто",exact:true}).click();
  await page.locator('html[lang="en"]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("pixel-language")),null);
  const clips=[];
  page.on("request",request=>{
    const path=new URL(request.url()).pathname;
    if(path.startsWith("/voice/")) clips.push(path);
  });
  await page.goto(base+"/solo");
  await page.locator(".coach-voice:enabled").waitFor();
  await page.locator(".coach .radio-prompt:enabled").waitFor();
  await page.locator(".table-title").click();
  await page.waitForFunction(()=>performance.getEntriesByType("resource").some(entry=>entry.name.includes("/voice/en/")));
  assert.ok(clips.length && clips.every(path=>path.startsWith("/voice/en/")));
  await capture(page,"english-coach");
  await page.close();
}

async function duel(viewport){
  const players=await Promise.all([openPage(viewport),openPage(viewport)]);
  for(const [index,page] of players.entries()){
    await page.goto(base+"/duel");
    await page.locator("form.join input").fill(index?"Лена":"Мира");
    await page.locator("form.join button").click();
  }
  for(const page of players) await page.locator(".seat.mine").waitFor();
  const dealer=await players[0].locator(".mine .dealer").count()?players[0]:players[1];
  await dealer.locator(".coach .radio-prompt").waitFor();
  await dealer.locator(".mine .turn-meter").waitFor();
  const box=selector=>dealer.locator(".seat.mine "+selector).boundingBox();
  const [cards,chip,mark,meter]=await Promise.all([".pocket",".dealer",".ai-mark",".turn-meter"].map(box));
  assert.ok(cards.y+cards.height<=chip.y,"Dealer overlaps cards");
  assert.ok(mark.x+mark.width<=meter.x,"AI overlaps timer");
  await capture(dealer,"duel");
  const auto=dealer.locator('[aria-label="Автоход"]');
  await auto.click();
  await dealer.locator(".mine .ai-auto").waitFor();
  await auto.click();
  await dealer.locator(".mine .ai-auto").waitFor({state:"detached"});
  await players[0].locator('[aria-label="Сдаться"]').click();
  await players[0].locator("dialog .key.red").click();
  await players[1].locator(".duel-result .share-button").waitFor();
  await capture(players[1],"result");
  for(const page of players) await page.close();
}

try{
  await languageCheck();
  for(const [width,height] of [[320,568],[390,844],[1280,800]]){
    const viewport={width,height};
    const page=await openPage(viewport);
    await page.goto(base);
    await page.locator(".lobby").waitFor();
    await capture(page,"lobby");
    const artwork=await page.evaluate(()=>performance.getEntriesByType("resource")
      .filter(entry=>entry.decodedBodySize>0).map(entry=>new URL(entry.name).pathname));
    const background=await page.evaluate(()=>matchMedia("(max-aspect-ratio: 4/5)").matches?"portrait":"lake");
    assert.ok(artwork.some(path=>path==="/pixel/"+background+".avif"||path==="/pixel/"+background+".webp"),"Missing lobby background");
    assert.ok(!artwork.some(path=>path.startsWith("/voice/")),"Unexpected lobby voice download");
    await page.goto(base+"/solo");
    await page.locator(".seat.mine .pocket").waitFor();
    await page.locator(".coach .radio-prompt").waitFor();
    await capture(page,"solo");
    await page.locator('[aria-label="История"]').click();
    await page.locator("dialog[open]").waitFor();
    await capture(page,"history");
    await page.close();
    await duel(viewport);
    console.log(width+"×"+height+" OK");
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
