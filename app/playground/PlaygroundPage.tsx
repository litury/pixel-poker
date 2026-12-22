import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { PlayingCard, Avatar } from "@/components/cards";
import { Controls } from "@/components/arcade";
import { cue, foley, playVoiceAsync } from "@/components/arcade/audio";
export default function Playground() {
  const [deal, repeat] = createSignal(0);
  return <main class="lab">
    <section><a class="key" href="/">← Лобби</a><h1 class="mr-auto">Pixel Poker / Мастерская</h1><Controls /></section>
    <section class="frame">
      <h2>Портреты и радио</h2>
      {Array.from({
        length: 6
      }, (_, slot) => <Show keyed when={String(slot)}>{_key => <Avatar slot={slot} />}</Show>)}
      <span class="radio" /><span class="chip" />
    </section>
    <section class="frame">
      <h2>Анимации и звук</h2>
      <button class="key mint" onClick={() => {
        repeat(deal() + 1);
        foley("deal");
      }}>Раздать</button>
      <button class="key" onClick={() => foley("flip", 3)}>Флоп</button>
      <button class="key" onClick={() => foley("check")}>Чек</button>
      <button class="key" onClick={() => foley("chips", 30)}>Фишки</button>
      <button class="key gold" onClick={() => {
        cue("win");
        foley("collect");
      }}>Победа</button>
      <button class="key" onClick={() => cue("rare")}>Редкая рука</button>
      <button class="key" onClick={() => cue("promotion")}>Новая лига</button>
      <button class="key" onClick={() => cue("turn")}>Ваш ход</button>
      <button class="key" onClick={() => cue("warning")}>Таймер</button>
      <button class="key red" onClick={() => foley("fold")}>Сброс</button>
      <button class="key" onClick={() => void playVoiceAsync("preview-0", true)}>Тренер</button>
      <Show keyed when={String(deal())}>{_key => <div class="board">{<For each={[32, 36, 40, 44, 48]}>{(card, index) => <PlayingCard highlight card={card} delay={index() * 100} />}</For>}</div>}</Show>
    </section>
    <section class="frame">
      <h2>Колода · 52 карты</h2>
      <PlayingCard />
      {Array.from({
        length: 52
      }, (_, index) => <PlayingCard card={index % 13 * 4 + Math.floor(index / 13)} />)}
    </section>
  </main>;
}
