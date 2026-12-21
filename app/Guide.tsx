import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { Segments, Icon } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { cards } from "@/lib/poker/cards";
const combinations = [["Стрит-флеш", "As Ks Qs Js Ts", "Пять карт подряд одной масти. От десятки до туза получается роял-флеш."], ["Каре", "9s 9h 9d 9c Ah", "Четыре карты одного достоинства."], ["Фулл-хаус", "Qs Qh Qc 5d 5h", "Тройка и пара."], ["Флеш", "Ah Jh 8h 4h 2h", "Пять карт одной масти."], ["Стрит", "9s 8h 7d 6c 5h", "Пять карт подряд. Туз может стоять перед двойкой или после короля."], ["Тройка", "7d 7s 7c Jh 2s", "Три карты одного достоинства."], ["Две пары", "Ks Kh 8c 8s 3d", "Две разные пары."], ["Пара", "Js Jc Ah 7s 3d", "Две карты одного достоинства."], ["Старшая карта", "Ac Qs 9h 6d 2s", "Если нет комбинации сильнее, сравнивают старшие карты."]];
const moves = [["Чек", "Остаться в раздаче без ставки. Доступен, если не нужно доплачивать."], ["Колл", "Уравнять текущую ставку."], ["Ставка", "Первым поставить фишки на этом этапе."], ["Рейз", "Повысить ставку."], ["Сброс", "Отказаться от борьбы за банк. Вложенные фишки остаются на столе."], ["Олл-ин", "Поставить все оставшиеся фишки."]];
function Example(_props: {
  hand: string;
}) {
  return <div class="example-cards">{<For each={cards(_props.hand)}>{(card, index) => <PlayingCard card={card} delay={index() * 30} />}</For>}</div>;
}
export function Guide() {
  const model = {
    get tab() {
      return tab();
    }
  };
  const [tab, select] = createSignal(0);
  const [index, show] = createSignal(0);
  const combination = () => combinations[index()];
  return <>
    <Segments labels={["Основы", "Комбинации", "Ходы"]} label="Правила" index={model.tab} select={select} />
    <Show keyed when={String(model.tab)}>{_key => <div class="guide menu-enter">
      {model.tab === 0 ? <><h3>Ваши карты</h3><Example hand="As Ks" />
        <h3>Общие карты</h3><Example hand="Qs Js Ts 7d 2c" />
        <p>Из семи карт играют пять лучших. Вы забираете банк, если ваша комбинация сильнее или все соперники сбросили карты.</p>
        <small>Здесь у вас роял-флеш: пять пик от десятки до туза.</small>
      </> : model.tab === 1 ? <><small>От сильной руки к слабой · {index() + 1} из {combinations.length}</small>
        <div class="hand-picker">
          <button class="square" aria-label="Сильнее" disabled={!index()} onClick={() => show(index() - 1)}><Icon name="back" /></button>
          <h3 aria-live="polite">{combination()[0]}</h3>
          <button class="square" aria-label="Слабее" disabled={index() === combinations.length - 1} onClick={() => show(index() + 1)}><Icon name="arrow" /></button>
        </div>
        <Example hand={combination()[1]} /><p>{combination()[2]}</p>
      </> : <dl>{<For each={moves}>{([move, meaning]) => <div><dt>{move}</dt><dd>{meaning}</dd></div>}</For>}</dl>}
    </div>}</Show>
    <a href="/solo" class="key gold"><Icon name="play" />Попробовать</a>
  </>;
}
