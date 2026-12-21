import { afterEach, expect, it, vi } from "vitest";
import {vkPhoto} from "@/lib/room/vkPhoto";

it("не показывает заглушки VK и посторонние URL как аватар",()=>{
  expect(vkPhoto("https://vk.com/images/camera_200.png")).toBeUndefined();
  expect(vkPhoto("https://vk.com.evil.example/a.jpg")).toBeUndefined();
  expect(vkPhoto("https://sun1-5.vkuserphoto.ru/a.jpg?size=100")).toBe("https://sun1-5.vkuserphoto.ru/a.jpg?size=100");
});

it("не смешивает выбранные персонажи двух профилей",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","telegram");
  const data=new Map<string,string>();
  const app={initData:""};
  vi.stubGlobal("window",Object.assign(new EventTarget(),{Telegram:{WebApp:app}}));
  vi.stubGlobal("localStorage",{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)});
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json(null)));
  const {selectPortrait,portraitSlot}=await import("./portrait");
  const proof=(id:number)=>new URLSearchParams({user:JSON.stringify({id,first_name:"Ира"})}).toString();
  app.initData=proof(42);
  selectPortrait("telegram:42",true,3);
  app.initData=proof(43);
  expect(portraitSlot()).toBe(0);
  selectPortrait("telegram:43",true,1);
  app.initData=proof(42);
  expect(portraitSlot()).toBe(3);
});

it("показывает имя и фото по умолчанию и сохраняет выбор ника для конкретного аккаунта",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","telegram");
  const getItem=vi.fn((key:string):string|null=>key==="pixel-table-identity:42"?"alias":null);
  vi.stubGlobal("localStorage",{getItem});
  const app={initData:""};
  vi.stubGlobal("window",Object.assign(new EventTarget(),{Telegram:{WebApp:app}}));
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json(null)));
  const {syncPortrait}=await import("./portrait");
  const {telegramSharing}=await import("./TableIdentity");
  const proof=(id:number)=>new URLSearchParams({user:JSON.stringify({id,first_name:"Ира",last_name:"Иванова",username:"ira_test"})}).toString();
  for(const id of [42,43]){
    app.initData=proof(id);
    const loading=syncPortrait();
    expect(telegramSharing(app.initData)).toMatchObject({hidePhoto:true});
    await loading;
  }
  expect(telegramSharing(proof(43))).toEqual({shareTelegram:true,shareFullName:false,shareLink:false});
  expect(telegramSharing(proof(42))).toEqual({shareTelegram:false,shareFullName:false,shareLink:false});
  getItem.mockReturnValue("name-linked");
  expect(telegramSharing(proof(42))).toEqual({shareTelegram:true,shareFullName:false,shareLink:true});
  expect(telegramSharing("")).toEqual({});
});

it("заменяет фото на персонажа только для выбранного аккаунта",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","telegram");
  vi.stubGlobal("window",new EventTarget());
  const data=new Map<string,string>();
  vi.stubGlobal("localStorage",{getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)});
  const {selectPortrait}=await import("./portrait");
  const {telegramSharing}=await import("./TableIdentity");
  const proof=new URLSearchParams({user:JSON.stringify({id:42,first_name:"Ира"})}).toString();
  selectPortrait("telegram:42",false);
  selectPortrait("telegram:43",true);
  expect(telegramSharing(proof)).not.toHaveProperty("hidePhoto");
  selectPortrait("telegram:42",true);
  expect(telegramSharing(proof)).toMatchObject({shareTelegram:true,hidePhoto:true});
  selectPortrait("telegram:42",false);
  expect(telegramSharing(proof)).not.toHaveProperty("hidePhoto");
});

it.each(["telegram","vk","yandex"])("uses %s language before the browser preference",async platform=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM",platform);
  vi.stubGlobal("window",Object.assign(new EventTarget(),{location:new URL("https://example.org/")}));
  vi.stubGlobal("navigator",{languages:["en-US"]});
  const {initializeHostAsync}=await import("./parts/host");
  const {currentLanguage}=await import("@/lib/language");
  expect(currentLanguage()).toBe("en");
  await initializeHostAsync({
    Telegram:{WebApp:{ready:vi.fn(),expand:vi.fn(),initDataUnsafe:{user:{language_code:"ru"}}}},
    location:{hash:"",search:"?vk_language=ru_RU"},
    YaGames:{init:async()=>({environment:{i18n:{lang:"ru"}}})},
  });
  expect(currentLanguage()).toBe("ru");
});

it("подключает и снимает обработчик Telegram BackButton",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","telegram");
  const button={onClick:vi.fn(),offClick:vi.fn(),show:vi.fn(),hide:vi.fn()};
  vi.stubGlobal("window",{Telegram:{WebApp:{BackButton:button}}});
  const {bindBack}=await import("./parts/host");
  const handler=vi.fn();
  const release=bindBack(handler);
  expect(button.onClick).toHaveBeenCalledWith(handler);
  expect(button.show).toHaveBeenCalledOnce();
  release?.();
  expect(button.offClick).toHaveBeenCalledWith(handler);
  expect(button.hide).toHaveBeenCalledOnce();
});

it("открывает только корректное приглашение VK",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","vk");
  vi.stubEnv("NEXT_PUBLIC_VK_APP_ID","123");
  const {invitation,initializeHostAsync}=await import("./parts/host");
  const host={location:new URL(invitation("ABCDE","https://example.org")),vkBridge:{send:vi.fn()}};
  expect(host.location.href).toBe("https://vk.com/app123#room_ABCDE");
  await expect(initializeHostAsync(host)).resolves.toBe("ABCDE");
  host.location.hash="#room_ABCDE/other";
  await expect(initializeHostAsync(host)).resolves.toBeUndefined();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("выбирает SDK Яндекс Игр и веб-хранилище для гостя",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","yandex");
  const {SDK_SOURCE}=await import("./parts/host");
  const {archivePlatform}=await import("@/lib/platform");
  expect(SDK_SOURCE).toBe("/sdk.js");
  expect(archivePlatform()).toBe("web");
});

it("формирует веб-приглашение без SDK", async () => {
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM", "web");
  const { invitation, SDK_SOURCE } = await import("./parts/host");
  expect(invitation("ABCDE", "https://example.org")).toBe("https://example.org/room/ABCDE");
  expect(SDK_SOURCE).toBeNull();
});

it("открывает только код стола из payload Яндекса и не уводит гостя на сайт",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","yandex");
  vi.stubEnv("NEXT_PUBLIC_YANDEX_HOSTED","iframe");
  vi.stubEnv("NEXT_PUBLIC_YANDEX_GAME_ID","");
  const {SDK_SOURCE,invitation,initializeHostAsync}=await import("./parts/host");
  expect(SDK_SOURCE).toBe("https://sdk.games.s3.yandex.net/sdk.js");
  expect(invitation("ABCDE","https://example.org")).toBe("ABCDE");
  const ready=vi.fn();
  const environment={app:{id:"123"},payload:"room_ABCDE"};
  const host={YaGames:{init:async()=>({environment,features:{LoadingAPI:{ready}}})}};
  await expect(initializeHostAsync(host)).resolves.toBe("ABCDE");
  expect(ready).toHaveBeenCalledOnce();
  expect(invitation("ABCDE","https://example.org")).toBe("https://yandex.ru/games/app/123?payload=room_ABCDE");
  environment.payload="room_ABCDE/other";
  await expect(initializeHostAsync(host)).resolves.toBeUndefined();
});

it("не обращается к внешним моделям и Plus в Яндекс Играх",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","yandex");
  const request=vi.fn();
  vi.stubGlobal("fetch",request);
  const {coachStatus}=await import("@/lib/coach/status");
  const {plusRequest}=await import("@/components/plusClient");
  await expect(coachStatus()).resolves.toEqual({jev:false,review:false});
  await expect(plusRequest({action:"status"})).rejects.toThrow("unavailable");
  expect(request).not.toHaveBeenCalled();
});

it("отправляет приглашение через VK Bridge и допускает резервное копирование",async()=>{
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM","vk");
  vi.stubEnv("NEXT_PUBLIC_VK_APP_ID","123");
  const send=vi.fn();
  vi.stubGlobal("window",{vkBridge:{send},location:{search:""}});
  const {invitation,shareVKRoom}=await import("./parts/host");
  const link=invitation("ABCDE","https://example.org");
  expect(await shareVKRoom(link)).toBe(true);
  expect(send).toHaveBeenCalledWith("VKWebAppShare",{link});
  send.mockRejectedValueOnce(new Error("unsupported"));
  expect(await shareVKRoom(link)).toBe(false);
});

it("принимает из Telegram только код комнаты", async () => {
  vi.stubEnv("NEXT_PUBLIC_GAME_PLATFORM", "telegram");
  vi.stubEnv("NEXT_PUBLIC_TELEGRAM_BOT", "poker_test_bot");
  const { invitation, initializeHostAsync } = await import("./parts/host");
  const start = new URL(invitation("ABCDE", "https://example.org")).searchParams.get("startapp");
  const app = { ready: vi.fn(), expand: vi.fn(), initDataUnsafe: { start_param: start ?? "" } };
  const host = { Telegram: { WebApp: app } };
  await expect(initializeHostAsync(host)).resolves.toBe("ABCDE");
  app.initDataUnsafe.start_param = "room_ABCDE/other";
  await expect(initializeHostAsync(host)).resolves.toBeUndefined();
});
