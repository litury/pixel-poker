import {setHostLanguage} from "@/lib/language";
import { publishPortrait } from "./sdkPortrait";
import {vkName,vkPhoto} from "@/lib/room/vkPhoto";

interface TelegramApp {
  BackButton?:{
    show():void;
    hide():void;
    onClick(handler:()=>void):void;
    offClick(handler:()=>void):void;
  };
  ready(): void;
  expand(): void;
  initDataUnsafe?: { start_param?: string; user?:{language_code?:string} };
  initData?: string;
  HapticFeedback?: { impactOccurred(_style: string): void };
}

interface YandexSdk {
  getPlayer?(_options:{scopes:false}):Promise<{
    isAuthorized():boolean;
    getUniqueID():string;
    getName():string;
    getPhoto(_size:"medium"):string;
  }>;
  environment?:{i18n?:{lang?:string};payload?:string;app?:{id?:string}};
  features?: { LoadingAPI?: { ready(): void } };
  on?(_event: string, _callback: () => void): void;
}

interface HostWindow {
  location?:{hash:string;search?:string};
  dispatchEvent?(_event: Event): boolean;
  Telegram?: { WebApp: TelegramApp };
  vkBridge?: { send(_method: string,params?:Record<string,string>): Promise<unknown> };
  YaGames?: { init(): Promise<YandexSdk> };
}

import {gamePlatform} from "@/lib/platform";
const PLATFORM = gamePlatform();
export function bindBack(_handler:()=>void){
  const button=PLATFORM==="telegram" && (window as HostWindow).Telegram?.WebApp.BackButton;
  if(!button) return;
  button.onClick(_handler);
  button.show();
  return ()=>{
    button.offClick(_handler);
    button.hide();
  };
}
const TELEGRAM_BOT = import.meta.env.VITE_TELEGRAM_BOT;
let yandexId=import.meta.env.VITE_YANDEX_GAME_ID;
const VK_PARAMS = PLATFORM === "vk" && typeof window !== "undefined" ? window.location.search : "";

export function loginProof(_guest: string) {
  if (PLATFORM === "telegram") {
    return { provider: "telegram", proof: (window as HostWindow).Telegram?.WebApp.initData ?? "" };
  }
  if (PLATFORM === "vk") return { provider: "vk", proof: VK_PARAMS };
  return { provider: "web", proof: _guest };
}

export const SDK_SOURCE = PLATFORM === "telegram" ? "https://telegram.org/js/telegram-web-app.js"
  : PLATFORM === "vk" ? "https://unpkg.com/@vkontakte/vk-bridge@2.15.9/dist/browser.min.js"
  : PLATFORM === "yandex" ? (import.meta.env.VITE_YANDEX_HOSTED==="iframe"
    ? "https://sdk.games.s3.yandex.net/sdk.js" : "/sdk.js") : null;

export async function shareVKRoomAsync(_url:string){
  const bridge=(window as HostWindow).vkBridge;
  if(PLATFORM!=="vk" || !bridge || !_url.startsWith("https://vk.com/app")) return false;
  try{
    await bridge.send("VKWebAppShare",{link:_url});
    return true;
  }catch{return false;}
}

export function invitation(_code: string, _origin: string) {
  const quick = _code.match(/^quick_(PLAY|DEEP)_([a-f0-9]{16})$/);
  if (quick) return platformLink(_code) ?? _origin + "/room/QUICK-" + quick[1] + "?join=" + quick[2];
  return platformLink("room_" + _code) ?? (PLATFORM === "yandex" ? _code : _origin + "/room/" + _code);
}

export function shareDestination(_path:string, _origin:string) {
  if (_path === "/daily" || _path === "/league") return platformLink(_path.slice(1)) ?? _origin + _path;
  return _origin + _path;
}

function platformLink(_payload:string) {
  const vkId=import.meta.env.VITE_VK_APP_ID;
  if(PLATFORM==="yandex") return yandexId && /^\d+$/.test(yandexId)
    ? "https://yandex.ru/games/app/"+yandexId+"?payload="+_payload : undefined;
  if(PLATFORM==="vk" && vkId && /^\d+$/.test(vkId)) return "https://vk.com/app"+vkId+"#"+_payload;
  if (PLATFORM === "telegram" && TELEGRAM_BOT && /^\w+$/.test(TELEGRAM_BOT)) {
    return "https://t.me/" + TELEGRAM_BOT + "?startapp=" + _payload;
  }
}

function destination(_payload?:string) {
  const quick = _payload?.match(/^quick_(PLAY|DEEP)_([a-f0-9]{16})$/);
  if (quick) return "/room/QUICK-" + quick[1] + "?join=" + quick[2];
  if (_payload === "league" || _payload === "daily") return "/" + _payload;
  return _payload?.match(/^room_([A-Z0-9]{5})$/)?.[1];
}

export function impact(_strong: boolean) {
  if(import.meta.env.VITE_GAME_PLATFORM==="mobile"){
    void import("@capacitor/haptics").then(({Haptics,ImpactStyle})=>
      Haptics.impact({style:_strong?ImpactStyle.Medium:ImpactStyle.Light})).catch(()=>{});
    return;
  }
  const feedback = (window as HostWindow).Telegram?.WebApp.HapticFeedback;
  if (PLATFORM === "telegram" && feedback) feedback.impactOccurred(_strong ? "medium" : "light");
  else navigator.vibrate?.(_strong ? 16 : 7);
}

let yandexPlayer:YandexSdk|undefined;
let requestVersion=0;
export async function refreshHostPortraitAsync(_host:HostWindow){
  if(PLATFORM!=="vk" && PLATFORM!=="yandex") return;
  const version=++requestVersion;
  if(PLATFORM==="vk"){
    const id=new URLSearchParams(VK_PARAMS || _host.location?.search).get("vk_user_id");
    if(!id || !/^\d+$/.test(id) || !_host.vkBridge) return;
    const info=await _host.vkBridge.send("VKWebAppGetUserInfo") as {id:number;first_name?:string;last_name?:string;photo_200?:string;photo_100?:string};
    if(version!==requestVersion) return;
    if(String(info.id)!==id) return publishPortrait();
    publishPortrait("vk:"+id,"VK",vkName(info,true),vkPhoto(info.photo_200)??vkPhoto(info.photo_100));
  }else if(yandexPlayer?.getPlayer){
    const player=await yandexPlayer.getPlayer({scopes:false});
    if(version!==requestVersion) return;
    if(!player.isAuthorized()) return publishPortrait();
    publishPortrait("yandex:"+player.getUniqueID(),"Яндекс",player.getName(),player.getPhoto("medium"));
  }
}

export async function initializeHostAsync(_host: HostWindow): Promise<string | undefined> {
  if (PLATFORM === "telegram" && _host.Telegram) {
    const app = _host.Telegram.WebApp;
    setHostLanguage(app.initDataUnsafe?.user?.language_code);
    app.ready();
    app.expand();
    return destination(app.initDataUnsafe?.start_param);
  }
  if (PLATFORM === "vk") {
    setHostLanguage(new URLSearchParams(_host.location?.search || VK_PARAMS).get("vk_language")??undefined);
    await _host.vkBridge?.send("VKWebAppInit");
    void refreshHostPortraitAsync(_host).catch(()=>{});
    return destination(_host.location?.hash.slice(1));
  } else if (PLATFORM === "yandex") {
    const sdk = await _host.YaGames?.init();
    if(!sdk) throw new Error("Yandex Games SDK unavailable");
    const id=sdk.environment?.app?.id;
    if(id && /^\d+$/.test(id)) yandexId=id;
    setHostLanguage(sdk?.environment?.i18n?.lang);
    sdk?.on?.("game_api_pause", () => _host.dispatchEvent?.(new Event("pixel-pause")));
    sdk?.on?.("game_api_resume", () => _host.dispatchEvent?.(new Event("pixel-resume")));
    sdk?.features?.LoadingAPI?.ready();
    yandexPlayer=sdk;
    void refreshHostPortraitAsync(_host).catch(()=>{});
    return destination(sdk.environment?.payload);
  }
}
