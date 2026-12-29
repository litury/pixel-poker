import {createSignal, onCleanup, Show} from "solid-js";
import { onMount } from "@/client/reactivity";
import {apiUrl, gamePlatform} from "@/lib/platform";
import {gameVersion, newerVersion, protocolVersion} from "@/lib/version";
import {copyLinkAsync} from "../sharing/share";
import notes from "@/lib/release-notes.json";
import {lastDiagnostic} from "@/client/diagnostic";

const platform = gamePlatform();
const mobile = platform === "android" || platform === "ios";
let dismissed = "";

export function UpdateNotice(_props: {en: boolean}) {
  const [available, setAvailable] = createSignal("");
  onMount(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
    void fetch(apiUrl("/api/version"), {credentials:"omit", cache:"no-store", signal:controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(policy => {
        const latest = mobile ? policy?.stores?.[platform] : policy?.latest;
        if (latest !== dismissed && newerVersion(latest)) setAvailable(latest);
      }).catch(() => {}).finally(() => clearTimeout(timer));
  });
  return <Show when={available()}>
    <div class="menu-links" role="status">
      {mobile ? <span>{_props.en ? "Store update" : "В магазине"} {available()}</span>
        : <button onClick={() => location.reload()}>{_props.en ? "Reload for" : "Обновить до"} {available()}</button>}
      <button onClick={() => {
        dismissed = available();
        setAvailable("");
      }}>{_props.en ? "Later" : "Позже"}</button>
    </div>
  </Show>;
}

export function VersionDetails(_props: {en: boolean}) {
  const [build, setBuild] = createSignal("");
  const [result, setResult] = createSignal("");
  onMount(() => {
    if (mobile) void import("@capacitor/app").then(({App}) => App.getInfo())
      .then(info => setBuild(info.build)).catch(() => {});
  });
  async function copyAsync() {
    const commit = document.querySelector<HTMLMetaElement>('meta[name="commit"]')?.content;
    const details = [`Pixel Poker ${gameVersion}`, platform, build() && "Build " + build(),
      commit && "Client " + commit.slice(0,7), "Protocol " + protocolVersion, lastDiagnostic].filter(Boolean).join(" · ");
    try {
      await copyLinkAsync(details);
      setResult(_props.en ? "Copied" : "Скопировано");
    } catch {
      setResult(details);
    }
  }
  return <div class="release-info">
    <strong>{_props.en ? "What's new" : "Что нового"}</strong>
    <p>{_props.en ? notes.en : notes.ru}</p>
    <button class="key" onClick={copyAsync}>{_props.en ? "Copy diagnostics" : "Скопировать диагностику"}</button>
    <small role="status">{result()}</small>
  </div>;
}
