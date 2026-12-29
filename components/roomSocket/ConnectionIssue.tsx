import { createSignal } from "solid-js";
import { watch } from "@/client/reactivity";
import {currentLanguage} from "@/lib/language";
import {gamePlatform} from "@/lib/platform";
export const [connectionError, setConnectionError] = createSignal("");
export function ConnectionIssue(_props: {
  playing?: boolean;
}) {
  const [delayed, setDelayed] = createSignal(false);
  watch(() => [_props.playing], () => {
    setDelayed(false);
    const timer = setTimeout(() => setDelayed(true), _props.playing ? 8000 : 3500);
    return () => clearTimeout(timer);
  });
  const contentView = () => {
    if (connectionError() === "incompatible_client") {
      const english = currentLanguage() === "en";
      const mobile = ["android","ios"].includes(gamePlatform());
      return <div class="notice connection" role="alert">
        <strong>{english ? "Online play needs a compatible version" : "Для онлайна нужна совместимая версия"}</strong>
        {mobile ? <span>{english ? "Check your app store for updates." : "Проверьте обновления в магазине приложений."}</span>
          : <button class="key gold" onClick={() => location.reload()}>{english ? "Reload" : "Обновить страницу"}</button>}
        <a class="small-link" href="/">{english ? "Lobby" : "В лобби"}</a>
        <a class="small-link" href="/solo">{english ? "Practice" : "С ботами"}</a>
      </div>;
    }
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
