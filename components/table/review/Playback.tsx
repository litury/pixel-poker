import { watch } from "@/client/reactivity";
import { createSignal } from "solid-js";
import type { Replay } from "@/lib/training/archive";
import { Icon } from "@/components/arcade";
import { describeMove, stages } from "../tools";
import { Faces } from "./ReviewTools";
export function Playback(_props: {
  data: Replay;
}) {
  const model = {
    get step() {
      return step();
    },
    get event() {
      return event();
    }
  };
  const [step, seek] = createSignal(0);
  const [playing, play] = createSignal(false);
  const end = () => _props.data.moves.length;
  const event = () => _props.data.moves[model.step];
  const count = () => model.event ? {
    preflop: 0,
    flop: 3,
    turn: 4,
    river: 5,
    showdown: 5
  }[model.event.street] : 5;
  watch(() => [playing(), model.step, end()], () => {
    if (!playing() || model.step === end()) return;
    const timer = setTimeout(() => seek(model.step + 1), 1100);
    return () => clearTimeout(timer);
  });
  return <div class="playback">
    <Faces hole={_props.data.hole} board={_props.data.board.slice(0, count())} />
    <div class="replay-caption"><small>{model.event ? stages[model.event.street] : "Итог"}</small><small>{model.step + 1}/{end() + 1}</small></div>
    <p>{model.event ? <>{_props.data.names[model.event.playerId]} · {describeMove(model.event)} <b>Банк {model.event.potAfter}</b></> : _props.data.paid.join(" · ")}</p>
    <input type="range" aria-label="Ход повтора" min={0} max={end()} value={model.step} style={{
      "background-size": model.step * 100 / end() + "% 6px,100% 10px"
    }} onInput={event => {
      play(false);
      seek(Number(event.target.value));
    }} />
    <div class="review-buttons">
      <button class="square" disabled={!model.step} onClick={() => {
        play(false);
        seek(model.step - 1);
      }} aria-label="Предыдущий ход"><Icon name="arrow" /></button>
      <button class="key mint" onClick={() => {
        const restart = model.step === end();
        if (restart) seek(0);
        play(restart || !playing());
      }}><Icon name={playing() && model.step !== end() ? "pause" : "play"} />{model.step === end() ? "Сначала" : playing() ? "Пауза" : "Повтор"}</button>
      <button class="square" disabled={model.step === end()} onClick={() => {
        play(false);
        seek(model.step + 1);
      }} aria-label="Следующий ход"><Icon name="arrow" /></button>
    </div>
  </div>;
}
