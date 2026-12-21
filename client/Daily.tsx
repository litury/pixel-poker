import { For } from "solid-js";
import { Icon } from "@/components/arcade";
import { PlayingCard } from "@/components/cards";
import { ShareCard } from "@/components/sharing";
import { MenuDock } from "@/components/menu";
import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { dailySpot } from "@/lib/daily";
import { playerToken } from "@/lib/room/identity";
import { loginProof } from "@/components/platform/host";
interface Result {
  day: string;
  choice?: number;
  total?: number;
  same?: number;
}
export default function Daily() {
  const [result, update] = createSignal<Result>();
  const [busy, wait] = createSignal(false);
  const [error, warn] = createSignal(false);
  const controller = new AbortController();
  async function loadAsync(_choice?: number) {
    if (busy()) return;
    wait(true);
    warn(false);
    try {
      const response = await fetch("/api/daily", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...loginProof(playerToken()),
          day: result()?.day,
          choice: _choice
        })
      });
      if (!response.ok) throw new Error();
      update(await response.json());
    } catch {
      if (!controller.signal.aborted) warn(true);
    } finally {
      wait(false);
    }
  }
  onMount(() => void loadAsync());
  onCleanup(() => controller.abort());
  return <main class="lab league">
    <section class="frame daily">
      <a href="/" class="small-link desktop-return"><Icon name="back" />Лобби</a>
      <h1>Раздача дня</h1>
      <Show when={!error()} fallback={<><p role="alert">Не удалось загрузить раздачу.</p><button class="key" onClick={() => loadAsync()}>Попробовать снова</button></>}>
        <Show keyed when={result()} fallback={<p role="status">Загрузка…</p>}>{_result => {
            const spot = dailySpot(_result.day);
            const right = _result.choice === spot.answer;
            return <>
            <small>Тёрн · Общие карты</small>
            <div class="board">{<For each={spot.board}>{_card => <PlayingCard card={_card} />}</For>}</div>
            <small>Ваши карты</small>
            <div class="board">{<For each={spot.hole}>{_card => <PlayingCard card={_card} />}</For>}</div>
            <strong>Банк {spot.pot} · Колл {spot.cost}</strong>
            <Show when={_result.choice !== undefined} fallback={<>
              <p>Соперник поставил всё. Вы выиграете, только если соберёте флеш. Подходят 9 карт из 46. Стоит ли уравнять?</p>
              <div class="daily-actions">
                <button disabled={busy()} class="key red" onClick={() => loadAsync(0)}>Сброс</button>
                <button disabled={busy()} class="key mint" onClick={() => loadAsync(1)}>Колл</button>
              </div>
            </>}>
              <strong role="status">{right ? "Верно!" : "Лучший ход:"} {spot.answer ? "Колл" : "Сброс"}</strong>
              <p>Шанс на флеш: <b>19,6%</b> (9 из 46).<br />Для колла нужно <b>{spot.odds.toLocaleString("ru-RU", {
                      maximumFractionDigits: 1
                    })}%</b> ({spot.cost} из {spot.pot + spot.cost}).</p>
              <small>Ваш ответ: {_result.choice ? "колл" : "сброс"}. Так ответили {_result.same} из {_result.total}.</small>
              <ShareCard title="Раздача дня" path="/daily" detail={_result.day + " · " + (right ? "Точный ход" : "Попробуй и ты")} />
            </Show>
          </>;
          }}</Show>
      </Show>
    </section>
    <MenuDock />
  </main>;
}
