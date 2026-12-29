import { createSignal } from "solid-js";
import { signed } from "@/lib/room/progress";
import { MenuDock } from "@/components/menu";
import { SeatAvatar } from "@/components/table";
import { MyAvatar } from "@/components/platform/MyAvatar";
import { Icon, Popup, RankBadge } from "@/components/arcade";
import { Counter } from "@/components/arcade/Counter";
import { ConnectionIssue } from "@/components/roomSocket";
import { DuelReview, ShareCard } from "@/components/sharing";
import { useText } from "@/components/locale";
import { division, rankProgress, type LeagueView, type LeagueMessage, type Rank } from "@/lib/room/league";
import { Players } from "./Players";
type Props = {
  view: LeagueView;
  send: (message: LeagueMessage) => void;
  online: boolean;
  error: string;
  change: number;
  dismiss: () => void;
};
export function DuelResultScreen(_props: Props) {
  const textState = useText();
  const [selected, select] = createSignal<Rank>();
  const [review, open] = createSignal(false);
  const contentView = () => {
    const {me,result,social}=_props.view;
    if (!result || !me || !social) return null;
    const won = () => result.score === 1;
    const tied = () => result.score === .5;
    const title = () => won() ? textState.t("Победа") : tied() ? textState.t("Ничья") : textState.t("Поражение");
    const reason = () => result.reason === "timeout" ? won() ? "Время соперника вышло" : "Ваше время вышло" : result.reason === "quit" ? won() ? "Соперник сдался" : "Вы сдались" : tied() ? "Поровну фишек" : "По фишкам";
    const opponent = social.recent.find(player => player.id === result.opponentId);
    const friend = () => social.contacts.some(player => player.id === result.opponentId);
    const pending = () => social.pending.some(player => player.id === result.opponentId);
    const sent = () => !!result.opponentId && social.sent.includes(result.opponentId);
    const promoted = () => result.delta > 0 && division(me.rating) !== division(me.rating - result.delta);
    const rankInfo = {
      get next() {
        return rankProgress(me.rating).next;
      },
      get floor() {
        return rankProgress(me.rating).floor;
      }
    };
    const fraction = (_rating: number) => rankInfo.next ? Math.max(0, Math.min(1, (_rating - rankInfo.floor) / (rankInfo.next - rankInfo.floor))) : 1;
    const invitations = () => social.incoming.length > 0 || !!social.outgoing;
    const effect = () => promoted() ? "promotion" : won() ? "victory" : tied() ? "tie" : "loss";
    return <main class="lab league results-page">
    {!_props.online && <ConnectionIssue />}
    <section class="frame duel-result" data-effect={effect()}>
      <nav class="duel-nav">
        <button class="small-link desktop-return" onClick={_props.dismiss}><Icon name="back" />{textState.t("Лига")}</button>
        <span>{result.friendly ? "Без Elo" : "Рейтинговая дуэль"}</span>
        <a class="small-link" href="/ranking"><Icon name="trophy" />{textState.t("Рейтинг")}</a>
      </nav>
      <div class="result-summary">
        <div class="result-head" role="status">
          <div class="result-art" aria-hidden="true">{effect() === "loss" && <Icon name="cards" />}</div>
          <h1>{result.reason==="void" ? textState.en ? "Cancelled" : "Матч отменён" : title()}</h1>
          <p>{result.reason==="void" ? textState.en ? "Both disconnected · No changes" : "Оба отключились · Без изменений" : reason()}
            {result.chipDelta!=null && <> · <span class="chip" /> {signed(result.chipDelta)}</>}</p>
        </div>
        <div class="result-seats">
          <span><MyAvatar />{textState.t("Вы")}</span>
          <strong>{result.stacks ? result.stacks.join(" : ") : "VS"}</strong>
          <button disabled={!opponent} onClick={() => select(opponent)}><span>{_props.view.rivalPortrait?.displayName ?? result.opponent}</span>
            <SeatAvatar mine={false} profile={_props.view.rivalPortrait} slot={0} /></button>
        </div>
        <div class="result-rating">
          <div><span class="division"><RankBadge rating={me.rating} />{promoted() ? "Новая лига: " : ""}{textState.t(division(me.rating))}</span>{me.place && <span>№ {me.place}</span>}</div>
          <div><strong><Counter amount={me.rating} paid={_props.change} delay={80} /> Elo</strong>
            <b>{result.friendly ? "Без изменений" : (result.delta > 0 ? "+" : "") + result.delta + " Elo"}</b></div>
          <div class="elo-track" aria-hidden="true"><i style={{
                transform: "scaleX(" + fraction(me.rating) + ")",
                "--from": fraction(me.rating - _props.change)
              }} /></div>
          <small>{rankInfo.next ? textState.t(division(rankInfo.next)) + " · осталось " + (rankInfo.next - me.rating) + " Elo" : "Высшая лига"}</small>
        </div>
      </div>
      <div class="result-actions">
        <button class="key gold" disabled={!_props.online} onClick={() => _props.send({
            type: "queue",
            name: me.name
          })}><Icon name="duel" />{textState.t(result.friendly ? "Рейтинговая дуэль" : "Новый соперник")}</button>
        {opponent && <div class="paired-actions">
          <button class="key" disabled={!_props.online || invitations() || !social.rematchReady} onClick={() => _props.send({
              type: "social",
              action: "challenge",
              id: opponent.id
            })}>
            {social.outgoing?.id === opponent.id ? "Вызов отправлен" : social.rematchReady ? "Реванш без Elo" : "Реванш недоступен"}
          </button>
          <button class="key" disabled={!_props.online} onClick={() => friend() || sent() ? select(opponent) : _props.send({
              type: "social",
              action: "request",
              id: opponent.id
            })}>
            {friend() ? "В друзьях" : sent() ? "Заявка отправлена" : pending() ? "Принять заявку" : "В друзья"}
          </button>
        </div>}
        {_props.error && <p role="alert">{_props.error}</p>}
        <Players view={_props.view} send={_props.send} selected={selected()} select={select} compact />
        <div class="paired-actions">
          <button class="small-link" disabled={!result.review} onClick={() => open(true)}><Icon name="book" />Разбор</button>
          <ShareCard title={promoted() ? textState.t("Новая лига") + ": " + textState.t(division(me.rating)) : title()} detail={result.friendly ? textState.en ? "Friendly duel" : "Дружеская дуэль" : me.rating + " Elo"} path="/league" />
        </div>
        {!invitations() && opponent?.meeting && <small>Личные встречи: {opponent.meeting.wins} : {opponent.meeting.losses}{opponent.meeting.ties > 0 && " · Ничьих: " + opponent.meeting.ties}</small>}
      </div>
      {review() && result.review && <Popup menu title="Последняя раздача" close={() => open(false)}><DuelReview review={result.review} /></Popup>}
    </section>
    <MenuDock><button class="key" onClick={_props.dismiss}><Icon name="duel" />{textState.t("Лига")}</button></MenuDock>
  </main>;
  };
  return <>{contentView()}</>;
}
