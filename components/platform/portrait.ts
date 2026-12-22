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
function key(_account: string) {
  return "pixel-portrait:" + _account;
}
function stored(_name: string) {
  if (memory.has(_name)) return memory.get(_name);
  try {
    return localStorage.getItem(_name);
  } catch {
    return null;
  }
}
function store(_name: string, _value: string) {
  try {
    localStorage.setItem(_name, _value);
    memory.delete(_name);
  } catch {
    memory.set(_name, _value);
  }
}
function choice(_account: string): Choice {
  const value = stored(key(_account));
  if (/^(telegram|vk):/.test(_account) && !resolved.has(_account)) {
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
    manual: value === "manual" || _account === "web",
    slot: _account === "web" || value === "manual" ? readProfile().avatar : 0
  };
}
export function manualPortrait(_account: string) {
  return choice(_account).manual;
}
function activeAccount() {
  return source()?.account ?? gamePlatform();
}
export function portraitSlot() {
  return choice(activeAccount()).slot;
}
function apply(_account: string, _value: Choice) {
  resolved.add(_account);
  store(key(_account), (_value.manual ? "m" : "p") + _value.slot);
  window.dispatchEvent(new Event(changed));
}
export function selectPortrait(_account: string | undefined, _manual: boolean, _slot?: number) {
  const owner = _account ?? activeAccount();
  const value = {
    slot: _slot ?? choice(owner).slot,
    manual: _manual
  };
  revision++;
  apply(owner, value);
  if (gamePlatform() === "yandex" || activeAccount() !== owner || owner === "telegram" || owner === "vk") return;
  store(key(owner) + ":pending", "1");
  void syncPortraitAsync();
}
export async function syncPortraitAsync() {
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
function subscribe(_refresh: () => void) {
  window.addEventListener(changed, _refresh);
  window.addEventListener("storage", _refresh);
  return () => {
    window.removeEventListener(changed, _refresh);
    window.removeEventListener("storage", _refresh);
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
