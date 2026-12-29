import { watch, onMount } from "@/client/reactivity";
import { createSignal, Show, onCleanup } from "solid-js";
import type { JSX } from "@solidjs/web";
import { useText } from "@/components/locale";
import Script from "@/client/Script";
import { usePathname, useRouter } from "@/client";
import { bindBack, impact, initializeHostAsync, loginProof, SDK_SOURCE } from "./host";
import { gamePlatform } from "@/lib/platform";
import { startTrainingSync } from "@/client/trainingSync";
export default function Platform(_props: { children: JSX.Element }) {
  const text = useText();
  const telegram = gamePlatform() === "telegram";
  const router = useRouter();
  let started = false;
  const path = usePathname();
  const [ready, setReady] = createSignal(false);
  const [attempt, retry] = createSignal(0);
  const [failed, setFailed] = createSignal(false);
  const reload = () => {
    setFailed(false);
    retry(value => value + 1);
  };
  watch(() => [attempt(), ready()], () => {
    if (!telegram || ready()) return;
    const timer = window.setTimeout(() => setFailed(true), 10000);
    return () => window.clearTimeout(timer);
  });
  const initializeAsync = async () => {
    if (started) return;
    started = true;
    try {
      const room = await initializeHostAsync(window);
      if (telegram && !loginProof("").proof) {
        started = false;
        setFailed(true);
        return;
      }
      if (room && location.pathname === "/") router.replace(room.startsWith("/") ? room : "/room/" + room);
      setReady(true);
      window.dispatchEvent(new Event("pixel-platform-ready"));
      window.dispatchEvent(new Event("pixel-table-identity"));
    } catch {
      started = false;
      setFailed(true);
    }
  };
  onMount(() => {
    onCleanup(startTrainingSync());
    if(import.meta.env.VITE_GAME_PLATFORM==="mobile"){
      const state=import("@capacitor/app").then(({App})=>App.addListener("appStateChange",({isActive})=>{
        window.dispatchEvent(new Event(isActive?"pixel-resume":"pixel-pause"));
      }));
      onCleanup(()=>void state.then(listener=>listener.remove()));
    }
    function resume() {
      if (document.hidden) return;
      if (failed() && !ready()) {
        reload();
      } else if (!started && SDK_SOURCE) {
        if ("Telegram" in window || "vkBridge" in window || "YaGames" in window) void initializeAsync();
      } else {
        window.dispatchEvent(new Event("pixel-table-identity"));
      }
    }
    window.addEventListener("online", resume);
    window.addEventListener("pixel-account-linked", resume);
    document.addEventListener("visibilitychange", resume);
    onCleanup(() => {
      window.removeEventListener("online", resume);
      window.removeEventListener("pixel-account-linked", resume);
      document.removeEventListener("visibilitychange", resume);
    });
  });
  watch(() => [path(), ready()], () => {
    const activeDialog = () => Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
    const back = () => {
      const dialog = activeDialog();
      if (dialog) {
        const inner = dialog.querySelector<HTMLButtonElement>(".panel-back");
        if (inner) inner.click();else dialog.dispatchEvent(new Event("cancel", {
          cancelable: true
        }));
      } else if (document.querySelector(".game-shell")) {
        const target = document.querySelector<HTMLElement>(".game-shell .table-back");
        const expanded = document.querySelector<HTMLElement>(".move-feed [aria-expanded=true]");
        (expanded ?? target)?.click();
      } else if (document.querySelector(".menu-dock")) router.replace("/");else return;
      if (document.documentElement.dataset.haptics === "on") impact(false);
    };
    let start: Touch | undefined;
    const begin = (_event: TouchEvent) => {
      start = undefined;
      if (_event.touches.length !== 1 || !matchMedia("(max-width:760px)").matches) return;
      if (!(_event.target instanceof Element) || !_event.target.closest(".menu-popup,.lab:has(.menu-dock)") || _event.target.closest("input,select,textarea,button,a,[role=slider]")) return;
      if (_event.touches[0].clientX > 30) start = _event.touches[0];
    };
    const end = (_event: TouchEvent) => {
      const origin = start;
      start = undefined;
      const touch = _event.changedTouches[0];
      if (!origin || !touch || touch.identifier !== origin.identifier) return;
      const distance = touch.clientX - origin.clientX;
      if (distance > 90 && distance > 3 * Math.abs(touch.clientY - origin.clientY)) back();
    };
    let release: (() => void) | undefined;
    const sync = () => {
      if (!ready()) return;
      if (activeDialog() || document.querySelector(".menu-dock,.game-shell")) release ??= bindBack(back);else {
        release?.();
        release = undefined;
      }
    };
    if(gamePlatform()==="android"){
      const handler=import("@capacitor/app").then(({App})=>App.addListener("backButton",()=>{
        if(activeDialog() || document.querySelector(".menu-dock,.game-shell")) back();
        else if(location.pathname!=="/") router.replace("/");
        else void App.minimizeApp();
      }));
      onCleanup(()=>void handler.then(listener=>listener.remove()));
    }
    window.addEventListener("pixel-navigation", sync);
    sync();
    document.addEventListener("touchstart", begin, {
      passive: true
    });
    document.addEventListener("touchend", end, {
      passive: true
    });
    onCleanup(() => {
      window.removeEventListener("pixel-navigation", sync);
      release?.();
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchend", end);
    });
  });
  return <>
    {SDK_SOURCE && <Show keyed when={String(attempt())}>{_key =>
      <Script src={SDK_SOURCE + (_key === "0" ? "" : "?retry=" + _key)}
        onError={() => setFailed(true)} onReady={() => void initializeAsync()} />
    }</Show>}
    <Show when={!telegram || ready()} fallback={<main class="lab" role="status">
      <Show when={failed()} fallback={text.t("Вход через Telegram…")}>
        {text.t("Откройте игру в Telegram")}
        <button class="mint" onClick={reload}>{text.t("Повторить вход")}</button>
      </Show>
    </main>}>{_props.children}</Show>
  </>;
}
