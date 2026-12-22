import { observe } from "@/client/reactivity";
import { telegramPreview } from "@/lib/room/telegram";
import { gamePlatform } from "@/lib/platform";
import { loginProof } from "./host";
import { PORTRAIT_CHANGED as changed, readSdkPortrait, type Portrait } from "./sdkPortrait";
export function currentPortrait(): Portrait | undefined {
  const sdkPortrait = readSdkPortrait();
  if (gamePlatform() === "vk" && !sdkPortrait) {
    const id = new URLSearchParams(loginProof("").proof).get("vk_user_id");
    if (id) return {
      account: "vk:" + id,
      label: "VK",
      name: ""
    };
  }
  if (gamePlatform() !== "telegram") return sdkPortrait;
  const user = telegramPreview(loginProof("").proof);
  if (user) return {
    account: "telegram:" + user.id,
    label: "Telegram",
    photo: user.photo,
    name: user.fullName
  };
}

export function usePortrait() {
  return observe(_refresh => {
    window.addEventListener(changed, _refresh);
    return () => window.removeEventListener(changed, _refresh);
  }, currentPortrait);
}
