import { usePortrait } from "@/components/platform/portrait";
import { rankedTable } from "@/lib/room/progress";
import { gamePlatform } from "@/lib/platform";
import { untrack, For, createMemo, createSignal, Show } from "solid-js";
import { useText } from "@/components/locale";
import { ConnectionIssue } from "@/components/roomSocket";
import { playerToken, saveName, savedName } from "@/lib/room/identity";
import { division, levels, rankProgress, ROUNDS } from "@/lib/room/league";
import { DUEL_SECONDS } from "@/lib/room/protocol";
import { Leaderboard } from "./Leaderboard";
import { Players } from "./Players";
import { DuelResultScreen } from "./DuelResultScreen";
import { MenuLoading, MenuDock, useLocationHash } from "@/components/menu";
import { TableScreen } from "@/components/table";
import { Disclosure, Icon, Popup, RankBadge } from "@/components/arcade";
import { useLeague } from "./useLeague";
import { TableIdentity } from "@/components/platform/TableIdentity";
import { MyAvatar } from "@/components/platform/MyAvatar";
export default function LeaguePage(_props: {
  ranking?: boolean;
}) {
  const token = () => playerToken();
  const contentView = () => {
    if (!token()) return <MenuLoading label={_props.ranking ?? false ? "Рейтинг" : "Лига"} />;
    return <TableIdentity><League token={token()} ranking={_props.ranking ?? false} /></TableIdentity>;
  };
  return <>{contentView()}</>;
}
function League(_props: {
  token: string;
  ranking: boolean;
}) {
  const model = {
    get name() {
      return hosted() ? portrait()?.name || fallback : name();
    }
  };
  const textState = useText();
  const leagueState = useLeague(untrack(() => _props.token));
  const hash = useLocationHash();
  const friends = () => hash() === "friends";
  const hosted = () => ["vk","telegram"].includes(gamePlatform()) || !!portrait()?.name;
  const portrait = usePortrait();
  const fallback = gamePlatform() === "vk" ? "VK" : gamePlatform() === "telegram" ? "Telegram" : "Player";
  const [name, rename] = createSignal(savedName());
  const [rules, setRules] = createSignal(false);
  const ready = createMemo(() => !!leagueState.view);
  const showResult = createMemo(() => {
    const view = leagueState.view;
    return !_props.ranking && !leagueState.dismissed && !friends() && !!view && !view.waiting &&
      !!view.result && !!view.me && !!view.social && (!view.result.friendly || leagueState.played);
  });
  const contentView = () => {
    const panelState = {
      get me() {
        return me();
      }
    };
    if (leagueState.inMatch) return <>
    <TableScreen league={{
        follow: (id, enabled) => leagueState.send({type:"follow", id, enabled}),
        friendly: leagueState.view?.friendly,
        rating: leagueState.view!.me!.rating,
        rounds: ROUNDS,
        exit: () => leagueState.send({
          type: "leave"
        })
      }} connected={leagueState.online} />
    {leagueState.view?.table?.game?.handNumber === 1 && <div class="duel-intro" role="status">
      <span>{leagueState.view.table.seats.find(seat => seat?.seatId === leagueState.view?.table?.mySeatId)?.profile?.displayName ?? leagueState.view.me?.name}</span><Icon name="duel" />
      <For each={leagueState.view.table.seats}>{seat => seat && seat.seatId !== leagueState.view?.table?.mySeatId && <span>{seat.profile?.displayName ?? seat.name}</span>}</For>
    </div>}
    {leagueState.error && <span class="notice">{leagueState.error}</span>}
  </>;
    if (!ready()) return <><MenuLoading label={_props.ranking ? "Рейтинг" : "Лига"} /><ConnectionIssue /></>;
    const me = () => leagueState.view?.me;
    if (showResult()) {
      return <DuelResultScreen view={leagueState.view!} send={leagueState.send} online={leagueState.online} error={leagueState.error} change={leagueState.change} dismiss={() => {
        leagueState.dismiss(true);
        leagueState.warn("");
      }} />;
    }
    const rankInfo = {
      get next() {
        return rankProgress(panelState.me?.rating ?? 1000).next;
      },
      get floor() {
        return rankProgress(panelState.me?.rating ?? 1000).floor;
      }
    };
    const status = <span role="status" class={leagueState.online ? "connected" : ""}><Icon name="signal" />{leagueState.online ? textState.t("В сети:") + " " + leagueState.view?.online : textState.t("Подключение…")}</span>;
    const rulesTitle = () => textState.en ? "How ratings work" : "Как меняется рейтинг?";
    return <main class={"lab league" + (_props.ranking ? " ranking-page" : "")}>
    {!leagueState.online && <ConnectionIssue />}
    <section class="frame">
      <div class="duel-nav">
        <a class="small-link desktop-return" href="/"><Icon name="back" />{textState.t("Лобби")}</a>
        {!_props.ranking && status}
      </div>
      {_props.ranking ? <div class="rank-heading">
        <h1>{leagueState.view?.testLeague ? textState.en ? "Test rankings" : "Тестовый рейтинг" : textState.t("Рейтинг")}</h1>
        {status}
        <button class="square" aria-label={rulesTitle()} aria-haspopup="dialog" onClick={() => setRules(true)}><Icon name="info" /></button>
      </div> : <div class="duel-heading"><h1>{textState.t("Рейтинговая дуэль")}</h1>
        <div class="duel-rules"><span><Icon name="cards" />{ROUNDS} {textState.t("раздач")}</span><span><Icon name="clock" />{DUEL_SECONDS}{textState.en ? "s per turn" : " с на ход"}</span><span><Icon name="duel" />{textState.t("1 на 1")}</span></div></div>}
      {!_props.ranking && <p class="note"><span class="chip" /> {rankedTable.stack} · {textState.en ? "Blinds 2/5 · Autoplay counts" : "Блайнды 2/5 · Автоход влияет на Elo"}</p>}
      <div class="rank-overview" aria-label={textState.t("Ваш рейтинг")} role="group">
        <MyAvatar />
        <span class="division"><RankBadge rating={panelState.me?.rating ?? 1000} />{textState.t(division(panelState.me?.rating ?? 1000))}</span>
        <strong>{panelState.me?.rating ?? 1000} Elo</strong>
        {panelState.me?.place && <span>№ {panelState.me.place}</span>}
      </div>
      {!!panelState.me?.games && rankInfo.next && <div class="rank-progress">
        <span>{division(rankInfo.next)} · осталось {rankInfo.next - panelState.me.rating} Elo</span>
        <progress aria-label={"До лиги " + division(rankInfo.next)} max={rankInfo.next - rankInfo.floor} value={Math.max(0, panelState.me.rating - rankInfo.floor)} />
      </div>}
      {_props.ranking ? null : leagueState.view?.waiting ? <>
        <p role="status" class="searching"><Icon name="duel" />{!leagueState.online ? "Восстанавливаем связь…" : leagueState.view.online <= 1 ? "Ждём второго игрока…" : "Ищем соперника…"}</p>
        <button class="key" disabled={!leagueState.online} onClick={() => leagueState.send({
            type: "cancelQueue"
          })}>{textState.t("Отменить поиск")}</button>
      </> : <form class="join" onSubmit={event => {
          event.preventDefault();
          if (!model.name.trim() || !leagueState.online || !leagueState.view) return;
          if (!hosted()) saveName(model.name.trim());
          leagueState.send({
            type: "queue",
            name: hosted() ? fallback : model.name.trim()
          });
        }}>
        {hosted() ? <strong>{model.name}</strong> : <input aria-label={textState.t("Имя в рейтинге")} placeholder={textState.t("Имя в рейтинге")} value={model.name} onInput={event => rename(event.target.value)} maxlength={16} />}
        <button class="key gold" disabled={!leagueState.online || !leagueState.view || !model.name.trim()}><Icon name="duel" />{textState.t("Найти соперника")}</button>
      </form>}
      {leagueState.error && <p role="alert">{leagueState.error}</p>}
      {!panelState.me && friends() && <p class="note">После первой дуэли можно добавить соперника в друзья.</p>}
      {leagueState.view && <Show keyed when={String(String(friends()))}>{_key => <Players view={leagueState.view!} send={leagueState.send} selected={leagueState.selected} select={leagueState.selectPlayer} />}</Show>}
      {!_props.ranking && !leagueState.view?.waiting && <a class="small-link desktop-return" href="/ranking"><Icon name="trophy" />{textState.t("Таблица лидеров")}</a>}
      {!_props.ranking && <Disclosure label="Как выиграть дуэль?" icon="info">
        <p>{textState.en ? "Bring 500 chips. Keep your final stack. Lead after six hands or win all chips to win the duel. Equal stacks draw." : "Каждый берёт 500 фишек и забирает свой итоговый стек. Побеждает тот, у кого больше фишек после шести раздач или кто забрал все фишки раньше. При равенстве ничья."}</p>
        <p>{textState.en ? "If you quit or time out, your opponent takes the current pot. Rematches are free." : "При сдаче или поражении по времени текущий банк получает соперник. Реванш бесплатный."}</p>
        <p>{textState.en ? "First timeout: auto-check or fold. Two missed turns in a row or surrender lose the duel." : "Первый пропуск: авточек или пас. Два пропуска подряд или сдача означают поражение."}</p>
        <p>Пропала связь? Вернитесь за 45 секунд.</p>
      </Disclosure>}
      {_props.ranking && <>
      {leagueState.view?.testLeague && <small class="note">{textState.en ? "Includes browser tests. Separate from live rankings." : "Здесь есть матчи автотестов. На основной рейтинг они не влияют."}</small>}
      <Leaderboard view={leagueState.view!} send={leagueState.send} select={leagueState.selectPlayer} />
      <a class="small-link desktop-return" href="/league"><Icon name="duel" />{textState.t("К дуэли")}</a>
      {rules() && <Popup menu title={rulesTitle()} close={() => setRules(false)}>
        <p>{textState.en ? "Chips: quick tables and ranked duels, including autoplay, no bonuses. Season: 3 points per win, 1 per draw." : "Фишки: прибыль за быстрыми столами и в рейтинговых дуэлях с учётом автохода, без бонусов. Сезон: 3 очка за победу, 1 за ничью."}</p>
        <p>{textState.en ? "Start at 1000 Elo. Beating stronger players earns more points." : "Вы начинаете с 1000 Elo. Чем сильнее соперник, тем больше очков даёт победа."}</p>
        <p>{textState.en ? "Autoplay counts toward Elo. Practice, private challenges and rematches do not." : "Автоход влияет на Elo. Тренировки, личные вызовы и реванши не меняют рейтинг."}</p>
        <dl class="tiers">{<For each={[1000, ...levels]}>{points => <div><dt class="division"><RankBadge rating={points} />{textState.t(division(points))}</dt><dd>{points === 1000 ? textState.en ? "Below 1030" : "до 1030" : points} Elo</dd></div>}</For>}</dl>
      </Popup>}
      </>}
    </section>
    <MenuDock>
      {_props.ranking ? <a class="key gold" href="/league"><Icon name="duel" />{textState.t("К дуэли")}</a> : !leagueState.view?.waiting && <a class="key" href="/ranking"><Icon name="trophy" />{textState.t("Рейтинг")}</a>}
    </MenuDock>
  </main>;
  };
  return <>{contentView()}</>;
}
