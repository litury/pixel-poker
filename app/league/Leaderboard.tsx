import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { Icon, Segments } from "@/components/arcade";
import { useText } from "@/components/locale";
import { useProgress } from "@/components/progress";
import { SeatAvatar } from "@/components/table";
import type { LeagueMessage, LeagueView, Rank } from "@/lib/room/league";
import { chips, signed, type ChipBoard } from "@/lib/room/progress";
type Props = {
  view: LeagueView;
  send: (message: LeagueMessage) => void;
  select: (player: Rank) => void;
};
const tabs = ["top", "chips", "season"] as const;
type Tab = typeof tabs[number] | "friends";
function score(_entry: Rank, _tab: Tab) {
  if (_tab === "season") return _entry.points;
  if (_tab === "chips") return signed(_entry.profit ?? 0);
  return _entry.rating;
}
function RankFilters(_props: {
  tab: Tab;
  change: (tab: Tab) => void;
}) {
  const textState = useText();
  return <div class="rank-filters">
    <Segments labels={[textState.t("Лига"), textState.en ? "Chips" : "Фишки", textState.t("Сезон")]} label={textState.t("Рейтинг")} index={tabs.findIndex(item => item === _props.tab)} select={index => _props.change(tabs[index])} />
    <button class="follow" aria-label={textState.t("Избранное")} aria-pressed={_props.tab === "friends" ? "true" : "false"} onClick={() => _props.change(_props.tab === "friends" ? "top" : "friends")}><Icon name="star" /></button>
  </div>;
}
export function Leaderboard(_props: Props) {
  const model = {
    get tab() {
      return tab();
    },
    get data() {
      return data();
    },
    get board() {
      return board();
    }
  };
  const textState = useText();
  const [tab, show] = createSignal<Tab>("top");
  const favorites = () => model.tab === "friends";
  const [period, choose] = createSignal(0);
  const ids = () => [...new Set([..._props.view.top, ...(_props.view.season ?? []), ...(_props.view.friends ?? [])].map(row => row.id))].sort();
  const data = useProgress<ChipBoard | {
    disabled: true;
  }>(() => ({
    chipBoard: ids(),
    weekly: model.tab === "chips" && period() === 1
  }), () => model.tab === "chips", () => _props.view.visibilityRevision ?? 0);
  const disabled = () => model.data && "disabled" in model.data;
  const board = () => model.data && "disabled" in model.data ? undefined : model.data;
  const rows = (): Rank[] => model.tab === "chips" ? model.board?.rows ?? [] : _props.view[model.tab] ?? [];
  const heading = () => model.tab === "chips" ? textState.en ? "Profit" : "Прибыль" : model.tab === "season" ? textState.en ? "Points" : "Очки" : "Elo";
  return <>
    <RankFilters tab={model.tab} change={show} />
    <Show keyed when={String(model.tab)}>{_key => <div class="rank-rows menu-enter">
      {favorites() && <strong>{textState.t("Избранное")} · Elo</strong>}
      {disabled() && model.tab === "chips" && <small>{textState.en ? "Chip tracking is off" : "Учёт фишек выключен"}</small>}
      {!disabled() && model.tab === "chips" && <>
        <Segments label={textState.en ? "Period" : "Период"} labels={textState.en ? ["All time", "This week"] : ["За всё время", "Эта неделя"]} index={period()} select={choose} />
        <small>{textState.en ? "Quick tables and ranked duels · No bonuses" : "Прибыль за быстрым столом и в лиге · Без бонусов"}</small>
        {!!period() && <small>{textState.en ? "Resets Monday at 00:00 UTC" : "Новый зачёт: пн, 00:00 UTC"}</small>}
      </>}
      {model.tab === "season" && <small>{_props.view.month} · {textState.en ? "Win +3 · Draw +1" : "Победа +3 · Ничья +1"}</small>}
      {model.board === null && <small role="status">{textState.en ? "Balances unavailable" : "Балансы недоступны"}</small>}
      {model.tab === "chips" && model.board?.mine && !rows().some(row => row.id === model.board?.mine?.id) && <strong>{textState.en ? "You" : "Вы"} · № {model.board.mine.place} · {signed(model.board.mine.profit)}</strong>}
      {!rows().length && <p class="note" role="status">{favorites() ? textState.en ? "Star players in the league." : "Отметьте игроков звёздочкой в лиге." : model.tab === "chips" ? disabled() ? null : model.board === undefined ? textState.t("Загрузка…") : model.board ? textState.en ? "Play a quick hand manually." : "Сыграйте раздачу вручную за быстрым столом." : null : model.tab === "season" ? textState.en ? "No duels this season." : "В этом сезоне ещё нет дуэлей." : textState.en ? "Play a duel to get ranked." : "Сыграйте дуэль, чтобы получить место."}</p>}
      {!!rows().length && <table>
        <thead><tr><th>№</th><th>{textState.t("Игрок")}</th><th>{textState.en ? "Balance" : "Баланс"}</th><th>{heading()}</th><th /></tr></thead>
        <tbody>{<For each={rows()}>{entry => {
                const own = entry.id === _props.view.me?.id || entry.id === model.board?.mine?.id;
                const followed = () => !!_props.view.friends?.some(friend => friend.id === entry.id);
                const balance = () => entry.balance ?? model.board?.balances[entry.id];
                const value = () => balance() != null ? chips(balance()!) : model.data === undefined ? "…" : "";
                return <Show keyed when={String(entry.id)}>{_key => <tr class={own ? "mine" : ""}>
            <td data-place={entry.place}>{entry.place && entry.place <= 3 && <Icon name="medal" />}{entry.place}</td>
            <td class="player-cell">{own ? <b class="rank-person"><SeatAvatar mine slot={entry.avatar ?? 0} profile={_props.view.profiles?.[entry.id] ?? entry.profile} />{_props.view.profiles?.[entry.id]?.displayName ?? entry.profile?.displayName ?? entry.name}</b> : <button class="rank-name rank-person" aria-haspopup="dialog" onClick={() => _props.select({
                        ...entry,
                        balance: balance()
                      })}><SeatAvatar mine={false} slot={entry.avatar ?? 0} profile={_props.view.profiles?.[entry.id] ?? entry.profile} />{_props.view.profiles?.[entry.id]?.displayName ?? entry.profile?.displayName ?? entry.name}</button>}
              <span class="compact-record">{value() && <span class="chip" />} {value()}</span></td>
            <td>{value()}</td><td>{score(entry, model.tab)}</td>
            <td>{_props.view.me && !own && !entry.guest && <button class="follow" aria-label={(textState.en ? "Follow " : "Следить за ") + entry.name} aria-pressed={followed() ? "true" : "false"} onClick={() => _props.send({
                        type: "follow",
                        id: entry.id,
                        enabled: !followed()
                      })}><Icon name="star" /></button>}</td>
          </tr>}</Show>;
              }}</For>}</tbody>
      </table>}
    </div>}</Show>
  </>;
}
