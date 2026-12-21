import { untrack, For, createSignal } from "solid-js";
import { watch } from "@/client/reactivity";
import { PlayingCard } from "@/components/cards";
import { copyLink, shareLink } from "./share";
import { gamePlatform } from "@/lib/platform";
import { useText } from "../locale";
import { Icon, useArcade } from "@/components/arcade";
import { playVoice, stopVoice } from "@/components/arcade/audio";
import { clip } from "@/components/arcade/audio/coach";
import { streets, type Review } from "@/lib/room/review";
const labels = ["МБ", "ББ", "Пас", "Чек", "Колл", "Ставка", "Рейз", "Олл-ин"];
const tips = ["До флопа важна позиция.", "Сравните цену колла с банком.", "Осталась одна карта. Пересчитайте ауты.", "Больше карт не будет. Оцените готовую руку."];
export function DuelReview(_props: {
  review: Review;
}) {
  const model = {
    get step() {
      return step();
    }
  };
  const textState = useText();
  const [step, go] = createSignal(untrack(() => _props.review.moves.length - 1));
  const [notice, setNotice] = createSignal("");
  const arcadeState = useArcade();
  const move = () => {
    const [street, seat, action, added, pot] = _props.review.moves[model.step];
    return { street, seat, action, added, pot };
  };
  const end = () => model.step === _props.review.moves.length - 1;
  watch(() => [model.step], () => () => stopVoice());
  async function share() {
    const url = location.origin + "/review#" + encodeURIComponent(JSON.stringify(_props.review));
    if (await shareLink(url)) return;
    try {
      await copyLink(url);
      setNotice("Ссылка скопирована");
    } catch {
      setNotice("Ссылка не отправлена");
    }
  }
  return <div class="duel-review">
    <div class="board">{<For each={_props.review.board.slice(0, end() ? 5 : [0, 3, 4, 5][move().street])}>{card => <PlayingCard card={card} />}</For>}</div>
    <div class="replay-caption"><strong>{textState.t("Игрок")} {move().seat + 1}: {textState.t(labels[move().action])} {move().added ? "+" + move().added : ""}</strong><span>{textState.t("Банк")} {move().pot}</span></div>
    <div class="steps"><button disabled={!model.step} onClick={() => go(model.step - 1)} aria-label={textState.t("Назад")}><Icon name="back" /></button>
      {model.step + 1} / {_props.review.moves.length}
      <button disabled={end()} onClick={() => go(model.step + 1)} aria-label={textState.t("Вперёд")}><Icon name="arrow" /></button></div>
    <p>{textState.t(tips[move().street])}</p>
    <div class="paired-actions">
      <button class="small-link" disabled={!arcadeState.options.sound || !arcadeState.options.mix.speech} onClick={() => playVoice(clip(streets[move().street]), true)}><Icon name="voice" />{textState.t("Озвучить")}</button>
      {gamePlatform() !== "yandex" && <button class="small-link share-button" onClick={share}><Icon name={typeof navigator !== "undefined" && !!navigator.share ? "share" : "copy"} />{textState.t("Поделиться")}</button>}
    </div>
    <small role="status">{textState.t(notice() || "Без имён и карманных карт")}</small>
  </div>;
}
