import { watch, reference } from "@/client/reactivity";
import { Portal } from "solid-js/web";
import { createSignal } from "solid-js";
import { Icon, Popup } from "@/components/arcade";
import { useText } from "@/components/locale";
import { copyLink, shareLink } from "./share";
import { gamePlatform } from "@/lib/platform";
async function makeCard(title: string, detail: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  const cover = new Image();
  cover.src = "/pixel/preview-v1.jpg";
  await Promise.all([cover.decode(), document.fonts.load('52px "Russo One"', title + detail)]);
  context.drawImage(cover, 0, -94);
  context.fillStyle = "#151631";
  context.fillRect(0, 426, 1200, 204);
  context.fillStyle = "#ffdf84";
  context.fillRect(0, 426, 1200, 5);
  context.textAlign = "center";
  context.font = '52px "Russo One", sans-serif';
  context.fillText(title, 600, 511, 1100);
  context.fillStyle = "#91f6d8";
  context.font = '36px "Russo One", sans-serif';
  context.fillText(detail, 600, 575, 1100);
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
  const model = {
    get text() {
      return text();
    },
    get label() {
      return label();
    }
  };
  const textState = useText();
  const [open, show] = createSignal(false);
  const [note, setNote] = createSignal("");
  const card = reference<File | null>(null);
  const url = () => typeof window === "undefined" ? "" : location.origin + _props.path;
  watch(() => [_props.title, _props.detail], () => {
    if (gamePlatform() === "yandex") return;
    let active = true;
    card.current = null;
    void makeCard(_props.title, _props.detail).then(file => {
      if (active) card.current = file;
    }).catch(() => {});
    return () => {
      active = false;
    };
  });
  const text = () => "Pixel Poker · " + _props.title + " · " + _props.detail;
  async function share() {
    setNote("");
    if (!(await shareLink(url(), model.text, card.current))) show(true);
  }
  async function download() {
    try {
      const file = card.current ?? (await makeCard(_props.title, _props.detail));
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(file);
      anchor.download = file.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
    } catch {
      setNote(textState.t("Не удалось сохранить картинку"));
    }
  }
  async function copy() {
    try {
      await copyLink(url());
      setNote(textState.t("Ссылка скопирована"));
    } catch {
      setNote(url());
    }
  }
  const label = () => textState.t("Поделиться");
  const contentView = () => {
    if (gamePlatform() === "yandex") return null;
    return <>
    <button class="small-link share-button" onClick={share}><Icon name="share" />{model.label}</button>
    {open() && <Portal>{<Popup menu title={model.label} close={() => show(false)}>
      <div class="share-options">
        <strong>{_props.title}</strong><small>{_props.detail}</small>
        <a class="key mint" href={"https://t.me/share/url?" + new URLSearchParams({
              url: url(),
              text: model.text
            })} target="_blank" rel="noopener noreferrer"><Icon name="share" />Telegram</a>
        <button class="key" onClick={copy}><Icon name="copy" />{textState.t("Копировать ссылку")}</button>
        <button class="key" onClick={download}><Icon name="cards" />{textState.t("Сохранить картинку")}</button>
        <span role="status">{note()}</span>
      </div>
    </Popup>}</Portal>}
  </>;
  };
  return <>{contentView()}</>;
}
