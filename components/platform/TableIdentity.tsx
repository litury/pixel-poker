import { observe } from "@/client/reactivity";
import { type JSX } from "solid-js";
import { gamePlatform } from "@/lib/platform";
import { telegramPreview } from "@/lib/room/telegram";
import { useText } from "@/components/locale";
import { MenuLoading } from "@/components/menu";
import { ConnectionIssue } from "@/components/roomSocket/ConnectionIssue";
import { loginProof } from "./host";
import { manualPortrait, usePortrait } from "./portrait";
const changed = "pixel-table-identity";
const temporary = new Map<string, string>();
function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener("storage", refresh);
  };
}
function preference(key: string) {
  if (temporary.has(key)) return temporary.get(key)!;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function accountKey(id: string) {
  return "pixel-table-identity:" + id;
}
function sharing(choice: string | null) {
  const shareFullName = choice === "full" || choice === "linked";
  const shareLink = choice === "linked" || choice === "name-linked";
  return {
    shareTelegram: choice === null || choice === "name" || shareFullName || shareLink,
    shareFullName,
    shareLink
  };
}
export function telegramSharing(proof: string) {
  if (gamePlatform() === "vk") {
    const id = new URLSearchParams(proof).get("vk_user_id");
    return {
      shareVK: !!id && preference(accountKey("vk:" + id)) === "photo",
      hidePhoto: manualPortrait("vk:" + id)
    };
  }
  if (gamePlatform() !== "telegram") return {};
  const preview = telegramPreview(proof);
  if (!preview) return {};
  const settings = sharing(preference(accountKey(preview.id)));
  return manualPortrait("telegram:" + preview.id) ? {
    ...settings,
    hidePhoto: true
  } : settings;
}
function snapshot() {
  const proof = loginProof("").proof;
  if (!proof) return "";
  const preview = telegramPreview(proof);
  return preview ? JSON.stringify([preview, preference(accountKey(preview.id))]) : "alias";
}
export function TableIdentity(_props: {
  children?: JSX.Element;
}) {
  const contentView = () => {
    if (gamePlatform() === "vk" && !_props.children) return <VKChoice />;
    if (gamePlatform() !== "telegram") return _props.children ?? null;
    return <TelegramChoice>{_props.children}</TelegramChoice>;
  };
  return <>{contentView()}</>;
}
function VKChoice() {
  const model = {
    get portrait() {
      return portrait();
    },
    get active() {
      return active();
    }
  };
  const textState = useText();
  const portrait = usePortrait();
  const key = () => accountKey(model.portrait?.account ?? "");
  const active = observe(subscribe, () => preference(key()) === "photo");
  const contentView = () => {
    if (!model.portrait?.photo || model.portrait.manual) return null;
    return <button class="setting" aria-pressed={model.active} onClick={() => {
      const value = model.active ? "alias" : "photo";
      try {
        localStorage.setItem(key(), value);
        temporary.delete(key());
      } catch {
        temporary.set(key(), value);
      }
      window.dispatchEvent(new Event(changed));
    }}><span>{textState.en ? "Show VK photo at the table" : "Показывать фото VK за столом"}</span><span class="lever" /></button>;
  };
  return <>{contentView()}</>;
}
function TelegramChoice(_props: {
  children?: JSX.Element;
}) {
  const model = {
    get state() {
      return state();
    }
  };
  const portrait = usePortrait();
  const textState = useText();
  const state = observe(subscribe, snapshot);
  const contentView = () => {
    if (!model.state) return _props.children ? <><MenuLoading label="Telegram" /><ConnectionIssue /></> : null;
    if (_props.children || model.state === "alias") return _props.children ?? null;
    const [preview, choice] = JSON.parse(model.state) as [NonNullable<ReturnType<typeof telegramPreview>>, string | null];
    function choose(value: "name" | "name-linked" | "full" | "linked" | "alias") {
      const key = accountKey(preview.id);
      try {
        localStorage.setItem(key, value);
        temporary.delete(key);
      } catch {
        temporary.set(key, value);
      }
      window.dispatchEvent(new Event(changed));
    }
    const preferences = {
      get shareTelegram() {
        return sharing(choice).shareTelegram;
      },
      get shareFullName() {
        return sharing(choice).shareFullName;
      },
      get shareLink() {
        return sharing(choice).shareLink;
      }
    };
    const label = () => preview.photo && !portrait()?.manual ? textState.en ? "First name and photo" : "Имя и фото" : textState.en ? "First name" : "Имя";
    return <>
    <button class="setting" aria-pressed={preferences.shareTelegram} onClick={() => choose(preferences.shareTelegram ? "alias" : "name")}>
      <span>{label()}<small>{textState.en ? "From Telegram, at your table only" : "Из Telegram, только за вашим столом"}</small></span><span class="lever" />
    </button>
    {preferences.shareTelegram && preview.fullName !== preview.name && <button class="setting" aria-pressed={preferences.shareFullName} onClick={() => choose(preferences.shareFullName ? preferences.shareLink ? "name-linked" : "name" : preferences.shareLink ? "linked" : "full")}>
      <span>{textState.en ? "Show last name" : "Показать фамилию"}</span><span class="lever" />
    </button>}
    {preferences.shareTelegram && preview.username && <button class="setting" aria-pressed={preferences.shareLink} onClick={() => choose(preferences.shareLink ? preferences.shareFullName ? "full" : "name" : preferences.shareFullName ? "linked" : "name-linked")}>
      <span>{textState.en ? "Share Telegram link" : "Показать ссылку на Telegram"}<small>@{preview.username}</small></span><span class="lever" />
    </button>}
  </>;
  };
  return <>{contentView()}</>;
}
