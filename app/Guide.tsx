import { guide } from "./guideMessages";
import { useText } from "@/components/locale";
import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { Segments, Icon } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { cards } from "@/lib/poker/cards";
const combinations = [
  ["Стрит-флеш","As Ks Qs Js Ts","straightFlush"],
  ["Каре","9s 9h 9d 9c Ah","quads"],
  ["Фулл-хаус","Qs Qh Qc 5d 5h","fullHouse"],
  ["Флеш","Ah Jh 8h 4h 2h","flush"],
  ["Стрит","9s 8h 7d 6c 5h","straight"],
  ["Тройка","7d 7s 7c Jh 2s","trips"],
  ["Две пары","Ks Kh 8c 8s 3d","twoPair"],
  ["Пара","Js Jc Ah 7s 3d","pair"],
  ["Старшая карта","Ac Qs 9h 6d 2s","high"]
] as const;
const moves = [
  ["Чек","check"],
  ["Колл","call"],
  ["Ставка","bet"],
  ["Рейз","raise"],
  ["Сброс","fold"],
  ["Олл-ин","allIn"]
] as const;
function Example(_props: {
  hand: string;
}) {
  return <div class="example-cards">{<For each={cards(_props.hand)}>{(card, index) => <PlayingCard card={card} delay={index() * 30} />}</For>}</div>;
}
export function Guide() {
  const text = useText();
  const copy = () => text.messages(guide);
  const model = {
    get tab() {
      return tab();
    }
  };
  const [tab, select] = createSignal(0);
  const [index, show] = createSignal(0);
  const combination = () => combinations[index()];
  return <>
    <Segments labels={[copy().basics, copy().hands, copy().actions]} label={copy().rules} index={model.tab} select={select} />
    <Show keyed when={String(model.tab)}>{_key => <div class="guide menu-enter">
      {model.tab === 0 ? <><h3>{copy().hole}</h3><Example hand="As Ks" />
        <h3>{copy().board}</h3><Example hand="Qs Js Ts 7d 2c" />
        <p>{copy().goal}</p>
        <small>{copy().example}</small>
      </> : model.tab === 1 ? <><small>{copy().order} · {index() + 1} {copy().of} {combinations.length}</small>
        <div class="hand-picker">
          <button class="square" aria-label={copy().stronger} disabled={!index()} onClick={() => show(index() - 1)}><Icon name="back" /></button>
          <h3 aria-live="polite">{text.t(combination()[0])}</h3>
          <button class="square" aria-label={copy().weaker} disabled={index() === combinations.length - 1} onClick={() => show(index() + 1)}><Icon name="arrow" /></button>
        </div>
        <Example hand={combination()[1]} /><p>{copy()[combination()[2]]}</p>
      </> : <dl>{<For each={moves}>{([move, meaning]) => <div><dt>{text.t(move)}</dt><dd>{copy()[meaning]}</dd></div>}</For>}</dl>}
    </div>}</Show>
    <a href="/solo" class="key gold"><Icon name="play" />{copy().tryIt}</a>
  </>;
}
