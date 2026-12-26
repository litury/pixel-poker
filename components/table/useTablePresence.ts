import { createSignal, onCleanup } from "solid-js";
import { watch } from "@/client/reactivity";
import type { RoomView } from "@/lib/room/protocol";
import { signed } from "@/lib/room/progress";

export function useTablePresence(_playing: () => boolean, _room: () => RoomView | null, _connected: () => boolean, _english: () => boolean) {
  const [visible, setVisible] = createSignal(!document.hidden);
  const [summary, setSummary] = createSignal("");
  let previous: RoomView | null = null;
  let timer: ReturnType<typeof setTimeout>;
  function pause() {
    previous ??= _room();
    setVisible(false);
  }
  function resume() {
    if (document.hidden) return pause();
    setVisible(true);
  }
  window.addEventListener("pixel-pause", pause);
  window.addEventListener("pixel-resume", resume);
  document.addEventListener("visibilitychange", resume);
  onCleanup(() => {
    clearTimeout(timer);
    window.removeEventListener("pixel-pause", pause);
    window.removeEventListener("pixel-resume", resume);
    document.removeEventListener("visibilitychange", resume);
  });
  watch(() => [visible() && _playing()], () => {
    if (!visible() || !_playing() || !navigator.wakeLock) return;
    const lock = navigator.wakeLock.request("screen").catch(() => undefined);
    return () => { void lock.then(value => value?.release()).catch(() => {}); };
  });
  watch(() => [visible(), _connected(), _room()], () => {
    const current = _room();
    if (!_connected() || !visible()) {
      previous ??= current;
      return;
    }
    if (!previous || !current || current.serverNow < previous.serverNow) return;
    const before = previous.mySeatId === current.mySeatId ? previous.session : undefined;
    previous = null;
    const after = current.session;
    if (!before || !after || after.hands <= before.hands) return;
    const net = after.manual + after.auto - before.manual - before.auto;
    setSummary((_english() ? "Hands: " : "Раздач: ") + (after.hands - before.hands) + " · " + signed(net));
    clearTimeout(timer);
    timer = setTimeout(() => setSummary(""), 4500);
  });
  return summary;
}
