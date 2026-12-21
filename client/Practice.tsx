import { createSignal, lazy, onCleanup, onMount, Show } from "solid-js";
import { useGame } from "@/store";

const TableScreen = lazy(() => import("@/components/table").then(_module => ({default: _module.TableScreen})));

export function Practice() {
  const ready = () => useGame(_state => _state.kind === "solo");
  const [failed, setFailed] = createSignal(false);
  let suspended = false;
  const sync = () => useGame.getState().pauseSolo(suspended || document.hidden);
  const pause = () => { suspended = true; sync(); };
  const resume = () => { suspended = false; sync(); };
  onMount(() => {
    void useGame.getState().initAsync().catch(() => setFailed(true));
    sync();
    window.addEventListener("pixel-pause", pause);
    window.addEventListener("pixel-resume", resume);
    document.addEventListener("visibilitychange", sync);
    onCleanup(() => {
      pause();
      window.removeEventListener("pixel-pause", pause);
      window.removeEventListener("pixel-resume", resume);
      document.removeEventListener("visibilitychange", sync);
    });
  });
  return <Show when={ready()} fallback={<main class="lab" role="status">
    {failed() ? "Не удалось открыть тренировку." : "Подготовка стола…"} <a href="/">Лобби</a>
  </main>}><TableScreen/></Show>;
}
