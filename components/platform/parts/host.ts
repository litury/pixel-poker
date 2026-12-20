import {setHostLanguage} from "@/lib/language";

interface TelegramApp {
  ready(): void;
  expand(): void;
  initDataUnsafe?: { start_param?: string; user?:{language_code?:string} };
  initData?: string;
  HapticFeedback?: { impactOccurred(_style: string): void };
}

interface YandexSdk {
  environment?:{i18n?:{lang?:string}};
  features?: { LoadingAPI?: { ready(): void } };
  on?(_event: string, _callback: () => void): void;
}

interface HostWindow {
  location?:{hash:string;search?:string};
  dispatchEvent?(_event: Event): boolean;
  Telegram?: { WebApp: TelegramApp };
  vkBridge?: { send(_method: string): Promise<unknown> };
  YaGames?: { init(): Promise<YandexSdk> };
}

import {gamePlatform} from "@/lib/platform";
const PLATFORM = gamePlatform();
const TELEGRAM_BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT;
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
  : PLATFORM === "yandex" ? "/sdk.js" : null;

export function invitation(_code: string, _origin: string) {
  const vkId=process.env.NEXT_PUBLIC_VK_APP_ID;
  if(PLATFORM==="vk" && vkId && /^\d+$/.test(vkId)) return "https://vk.com/app"+vkId+"#room_"+_code;
  if (PLATFORM === "telegram" && TELEGRAM_BOT && /^\w+$/.test(TELEGRAM_BOT)) {
    return "https://t.me/" + TELEGRAM_BOT + "?startapp=room_" + _code;
  }
  return _origin + "/room/" + _code;
}

export function impact(_strong: boolean) {
  const feedback = (window as HostWindow).Telegram?.WebApp.HapticFeedback;
  if (PLATFORM === "telegram" && feedback) feedback.impactOccurred(_strong ? "medium" : "light");
  else navigator.vibrate?.(_strong ? 16 : 7);
}

export async function initializeHostAsync(_host: HostWindow): Promise<string | undefined> {
  if (PLATFORM === "telegram" && _host.Telegram) {
    const app = _host.Telegram.WebApp;
    setHostLanguage(app.initDataUnsafe?.user?.language_code);
    app.ready();
    app.expand();
    return app.initDataUnsafe?.start_param?.match(/^room_([A-Z0-9]{5})$/)?.[1];
  }
  if (PLATFORM === "vk") {
    setHostLanguage(new URLSearchParams(_host.location?.search || VK_PARAMS).get("vk_language")??undefined);
    await _host.vkBridge?.send("VKWebAppInit");
    return _host.location?.hash.match(/^#room_([A-Z0-9]{5})$/)?.[1];
  } else if (PLATFORM === "yandex") {
    const sdk = await _host.YaGames?.init();
    setHostLanguage(sdk?.environment?.i18n?.lang);
    sdk?.on?.("game_api_pause", () => _host.dispatchEvent?.(new Event("pixel-pause")));
    sdk?.on?.("game_api_resume", () => _host.dispatchEvent?.(new Event("pixel-resume")));
    sdk?.features?.LoadingAPI?.ready();
  }
}
