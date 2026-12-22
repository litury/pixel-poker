import { observe } from "@/client/reactivity";
import type { JSX } from "solid-js";
import { gamePlatform } from "@/lib/platform";
import { telegramPreview } from "@/lib/room/telegram";
import { MenuLoading } from "@/components/menu";
import { ConnectionIssue } from "@/components/roomSocket/ConnectionIssue";
import { loginProof } from "./host";
import { hideTablePhoto } from "./portrait";
import { PORTRAIT_CHANGED } from "./sdkPortrait";

function preference(_id: string) {
  try {
    return localStorage.getItem("pixel-table-identity:" + _id);
  } catch {
    return null;
  }
}

export function tableSharing(_proof: string) {
  if (gamePlatform() === "vk") {
    const id = new URLSearchParams(_proof).get("vk_user_id");
    if (!id) return {};
    const key = "vk:" + id;
    const name = preference(key + ":name");
    const photo = preference(key);
    const fresh = name === null && photo === null;
    return {
      publicIdentity: fresh,
      shareVK: fresh || photo === "photo",
      shareVKName: fresh || name === "name" || name === "full",
      shareFullName: fresh || name === "full",
      hidePhoto: hideTablePhoto(key)
    };
  }
  if (gamePlatform() !== "telegram") return {};
  const preview = telegramPreview(_proof);
  if (!preview) return {};
  const choice = preference(preview.id);
  const shareFullName = choice === null || choice === "full" || choice === "linked";
  return {
    publicIdentity: choice === null,
    shareTelegram: shareFullName || choice === "name" || choice === "name-linked",
    shareFullName,
    shareLink: false,
    ...(hideTablePhoto("telegram:" + preview.id) && { hidePhoto: true })
  };
}

export function TableIdentity(_props: { children: JSX.Element }) {
  const ready = observe(_refresh => {
    window.addEventListener(PORTRAIT_CHANGED, _refresh);
    return () => window.removeEventListener(PORTRAIT_CHANGED, _refresh);
  }, () => gamePlatform() !== "telegram" || !!loginProof("").proof);
  return <>{ready() ? _props.children : <><MenuLoading label="Telegram" /><ConnectionIssue /></>}</>;
}
