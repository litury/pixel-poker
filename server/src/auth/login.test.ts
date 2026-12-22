import { createHmac } from "node:crypto";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { createTickets, verifyLogin } from "./index";
import {portraits,tableIdentity} from "./portrait";

afterEach(() => {vi.unstubAllEnvs();vi.unstubAllGlobals();});

it("повторяет загрузку после сетевого сбоя и отдаёт SVG только как JPEG",async()=>{
  const photo_url="https://t.me/i/userpic/320/alice.svg?size=160";
  const proof=new URLSearchParams({user:JSON.stringify({id:42,first_name:"Ира",photo_url})}).toString();
  const identity=tableIdentity({provider:"telegram",proof,shareTelegram:true});
  const path=identity.profile.photo!;
  expect(identity.source).toBe(photo_url);
  const fetchPhoto=vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(
    new Response('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle r="20"/></svg>',{headers:{"Content-Type":"image/svg+xml"}}));
  vi.stubGlobal("fetch",fetchPhoto);
  const photos=portraits();
  const release=photos.register(identity)!;
  const clock=vi.spyOn(Date,"now").mockReturnValue(100);
  try{
    expect(await photos.readAsync(path)).toBeUndefined();
    expect(await photos.readAsync(path)).toBeUndefined();
    expect(fetchPhoto).toHaveBeenCalledOnce();
    clock.mockReturnValue(1600);
    const [image,copy]=await Promise.all([photos.readAsync(path),photos.readAsync(path)]);
    expect(image?.subarray(0,2).toString("hex")).toBe("ffd8");
    expect(copy).toBe(image);
    expect(fetchPhoto).toHaveBeenCalledTimes(2);
  }finally{release();clock.mockRestore();}
});

it.each(["cdn1.telesco.pe","cdn1.telesco.pe.example.org"])("проверяет переход Telegram на %s",async host=>{
  const photo_url="https://t.me/i/userpic/320/alice.jpg";
  const proof=new URLSearchParams({user:JSON.stringify({id:42,first_name:"Ира",photo_url})}).toString();
  const identity=tableIdentity({provider:"telegram",proof,shareTelegram:true});
  const jpeg=await sharp({create:{width:32,height:32,channels:3,background:"blue"}}).jpeg().toBuffer();
  const request=vi.fn().mockResolvedValueOnce(Response.redirect("https://"+host+"/avatar.jpg",302))
    .mockResolvedValueOnce(new Response(new Uint8Array(jpeg),{headers:{"content-type":"image/jpeg"}}));
  vi.stubGlobal("fetch",request);
  const photos=portraits();
  const release=photos.register(identity);
  const image=await photos.readAsync(identity.profile.photo!);
  expect(!!image).toBe(host==="cdn1.telesco.pe");
  expect(request).toHaveBeenCalledTimes(image?2:1);
  release();
});

it("отделяет имя VK от фото и игнорирует отозванное разрешение",async()=>{
  vi.stubEnv("VK_SERVICE_TOKEN","test");
  const request=vi.fn(async()=>Response.json({response:[{id:42,first_name:"Ира",last_name:"Ива\u202eнова"}]}));
  vi.stubGlobal("fetch",request);
  const photos=portraits();
  const login={provider:"vk" as const,proof:"",shareVKName:true,displayName:"Подмена"};
  const notify=vi.fn();
  photos.register(tableIdentity({...login,shareVKName:false,shareFullName:true},"42"),notify);
  expect(request).not.toHaveBeenCalled();
  const stale=tableIdentity(login,"42");
  photos.register(stale,notify)();
  const first=tableIdentity(login,"42");
  const full=tableIdentity({...login,shareFullName:true},"42");
  photos.register(first,notify);
  photos.register(full,notify);
  await vi.waitFor(()=>expect(notify).toHaveBeenCalledTimes(2));
  expect(stale.profile.displayName).toBeUndefined();
  expect(first.profile.displayName).toBe("Ира");
  expect(full.profile).toEqual({platform:"vk",displayName:"Ира Иванова"});
});

it("использует фото VK только с разрешением и подтверждённым ID",async()=>{
  vi.stubEnv("VK_SERVICE_TOKEN","test");
  const login={provider:"vk" as const,proof:"",shareVK:true};
  expect(tableIdentity(login).profile.photo).toBeUndefined();
  expect(tableIdentity({...login,shareVK:false},"42").profile.photo).toBeUndefined();
  const identity=tableIdentity(login,"42");
  const photos=portraits();
  const release=photos.register(identity)!;
  const request=vi.fn(async()=>Response.json({response:[{id:43,photo_200:"https://test.userapi.com/test.jpg"}]}));
  vi.stubGlobal("fetch",request);
  expect(await photos.readAsync(identity.profile.photo!)).toBeUndefined();
  expect(request).toHaveBeenCalledOnce();
  release();
});

it("показывает только подтверждённое имя и временное фото по выбору игрока",async()=>{
  vi.stubEnv("TELEGRAM_BOT_TOKEN","bot-test");
  const source="https://t.me/i/userpic/320/abc_1.jpg";
  const user=JSON.stringify({id:42,first_name:"Ира",last_name:"Иванова",username:"ira_test",photo_url:source});
  const timestamp=String(Math.floor(Date.now()/1000));
  const secret=createHmac("sha256","WebAppData").update("bot-test").digest();
  const hash=createHmac("sha256",secret).update("auth_date="+timestamp+"\nuser="+user).digest("hex");
  const proof=new URLSearchParams({user,hash,auth_date:timestamp}).toString();
  expect(tableIdentity({provider:"telegram",proof,shareTelegram:true,hidePhoto:true,avatar:2})).toEqual({
    profile:{platform:"telegram",displayName:"Ира",avatar:2},
  });
  const tickets=createTickets({playerAsync:async()=>"internal"});
  const issue=(shareTelegram:boolean,auth=proof,shareFullName=false,shareLink=false)=>tickets.issueAsync(new Request("http://localhost/api/ticket",{
    method:"POST",body:JSON.stringify({provider:"telegram",proof:auth,room:"ABCDE",shareTelegram,shareFullName,shareLink,displayName:"Подмена",telegramUsername:"fake_user"}),
  }));
  try{
    expect((await issue(true,proof+"&user=other")).status).toBe(401);
    const privateEntry=tickets.consume((await (await issue(false,proof,true,true)).json()).ticket,"ABCDE");
    expect(privateEntry?.identity).toEqual({profile:{platform:"telegram"}});
    const full=tickets.consume((await (await issue(true,proof,true)).json()).ticket,"ABCDE")!;
    expect(full.identity.profile.displayName).toBe("Ира Иванова");
    expect(full.identity.profile.telegramUsername).toBeUndefined();
    const linked=tickets.consume((await (await issue(true,proof,true,true)).json()).ticket,"ABCDE")!;
    expect(linked.identity.profile.telegramUsername).toBe("ira_test");
    const entry=tickets.consume((await (await issue(true)).json()).ticket,"ABCDE")!;
    const {profile}=entry.identity;
    expect(profile).toEqual({platform:"telegram",displayName:"Ира",photo:expect.stringMatching(/^\/api\/portrait\//)});
    const jpeg=await sharp({create:{width:320,height:240,channels:3,background:"red"}}).withMetadata().jpeg().toBuffer();
    const fetchPhoto=vi.fn(async()=>new Response(new Uint8Array(jpeg),{headers:{"Content-Type":"image/jpeg"}}));
    vi.stubGlobal("fetch",fetchPhoto);
    const photos=portraits();
    const close=photos.register(entry.identity)!;
    const image=await photos.readAsync(profile.photo!);
    const metadata=await sharp(image).metadata();
    expect(metadata).toMatchObject({width:160,height:160,format:"jpeg"});
    expect(metadata.exif).toBeUndefined();
    await photos.readAsync(profile.photo!);
    expect(fetchPhoto).toHaveBeenCalledTimes(1);
    close();
    expect(await photos.readAsync(profile.photo!)).toBeUndefined();
    fetchPhoto.mockResolvedValueOnce(new Response(new Uint8Array([255,216,255,217]),{headers:{"Content-Type":"image/jpeg"}}));
    photos.register(entry.identity);
    expect(await photos.readAsync(profile.photo!)).toBeUndefined();
  }finally{tickets.dispose();}
});

it("не принимает произвольные адреса фото и данные Telegram от гостей",()=>{
  const proof=new URLSearchParams({user:JSON.stringify({id:1,first_name:"Аня",photo_url:"https://t.me.evil.org/i/userpic/a.jpg"})}).toString();
  expect(tableIdentity({provider:"telegram",proof,shareTelegram:true}).source).toBeUndefined();
  expect(tableIdentity({provider:"web",proof,shareTelegram:true,avatar:88}).profile).toEqual({platform:"web"});
});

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
    expect(tickets.consume(ticket,"ABCDE")).toMatchObject({player:"guest",identity:{profile:{platform:"web"}}});
    expect(tickets.consume(ticket,"ABCDE")).toBeUndefined();
  } finally {
    tickets.dispose();
  }
});
