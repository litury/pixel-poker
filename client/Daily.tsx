import { For } from "solid-js";
import { Icon } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { ShareCard } from "@/components/sharing";
import { MenuDock } from "@/components/menu";
import { createSignal, onCleanup, Show } from "solid-js";
import { watch } from "@/client/reactivity";
import { dailySpot } from "@/lib/daily";
import { useText } from "@/components/locale";
import { playerToken } from "@/lib/room/identity";
import { loginProof } from "@/components/platform/host";
import { postJsonAsync } from "./api";
interface Result {
  day: string;
  choice?: number;
  total?: number;
  same?: number;
}
export default function Daily() {
  const text=useText();
  const label=(_ru:string,_en:string)=>text.en?_en:_ru;
  const action=(_choice:number)=>_choice?label("Колл","Call"):label("Сброс","Fold");
  const [result, update] = createSignal<Result>();
  const [busy, wait] = createSignal(false);
  const [error, warn] = createSignal(false);
  const controller = new AbortController();
  async function loadAsync(_choice?: number) {
    if (busy()) return;
    wait(true);
    warn(false);
    try {
      update(await postJsonAsync<Result>("/api/daily", {
        ...loginProof(playerToken()), day: result()?.day, choice: _choice
      }, controller.signal));
    } catch {
      if (!controller.signal.aborted) warn(true);
    } finally {
      wait(false);
    }
  }
  watch(() => [], () => void loadAsync());
  onCleanup(() => controller.abort());
  return <main class="lab league">
    <section class="frame daily">
      <a href="/" class="small-link desktop-return"><Icon name="back" />{label("Лобби","Lobby")}</a>
      <h1>{label("Раздача дня","Daily hand")}</h1>
      <Show when={!error()} fallback={<><p role="alert">{label("Не удалось загрузить раздачу.","Unable to load hand.")}</p><button class="key" onClick={() => loadAsync()}>{label("Повторить","Retry")}</button></>}>
        <Show keyed when={result()} fallback={<p role="status">{label("Загрузка…","Loading…")}</p>}>{_result => {
            const spot = dailySpot(_result.day);
            const right = _result.choice === spot.answer;
            return <>
            <small>{label("Тёрн · Общие карты","Turn · Board")}</small>
            <div class="board">{<For each={spot.board}>{_card => <PlayingCard card={_card} />}</For>}</div>
            <small>{label("Ваши карты","Your cards")}</small>
            <div class="board">{<For each={spot.hole}>{_card => <PlayingCard card={_card} />}</For>}</div>
            <strong>{label("Банк","Pot")} {spot.pot} · {action(1)} {spot.cost}</strong>
            <Show when={_result.choice !== undefined} fallback={<>
              <p>{label("Соперник пошёл ва-банк. Выиграет только флеш. Подходят 9 карт из 46. Уравнять?","Your opponent is all in. Only a flush wins. You have 9 outs in 46 cards. Call?")}</p>
              <div class="daily-actions">
                <button disabled={busy()} class="key red" onClick={() => loadAsync(0)}>{action(0)}</button>
                <button disabled={busy()} class="key mint" onClick={() => loadAsync(1)}>{action(1)}</button>
              </div>
            </>}>
              <strong role="status">{right ? label("Верно!","Correct!") : label("Лучший ход:","Best move:")} {action(spot.answer)}</strong>
              <p>{label("Шанс на флеш","Flush chance")}: <b>{label("19,6%","19.6%")}</b><br />{label("Для колла нужно","Break-even equity")} <b>{spot.odds.toLocaleString(text.en?"en":"ru-RU", {
                      maximumFractionDigits: 1
                    })}%</b> ({spot.cost}/{spot.pot + spot.cost})</p>
              <small>{label("Ваш ответ","You chose")}: {action(_result.choice ?? 0)}
                {_result.total && _result.total>=10 && _result.same!=null && <> · {label("Так же ответили","Same answer")}: {Math.round(_result.same*100/_result.total)}%</>}</small>
              <ShareCard title={label("Раздача дня","Daily hand")} path="/daily" detail={_result.day + " · " + (right ? label("Точный ход","Correct play") : label("Попробуй и ты","Your turn"))} />
            </Show>
          </>;
          }}</Show>
      </Show>
    </section>
    <MenuDock />
  </main>;
}
