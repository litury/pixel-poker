import { watch } from "@/client/reactivity";
import { createSignal, Show } from "solid-js";
import { Avatar } from "@/components/cards";
import { gamePlatform } from "@/lib/platform";
import { usePortrait, usePortraitSlot } from "./portrait";
const colors = ["#494879", "#873c61", "#265c60", "#744735", "#414d87", "#7b3751"];
function Monogram(_props: {
  name: string;
  seed: string;
}) {
  const hash = () => Array.from(_props.seed).reduce((total, letter) => total * 31 + letter.charCodeAt(0) >>> 0, 0);
  const letter = () => _props.name.match(/[\p{L}\p{N}]/u)?.[0] ?? String.fromCharCode(65 + hash() % 26);
  return <span aria-hidden class="pixel-initial" style={{
    "background-color": colors[hash() % colors.length]
  }}>{Array.from(letter().toUpperCase())[0]}</span>;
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
    return <picture><Show keyed when={String(attempt())}>{_key => <img src={_props.url} alt="" decoding="async" referrerPolicy="no-referrer" data-ready={model.status === "ready"} onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />}</Show></picture>;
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
    return <span class="avatar seat-portrait own-avatar" aria-hidden>
    <Monogram name={_props.name ?? ""} seed={_props.name?.trim().split(/\s/)[0] || String(_props.slot)} />
    {_props.photo && <Show keyed when={String(_props.photo)}>{_key => <Photo url={_props.photo!} />}</Show>}
  </span>;
  };
  return <>{contentView()}</>;
}
export function MyAvatar(_props: {
  preview?: boolean;
}) {
  const model = {
    get user() {
      return user();
    }
  };
  const user = usePortrait();
  const slot = usePortraitSlot();
  const contentView = () => {
    if (!model.user && gamePlatform() === "telegram") return <span aria-hidden class="avatar seat-portrait own-avatar" />;
    const show = () => model.user && (!model.user.manual || (_props.preview ?? false));
    return <PlayerAvatar slot={slot()} photo={show() ? model.user?.photo : undefined} name={show() ? model.user?.name || "P" : undefined} />;
  };
  return <>{contentView()}</>;
}
