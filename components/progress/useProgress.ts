import { watch } from "@/client/reactivity";
import { createSignal, createMemo } from "solid-js";
import { loginProof } from "../platform/host";
import { playerToken } from "@/lib/room/identity";
type Query = {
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
export async function requestProgress<Data>(query: Query, signal?: AbortSignal): Promise<Data> {
  const login = loginProof(playerToken());
  if (!login.proof) throw new Error("Missing platform login");
  const response = await fetch("/api/progress", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ...login,
      ...query
    })
  });
  if (!response.ok) throw new Error("Progress unavailable");
  return response.json();
}
export function useProgress<Data>(query: () => Query, refreshKey: () => boolean = () => false, revision: () => number = () => 0) {
  const model = {
    get result() {
      return result();
    }
  };
  const body = () => JSON.stringify(query());
  const key = () => revision() + ":" + body();
  const [result, update] = createSignal<{
    key: string;
    data: Data | null;
  }>();
  watch(() => [body(), key(), refreshKey()], () => {
    let active: AbortController | undefined;
    async function refresh() {
      active?.abort();
      if (!loginProof(playerToken()).proof) return;
      const request = new AbortController();
      active = request;
      try {
        const data = await requestProgress<Data>(JSON.parse(body()), request.signal);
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
      if (!document.hidden) timer = window.setTimeout(refresh, 100);
    };
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    for (const event of events) window.addEventListener(event, refresh);
    void refresh();
    return () => {
      active?.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      for (const event of events) window.removeEventListener(event, refresh);
    };
  });
  return createMemo(() => model.result?.key === key() ? model.result.data : undefined);
}
