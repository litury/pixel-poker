import { render } from "solid-js/web";
import { Arcade } from "@/components/arcade";
import { Platform } from "@/components/platform";
import { createSignal, onCleanup, Show, lazy, Suspense } from "solid-js";
import "@fontsource/exo-2/500.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/press-start-2p/cyrillic-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/russo-one/cyrillic-400.css";
import "@/app/globals.css";
import { router, subscribe } from "./navigation";
import { Lobby } from "./Lobby";
import { Practice } from "./Practice";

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
  if (anchor.dataset.replace) router.replace(anchor.href);
  else router.push(anchor.href);
}

function App() {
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

render(() => <Arcade><Platform><App/></Platform></Arcade>, document.getElementById("shell")!);
