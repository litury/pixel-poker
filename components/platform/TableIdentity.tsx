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
function subscribe(_refresh: () => void) {
  window.addEventListener(changed, _refresh);
  window.addEventListener("storage", _refresh);
  return () => {
    window.removeEventListener(changed, _refresh);
    window.removeEventListener("storage", _refresh);
  };
}
function preference(_key: string) {
  if (temporary.has(_key)) return temporary.get(_key)!;
  try {
    return localStorage.getItem(_key);
  } catch {
    return null;
  }
}
function accountKey(_id: string) {
  return "pixel-table-identity:" + _id;
}
function sharing(_choice: string | null) {
  const shareFullName = _choice === "full" || _choice === "linked";
  const shareLink = _choice === "linked" || _choice === "name-linked";
  return {
    shareTelegram: _choice === null || _choice === "name" || shareFullName || shareLink,
    shareFullName,
    shareLink
  };
}
export function telegramSharing(_proof: string) {
  if (gamePlatform() === "vk") {
    const id = new URLSearchParams(_proof).get("vk_user_id");
    return {
      shareVK: !!id && preference(accountKey("vk:" + id)) === "photo",
      hidePhoto: manualPortrait("vk:" + id)
    };
  }
  if (gamePlatform() !== "telegram") return {};
  const preview = telegramPreview(_proof);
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
    if (gamePlatform() === "vk" && !("children" in _props)) return <VKChoice />;
    if (gamePlatform() !== "telegram") return _props.children ?? null;
    return "children" in _props ? <TelegramChoice>{_props.children}</TelegramChoice> : <TelegramChoice />;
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
    if (!model.state) return "children" in _props ? <><MenuLoading label="Telegram" /><ConnectionIssue /></> : null;
    if ("children" in _props || model.state === "alias") return _props.children ?? null;
    const [preview, choice] = JSON.parse(model.state) as [NonNullable<ReturnType<typeof telegramPreview>>, string | null];
    function choose(_value: "name" | "name-linked" | "full" | "linked" | "alias") {
      const key = accountKey(preview.id);
      try {
        localStorage.setItem(key, _value);
        temporary.delete(key);
      } catch {
        temporary.set(key, _value);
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
