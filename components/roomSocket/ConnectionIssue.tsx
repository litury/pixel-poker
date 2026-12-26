import { createSignal, onCleanup, onMount } from "solid-js";
export const [connectionError, setConnectionError] = createSignal("");
export function ConnectionIssue(_props: {
  playing?: boolean;
}) {
  const [delayed, setDelayed] = createSignal(false);
  onMount(() => {
    const timer = setTimeout(() => setDelayed(true), _props.playing ? 8000 : 3500);
    onCleanup(() => clearTimeout(timer));
  });
  const contentView = () => {
    if (connectionError()) return <div class="notice connection" role="alert">
      <strong>{connectionError()}</strong>
      <button class="key gold" onClick={() => location.reload()}>Повторить вход</button>
      <a class="small-link" href="/">В лобби</a>
    </div>;
    if (!delayed()) return _props.playing ?? false ? <span class="notice" role="status">Восстанавливаем связь…</span> : null;
    return <div class="notice connection" role="alert">
    <strong>Нет связи с сервером</strong>
    <span>{_props.playing ?? false ? "Игра продолжается. Пытаемся вернуться…" : "Пробуем подключиться снова…"}</span>
    <button class="key gold" onClick={() => location.reload()}>Повторить</button>
    <a class="small-link" href="/">В лобби</a>
    {!(_props.playing ?? false) && <a class="small-link" href="/solo">Играть с ботами</a>}
  </div>;
  };
  return <>{contentView()}</>;
}
