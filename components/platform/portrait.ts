import { observe } from "@/client/reactivity";
import { createMemo } from "solid-js";
import { telegramPreview } from "@/lib/room/telegram";
import { gamePlatform } from "@/lib/platform";
import { loginProof } from "./host";
import { readProfile } from "@/lib/training";
import { requestProgress } from "@/components/progress";
import { PORTRAIT_CHANGED as changed, readSdkPortrait, type Portrait } from "./sdkPortrait";
const memory = new Map<string, string>();
type Choice = {
  manual: boolean;
  slot: number;
};
let writes = Promise.resolve();
let revision = 0;
const resolved = new Set<string>();
function source(): Portrait | undefined {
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
    name: user.name
  };
}
function key(account: string) {
  return "pixel-portrait:" + account;
}
function stored(name: string) {
  if (memory.has(name)) return memory.get(name);
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}
function store(name: string, value: string) {
  try {
    localStorage.setItem(name, value);
    memory.delete(name);
  } catch {
    memory.set(name, value);
  }
}
function choice(account: string): Choice {
  const value = stored(key(account));
  if (/^(telegram|vk):/.test(account) && !resolved.has(account)) {
    return {
      manual: true,
      slot: value && /^[mp][0-5]$/.test(value) ? Number(value[1]) : 0
    };
  }
  if (value && /^[mp][0-5]$/.test(value)) return {
    manual: value[0] === "m",
    slot: Number(value[1])
  };
  return {
    manual: value === "manual" || account === "web",
    slot: account === "web" || value === "manual" ? readProfile().avatar : 0
  };
}
export function manualPortrait(account: string) {
  return choice(account).manual;
}
function activeAccount() {
  return source()?.account ?? gamePlatform();
}
export function portraitSlot() {
  return choice(activeAccount()).slot;
}
function apply(account: string, value: Choice) {
  resolved.add(account);
  store(key(account), (value.manual ? "m" : "p") + value.slot);
  window.dispatchEvent(new Event(changed));
}
export function selectPortrait(account: string | undefined, manual: boolean, slot?: number) {
  const owner = account ?? activeAccount();
  const value = {
    slot: slot ?? choice(owner).slot,
    manual
  };
  revision++;
  apply(owner, value);
  if (gamePlatform() === "yandex" || activeAccount() !== owner || owner === "telegram" || owner === "vk") return;
  store(key(owner) + ":pending", "1");
  void syncPortrait();
}
export async function syncPortrait() {
  const owner = activeAccount();
  if (gamePlatform() === "yandex" || owner === "telegram" || owner === "vk") return;
  const pending = key(owner) + ":pending";
  const current = revision;
  const before = stored(key(owner));
  const dirty = stored(pending) === "1";
  writes = writes.then(async () => {
    if (current !== revision || owner !== activeAccount() || before !== stored(key(owner))) return;
    const saved = dirty && before && /^[mp][0-5]$/.test(before) ? {
      manual: before[0] === "m",
      slot: Number(before[1])
    } : undefined;
    const result = await requestProgress<Choice | null>({
      portrait: saved ?? "read"
    }, AbortSignal.timeout(6000));
    if (current !== revision || owner !== activeAccount() || before !== stored(key(owner))) return;
    if (dirty) store(pending, "0");
    if (result === null) {
      resolved.add(owner);
      window.dispatchEvent(new Event(changed));
    } else if (result && Number.isInteger(result.slot) && result.slot >= 0 && result.slot <= 5 && typeof result.manual === "boolean") {
      apply(owner, result);
    }
  }).catch(() => {});
  await writes;
}
function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener("storage", refresh);
  };
}
function snapshot() {
  const user = source();
  return user ? JSON.stringify({
    ...user,
    ...choice(user.account)
  }) : "";
}
export function usePortrait() {
  const model = {
    get state() {
      return state();
    }
  };
  const state = observe(subscribe, snapshot);
  return createMemo(() => model.state ? JSON.parse(model.state) as Portrait & Choice : undefined);
}
export function usePortraitSlot() {
  return observe(subscribe, portraitSlot);
}
