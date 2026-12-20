import { afterEach, expect, it, vi } from "vitest";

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
