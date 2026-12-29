import { reviewMessages } from "./reviewMessages";
import { useText } from "@/components/locale";
import { watch } from "@/client/reactivity";
import { createSignal } from "solid-js";
import type { Replay } from "@/lib/training/archive";
import { Icon } from "@/components/arcade";
import { describeMove, stages } from "../tools";
import { Faces } from "./ReviewTools";
export function Playback(_props: {
  data: Replay;
}) {
  const textState = useText();
  const copy = () => textState.messages(reviewMessages);
  const player = (_name: string) => _name === "Вы" ? textState.t(_name) : _name;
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
    <div class="replay-caption"><small>{model.event ? textState.t(stages[model.event.street]) : copy().net}</small><small>{model.step + 1}/{end() + 1}</small></div>
    <p>{model.event ? <>{player(_props.data.names[model.event.playerId])} · {describeMove(model.event, textState.en)} <b>{copy().pot} {model.event.potAfter}</b></> : _props.data.paid.map(entry => entry.replace(/^Вы /, player("Вы") + " ")).join(" · ")}</p>
    <input type="range" aria-label={copy().step} min={0} max={end()} value={model.step} style={{
      "background-size": model.step * 100 / end() + "% 6px,100% 10px"
    }} onInput={event => {
      play(false);
      seek(Number(event.target.value));
    }} />
    <div class="review-buttons">
      <button class="square" disabled={!model.step} onClick={() => {
        play(false);
        seek(model.step - 1);
      }} aria-label={copy().previous}><Icon name="arrow" /></button>
      <button class="key mint" onClick={() => {
        const restart = model.step === end();
        if (restart) seek(0);
        play(restart || !playing());
      }}><Icon name={playing() && model.step !== end() ? "pause" : "play"} />{model.step === end() ? copy().restart : playing() ? copy().pause : copy().play}</button>
      <button class="square" disabled={model.step === end()} onClick={() => {
        play(false);
        seek(model.step + 1);
      }} aria-label={copy().nextMove}><Icon name="arrow" /></button>
    </div>
  </div>;
}
