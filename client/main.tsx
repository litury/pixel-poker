import { screen } from "./screenMessages";
import { useText } from "@/components/locale";
import { render } from "@solidjs/web";
import { Arcade } from "@/components/arcade";
import { Platform } from "@/components/platform";
import { createSignal, Errored, onCleanup, Show, lazy, Loading } from "solid-js";
import { reportFailure } from "./diagnostic";
import "@fontsource/exo-2/500.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/press-start-2p/cyrillic-400.css";
import "@fontsource/russo-one/latin-400.css";
import "@fontsource/russo-one/cyrillic-400.css";
import "@/app/globals.css";
import { router, subscribe } from "./navigation";
import { Lobby } from "./Lobby";
import { activeGame } from "@/store/active";

const Practice = lazy(() => import("./Practice").then(module => ({ default: module.Practice })));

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
  const text = useText();
  const copy = () => text.messages(screen);
  const reset=()=>{
    if(location.pathname==="/profile" || location.pathname==="/"){
      activeGame?.getState().resetOwner();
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
    if (_path === "/solo") return <Loading fallback={<main class="lab">{copy().loading}</main>}><Practice/></Loading>;
    if (_path.startsWith("/room/")) return <Loading fallback={<main class="lab">{copy().connecting}</main>}><Room code={_path.slice(6).toUpperCase()}/></Loading>;
    if (_path === "/daily") return <Loading fallback={<main class="lab">{copy().loading}</main>}><Daily/></Loading>;
    const page = _path.slice(1);
    const Screen = Object.hasOwn(pages, page) ? pages[page as keyof typeof pages] : Lobby;
    return <Loading fallback={<main class="lab">{copy().loading}</main>}><Screen/></Loading>;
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
  const text = useText();
  const copy = () => text.messages(screen);
  const diagnostic = reportFailure("screen", _error);
  return <main class="lab"><section class="frame" role="alert">
    <h1>{copy().failed}</h1>
    <p>{copy().retry}</p>
    <button class="key gold" onClick={() => location.reload()}>{copy().reload}</button>
    <button class="key" onClick={() => location.assign("/")}>{copy().lobby}</button>
    <details>
      <summary>{copy().details}</summary>
      <code style={{ "overflow-wrap": "anywhere", "user-select": "text" }}>
        {diagnostic}
      </code>
    </details>
  </section></main>;
}

render(() => <Errored fallback={error => recover(error())}>
  <Arcade><Platform><App/></Platform></Arcade>
</Errored>, document.getElementById("shell")!);
