import { render } from "solid-js/web";
import { Arcade } from "@/components/arcade";
import { Platform } from "@/components/platform";
import { createSignal, ErrorBoundary, onCleanup, Show, lazy, Suspense } from "solid-js";
import { count } from "@/lib/analytics";
import "@fontsource/exo-2/500.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/press-start-2p/cyrillic-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/russo-one/cyrillic-400.css";
import "@/app/globals.css";
import { router, subscribe } from "./navigation";
import { Lobby } from "./Lobby";
import { Practice } from "./Practice";
import { useGame } from "@/store";

const pages = {
  league: lazy(() => import("@/app/league")),
  ranking: lazy(() => import("@/app/ranking")),
  profile: lazy(() => import("@/app/profile")),
  review: lazy(() => import("@/app/review")),
  playground: lazy(() => import("@/app/playground"))
};

const Daily = lazy(() => import("./Daily"));
const Room = lazy(() => import("./Room"));

function follow(_event: MouseEvent) {
  if (_event.defaultPrevented || _event.button || _event.ctrlKey || _event.metaKey || _event.altKey || _event.shiftKey) return;
  const anchor = _event.target instanceof Element && _event.target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || anchor.target || anchor.hasAttribute("download") || anchor.origin !== location.origin) return;
  _event.preventDefault();
  if (anchor.dataset.replace || anchor.pathname === "/" && !anchor.search && !anchor.hash) router.replace(anchor.href);
  else router.push(anchor.href);
}

function App() {
  const reset=()=>{
    if(location.pathname==="/profile" || location.pathname==="/"){
      useGame.getState().resetOwner();
    }else location.reload();
  };
  window.addEventListener("pixel-owner-changed",reset);
  onCleanup(()=>window.removeEventListener("pixel-owner-changed",reset));
  if (location.pathname === "/duel") router.replace("/league");
  const [path, update] = createSignal(location.pathname);
  onCleanup(subscribe(() => update(location.pathname)));
  document.addEventListener("click", follow);
  onCleanup(() => document.removeEventListener("click", follow));
  return <Show keyed when={path()}>{_path => {
    if (_path === "/") return <Lobby/>;
    if (_path === "/solo") return <Practice/>;
    if (_path.startsWith("/room/")) return <Suspense fallback={<main class="lab">Подключение…</main>}><Room code={_path.slice(6).toUpperCase()}/></Suspense>;
    if (_path === "/daily") return <Suspense fallback={<main class="lab">Загрузка…</main>}><Daily/></Suspense>;
    const page = _path.slice(1);
    const Screen = Object.hasOwn(pages, page) ? pages[page as keyof typeof pages] : Lobby;
    return <Suspense fallback={<main class="lab">Загрузка…</main>}><Screen/></Suspense>;
  }}</Show>;
}

window.addEventListener("vite:preloadError", () => {
  if (!navigator.onLine || /^\/(room\/|solo\b|league\b|daily\b)/.test(location.pathname)) return;
  try {
    const key = "pixel-preload-retry";
    if (Date.now() - Number(sessionStorage.getItem(key)) < 60000) return;
    sessionStorage.setItem(key, String(Date.now()));
    location.reload();
  } catch {
    return;
  }
});

function recover(_error: unknown) {
  const { room, game } = useGame.getState();
  console.error("Pixel Poker: screen error", JSON.stringify({
    type: _error instanceof Error ? _error.constructor.name : typeof _error,
    frames: _error instanceof Error ? _error.stack?.match(/[\w.-]+\.[jt]sx?(?:\?[^\s:)]*)?:\d+:\d+/g)
      ?.slice(0, 6).map(frame => frame.replace(/\?[^:]+/, "")) : undefined,
    waiting: room?.waitingForSeat,
    joining: room?.joining,
    seated: !!room?.mySeatId,
    handOver: game?.handOver,
    street: game?.street
  }));
  count("client_error");
  return <main class="lab"><section class="frame" role="alert">
    <h1>Не удалось открыть экран</h1>
    <p>Произошла ошибка в игре. Обновите экран или вернитесь в лобби.</p>
    <button class="key gold" onClick={() => location.reload()}>Обновить</button>
    <button class="key" onClick={() => location.assign("/")}>В лобби</button>
  </section></main>;
}

render(() => <ErrorBoundary fallback={recover}>
  <Arcade><Platform><App/></Platform></Arcade>
</ErrorBoundary>, document.getElementById("shell")!);
