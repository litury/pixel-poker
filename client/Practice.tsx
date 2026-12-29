import { createSignal, lazy, onCleanup, Show } from "solid-js";
import { onMount } from "@/client/reactivity";
import { useGame } from "@/store";
import { readPractice } from "@/lib/training";
import { useText } from "@/components/locale";

const TableScreen = lazy(() => import("@/components/table").then(_module => ({default: _module.TableScreen})));

export function Practice() {
  const text = useText();
  const ready = () => useGame(_state => _state.kind === "solo");
  const [failed, setFailed] = createSignal(false);
  let suspended = false;
  const sync = () => useGame.getState().pauseSolo(suspended || document.hidden);
  const pause = () => { suspended = true; sync(); };
  const resume = () => { suspended = false; sync(); };
  onMount(() => {
    try { useGame.getState().init(); } catch { setFailed(true); }
    sync();
    const refresh=()=>useGame.setState({practice:readPractice()});
    window.addEventListener("pixel-training-updated",refresh);
    window.addEventListener("pixel-pause", pause);
    window.addEventListener("pixel-resume", resume);
    document.addEventListener("visibilitychange", sync);
    onCleanup(() => {
      pause();
      window.removeEventListener("pixel-training-updated",refresh);
      window.removeEventListener("pixel-pause", pause);
      window.removeEventListener("pixel-resume", resume);
      document.removeEventListener("visibilitychange", sync);
    });
  });
  return <Show when={!failed() && ready()} fallback={<main class="lab" role="status">
    {text.t(failed() ? "Не удалось открыть тренировку." : "Подготовка стола…")} <a href="/">{text.t("Лобби")}</a>
  </main>}><TableScreen/></Show>;
}
