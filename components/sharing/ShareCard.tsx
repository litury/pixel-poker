import {publicOrigin} from "@/lib/platform";
import { watch } from "@/client/reactivity";
import { Portal } from "solid-js/web";
import { createSignal } from "solid-js";
import { Icon, Popup } from "@/components/arcade";
import { useText } from "@/components/locale";
import { copyLinkAsync, shareLinkAsync } from "./share";
import { gamePlatform } from "@/lib/platform";
import { shareDestination } from "@/components/platform/host";
import { count } from "@/lib/analytics";
async function makeCardAsync(_title: string, _detail: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const cover = new Image();
  cover.src = "/pixel/preview-v1.jpg";
  await Promise.all([cover.decode(), document.fonts.load('52px "Russo One"', _title + _detail)]);
  context.drawImage(cover, 0, -94);
  context.fillStyle = "#151631";
  context.fillRect(0, 426, 1200, 204);
  context.fillStyle = "#ffdf84";
  context.fillRect(0, 426, 1200, 5);
  context.textAlign = "center";
  context.font = '52px "Russo One", sans-serif';
  context.fillText(_title, 600, 511, 1100);
  context.fillStyle = "#91f6d8";
  context.font = '36px "Russo One", sans-serif';
  context.fillText(_detail, 600, 575, 1100);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .92));
  if (!blob) throw new Error("Card unavailable");
  return new File([blob], "pixel-poker.jpg", {
    type: "image/jpeg"
  });
}
export function ShareCard(_props: {
  title: string;
  detail: string;
  path: string;
}) {
  const textState = useText();
  const [open, show] = createSignal(false);
  const [note, setNote] = createSignal("");
  let card: File | null = null;
  const url = () => typeof window === "undefined" ? "" : shareDestination(_props.path,publicOrigin());
  watch(() => [_props.title, _props.detail], () => {
    if (gamePlatform() === "yandex") return;
    let active = true;
    card = null;
    void makeCardAsync(_props.title, _props.detail).then(file => {
      if (active) card = file;
    }).catch(() => {});
    return () => {
      active = false;
    };
  });
  const text = () => "Pixel Poker · " + _props.title + " · " + _props.detail;
  async function shareAsync() {
    count("share_start");
    setNote("");
    if (!(await shareLinkAsync(url(), text(), card))) show(true);
  }
  async function downloadAsync() {
    try {
      const file = card ?? (await makeCardAsync(_props.title, _props.detail));
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(file);
      anchor.download = file.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
    } catch {
      setNote(textState.t("Не удалось сохранить картинку"));
    }
  }
  async function copyAsync() {
    try {
      await copyLinkAsync(url());
      setNote(textState.t("Ссылка скопирована"));
    } catch {
      setNote(url());
    }
  }
  const label = () => textState.t("Поделиться");
  const contentView = () => {
    if (gamePlatform() === "yandex") return null;
    return <>
    <button class="small-link share-button" onClick={shareAsync}><Icon name="share" />{label()}</button>
    {open() && <Portal>{<Popup menu title={label()} close={() => show(false)}>
      <div class="share-options">
        <strong>{_props.title}</strong><small>{_props.detail}</small>
        <a class="key mint" href={"https://t.me/share/url?" + new URLSearchParams({
              url: url(),
              text: text()
            })} target="_blank" rel="noopener noreferrer"><Icon name="share" />Telegram</a>
        <button class="key" onClick={copyAsync}><Icon name="copy" />{textState.t("Копировать ссылку")}</button>
        <button class="key" onClick={downloadAsync}><Icon name="cards" />{textState.t("Сохранить картинку")}</button>
        <span role="status">{note()}</span>
      </div>
    </Popup>}</Portal>}
  </>;
  };
  return <>{contentView()}</>;
}
