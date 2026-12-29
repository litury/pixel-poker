import { createSignal } from "solid-js";
import { watch } from "@/client/reactivity";
import { useText } from "@/components/locale";
import {gamePlatform} from "@/lib/platform";
export const [connectionError, setConnectionError] = createSignal("");
export function ConnectionIssue(_props: {
  playing?: boolean;
}) {
  const [delayed, setDelayed] = createSignal(false);
  const text = useText();
  watch(() => [_props.playing], () => {
    setDelayed(false);
    const timer = setTimeout(() => setDelayed(true), _props.playing ? 8000 : 3500);
    return () => clearTimeout(timer);
  });
  const contentView = () => {
    if (connectionError() === "incompatible_client") {
      const english = text.en;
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
      <strong>{text.t(connectionError())}</strong>
      <button class="key gold" onClick={() => location.reload()}>{text.t("Повторить вход")}</button>
      <a class="small-link" href="/">{text.t("В лобби")}</a>
    </div>;
    if (!delayed()) return _props.playing ?? false ? <span class="notice" role="status">{text.t("Восстанавливаем связь…")}</span> : null;
    return <div class="notice connection" role="alert">
    <strong>{text.t("Нет связи с сервером")}</strong>
    <span>{text.t(_props.playing ? "Игра продолжается. Пытаемся вернуться…" : "Пробуем подключиться снова…")}</span>
    <button class="key gold" onClick={() => location.reload()}>{text.t("Повторить")}</button>
    <a class="small-link" href="/">{text.t("В лобби")}</a>
    {!(_props.playing ?? false) && <a class="small-link" href="/solo">{text.t("Играть с ботами")}</a>}
  </div>;
  };
  return <>{contentView()}</>;
}
