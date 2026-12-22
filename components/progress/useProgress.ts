import { watch } from "@/client/reactivity";
import { postJsonAsync } from "@/client/api";
import { createSignal, createMemo } from "solid-js";
import { loginProof } from "../platform/host";
import { playerToken } from "@/lib/room/identity";
type Query = {
  feedback:{kind:string;target?:string};
} | {
  comparison: true;
} | {
  publicStyle: string;
} | {
  chipBoard: string[];
  weekly?: boolean;
} | {
  privateProfile: boolean;
} | {
  summaryOnly: false;
} | {
  portrait: "read" | {
    slot: number;
    manual: boolean;
  };
};
export async function requestProgressAsync<Data>(_query: Query, _signal?: AbortSignal): Promise<Data> {
  const login = loginProof(playerToken());
  if (!login.proof) throw new Error("Missing platform login");
  return postJsonAsync<Data>("/api/progress", { ...login, ..._query }, _signal);
}
export function useProgress<Data>(_query: () => Query, _refreshKey: () => boolean = () => false, _revision: () => number = () => 0) {
  const body = () => JSON.stringify(_query());
  const key = () => _revision() + ":" + body();
  const [result, update] = createSignal<{
    key: string;
    data: Data | null;
  }>();
  watch(() => [body(), key(), _refreshKey()], () => {
    let active: AbortController | undefined;
    async function refreshAsync() {
      active?.abort();
      if (!loginProof(playerToken()).proof) return;
      const request = new AbortController();
      active = request;
      try {
        const data = await requestProgressAsync<Data>(JSON.parse(body()), request.signal);
        if (!request.signal.aborted) update({
          key: key(),
          data
        });
      } catch {
        if (!request.signal.aborted) update({
          key: key(),
          data: null
        });
      }
    }
    const events = ["pixel-account-linked", "pixel-platform-ready", "pixel-progress-changed"];
    let timer: number | undefined;
    const resume = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(refreshAsync, 100);
    };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    for (const event of events) window.addEventListener(event, refreshAsync);
    void refreshAsync();
    return () => {
      active?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      for (const event of events) window.removeEventListener(event, refreshAsync);
    };
  });
  return createMemo(() => {
    const current = result();
    return current?.key === key() ? current.data : undefined;
  });
}
