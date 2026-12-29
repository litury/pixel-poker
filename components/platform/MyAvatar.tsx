import { watch } from "@/client/reactivity";
import { createSignal, Show } from "solid-js";
import { Avatar } from "@/components/cards";
import { apiUrl,gamePlatform } from "@/lib/platform";
import type { TableProfile } from "@/lib/room/protocol";
import { usePortrait } from "./portrait";
import { characterIndex } from "@/lib/room/character";
function Character(_props: {name:string}) {
  const index=()=>characterIndex(_props.name);
  return <span aria-hidden="true" class="pixel-character" style={{
    "background-position-x":(index()%16)*100/15+"%",
    "--row":Math.floor(index()/16)*12.5+"%",
    "animation-delay":-(index()%15)/4+"s"
  }}/>;
}
function Photo(_props: {
  url: string;
}) {
  const model = {
    get status() {
      return status();
    }
  };
  const [attempt, retry] = createSignal(0);
  const [status, setStatus] = createSignal<"pending" | "ready" | "failed">("pending");
  watch(() => [model.status, attempt()], () => {
    if (model.status !== "failed") return;
    function reload() {
      setStatus("pending");
      retry(previous => previous + 1);
    }
    const timer = attempt() < 2 ? window.setTimeout(reload, 1500 * (attempt() + 1)) : undefined;
    window.addEventListener("online", reload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", reload);
    };
  });
  const contentView = () => {
    if (model.status === "failed") return null;
    return <picture><Show keyed when={String(attempt())}>{_key => <img src={_props.url} alt="" decoding="async" referrerpolicy="no-referrer" data-ready={model.status === "ready"} onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />}</Show></picture>;
  };
  return <>{contentView()}</>;
}
export function PlayerAvatar(_props: {
  name?: string;
  photo?: string;
  slot: number;
  crew?: boolean;
}) {
  const contentView = () => {
    if ((_props.crew ?? false) || !_props.photo && !_props.name) return <Avatar slot={_props.slot} crew={_props.crew ?? false} />;
    return <span class="avatar seat-portrait own-avatar" aria-hidden="true">
    <Character name={_props.name || String(_props.slot)} />
    {_props.photo && <Show keyed when={String(_props.photo)}>{_key => <Photo url={apiUrl(_props.photo!)} />}</Show>}
  </span>;
  };
  return <>{contentView()}</>;
}
const platforms = { web: "Web", telegram: "Telegram", vk: "VK", yandex: "Яндекс Игры", android:"Android", ios:"iOS" };

export function PlatformAvatar(_props: {
  platform: keyof typeof platforms;
  name?: string;
  photo?: string;
}) {
  const label = () => platforms[_props.platform];
  return <span class="avatar seat-portrait" role="img" aria-label={label()} title={label()}>
    <PlayerAvatar slot={0} photo={_props.photo} name={_props.name || label()} />
    <svg aria-hidden="true" class={"host-mark " + _props.platform} viewBox="0 0 16 16" fill="white">
      {_props.platform === "android" ? <path fill-rule="evenodd" d="M1 12V9h1V7h2V6H3V4h1v1h1v1h6V5h1V4h1v2h-1v1h2v2h1v3ZM4 9v1h2V9Zm6 0v1h2V9Z"/> : _props.platform === "ios" ? <path fill-rule="evenodd" d="M4 1h8v14H4Zm1 2v9h6V3Zm2 10v1h2v-1Z"/> : _props.platform === "telegram" ? <path d="M1 7 15 1 12 15 7 11 12 5 5 10 1 8Z" /> : _props.platform === "vk" ? <path d="M1 4h3q0 5 3 6V4h2v4q2-1 3-4h3l-3 5 3 4h-3l-3-3v3Q1 13 1 4" /> : _props.platform === "yandex" ? <text x="3" y="13" font-size="14">Я</text> : <g fill="none" stroke="white" stroke-width="1.5"><circle cx="8" cy="8" r="6.4" /><ellipse cx="8" cy="8" rx="2.6" ry="6.4" /><path d="M2 8H14" /></g>}
    </svg>
  </span>;
}

export function MyAvatar(_props: { profile?: TableProfile }) {
  const user = usePortrait();
  return <PlatformAvatar platform={gamePlatform()} photo={_props.profile?.photo ?? user()?.photo}
    name={_props.profile?.displayName || user()?.name} />;
}
