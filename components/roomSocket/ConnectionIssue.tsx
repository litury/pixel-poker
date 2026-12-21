import { watch } from "@/client/reactivity";
import { createSignal } from "solid-js";
export function ConnectionIssue(_props: {
  playing?: boolean;
}) {
  const [delayed, setDelayed] = createSignal(false);
  watch(() => [], () => {
    const timer = setTimeout(() => setDelayed(true), 3500);
    return () => clearTimeout(timer);
  });
  const contentView = () => {
    if (!delayed()) return _props.playing ?? false ? <span class="notice" role="status">Восстанавливаем связь…</span> : null;
    return <div class="notice connection" role="alert">
    <strong>Нет связи с сервером</strong>
    <span>{_props.playing ?? false ? "Игра продолжается. Пытаемся вернуться…" : "Пробуем подключиться снова…"}</span>
    <button class="key gold" onClick={() => location.reload()}>Повторить</button>
    {!(_props.playing ?? false) && <a class="small-link" href="/solo">Играть с ботами</a>}
  </div>;
  };
  return <>{contentView()}</>;
}
