import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { Disclosure, Icon, Popup, RankBadge } from "@/components/arcade";
import { Avatar } from "@/components/cards";
import { chips, signed } from "@/lib/room/progress";
import { PublicStyle } from "@/components/progress";
import { Feedback } from "@/components/progress/Feedback";
import { division, type LeagueMessage, type LeagueView, type Rank } from "@/lib/room/league";
import type { SocialAction } from "@/lib/room/social";
type Props = {
  view: LeagueView;
  send: (message: LeagueMessage) => void;
  selected?: Rank;
  select: (player?: Rank) => void;
};
function PublicStats(_props: {
  player: Rank;
}) {
  return <>
    <div class="player-summary">
    <Avatar slot={_props.player.avatar ?? 0} />
    <div>
    <small>#{_props.player.id.slice(0, 6)}</small>
    {!_props.player.guest && <b class="division"><RankBadge rating={_props.player.rating} />{division(_props.player.rating)} · {_props.player.rating} Elo</b>}
    {_props.player.games > 0 && <span>Побед: {_props.player.wins} из {_props.player.games}{_props.player.games >= 10 && " · " + Math.round(_props.player.wins * 100 / _props.player.games) + "%"}</span>}
    {_props.player.balance != null && <span><span class="chip" /> {chips(_props.player.balance)}{_props.player.profit != null && " · Прибыль " + signed(_props.player.profit)}</span>}
    </div></div>
    <Show keyed when={String(_props.player.id)}>{_key => <PublicStyle id={_props.player.id} />}</Show>
    {!!_props.player.form?.length && <><small>Последние дуэли</small><div class="form-strip">{<For each={_props.player.form}>{score => <span data-score={score}>{score === 1 ? "П" : score === 0 ? "ПР" : "Н"}</span>}</For>}</div></>}
  </>;
}
function BlockButton(_props: {
  block: () => void;
}) {
  const [confirm, ask] = createSignal(false);
  return <button class="small-link block-player" onBlur={() => ask(false)} onClick={() => confirm() ? _props.block() : ask(true)}>
    {confirm() ? "Да, заблокировать" : "Заблокировать"}
  </button>;
}
export function Players(_props: Props & {
  compact?: boolean;
}) {
  const [opened] = createSignal((() => typeof window !== "undefined" && location.hash === "#friends")());
  const contentView = () => {
    const {
      social,
      me: own
    } = _props.view;
    const selected = _props.selected;
    if (!own || !social || _props.view.waiting || selected?.guest) return selected ? <Popup menu title={selected.name} close={() => _props.select()}>
    <div class="player-card"><PublicStats player={selected} />{!selected.guest && <small>Сыграйте в Лиге, чтобы добавить друзей.</small>}</div>
  </Popup> : null;
    const action = (_action: SocialAction, _id: string) => _props.send({
      type: "social",
      action: _action,
      id: _id
    });
    const friend = (_id: string) => social.contacts.some(entry => entry.id === _id);
    const pending = (_id: string) => social.pending.some(entry => entry.id === _id);
    const recent = social.recent.find(entry => entry.id === _props.view.result?.opponentId);
    const meeting = social.recent.find(entry => entry.id === selected?.id)?.meeting;
    const saved = () => _props.view.friends?.some(entry => entry.id === selected?.id);
    const row = (_player: Rank) => {
      const available = social.available.includes(_player.id);
      return <Show keyed when={String(_player.id)}>{_key => <div class="person">
      <button onClick={() => _props.select(_player)}><Avatar slot={_player.avatar ?? 0} /><span>{_player.name}<small>{_player.rating} Elo{available ? " · В лиге" : ""}</small></span></button>
      {pending(_player.id) ? <><button onClick={() => action("request", _player.id)}>Принять</button><button aria-label="Отклонить заявку" onClick={() => action("remove", _player.id)}>×</button></> : available && !social.hidden && !social.outgoing && !social.incoming.length ? <button onClick={() => action("challenge", _player.id)}>Вызвать</button> : <button aria-label="Карточка игрока" onClick={() => _props.select(_player)}><Icon name="arrow" /></button>}
    </div>}</Show>;
    };
    return <>
    {<For each={social.incoming}>{entry => <div class="challenge">
      <strong>{entry.name} зовёт на дуэль без Elo</strong>
      <div class="paired-actions">
        <button class="key mint" onClick={() => action("accept", entry.id)}>Принять</button>
        <button class="small-link" onClick={() => action("decline", entry.id)}>Отклонить</button>
      </div>
    </div>}</For>}
    {social.outgoing && <button class="small-link" onClick={() => action("decline", social.outgoing!.id)}>Ждём {social.outgoing.name} · Отменить</button>}
    {!(_props.compact ?? false) && recent && <div class="rivalry">
      <button onClick={() => _props.select(recent)}><Avatar slot={recent.avatar ?? 0} />{recent.meeting && <>Вы {recent.meeting.wins} : {recent.meeting.losses} </>}{recent.name}</button>
      {social.rematchReady && !social.outgoing && !social.incoming.length && <button onClick={() => action("challenge", recent.id)}>Реванш без Elo</button>}
    </div>}
    {!(_props.compact ?? false) && <Disclosure label="Друзья" icon="friends" initial={opened() || !!social.pending.length} count={social.pending.length ? "Заявки: " + social.pending.length : social.contacts.length ? "В сети: " + social.available.length : undefined}>
      {social.pending.length > 0 && <><h3>Заявки</h3>{social.pending.map(row)}</>}
      {social.contacts.length ? social.contacts.map(row) : <p>Откройте карточку соперника после дуэли и отправьте заявку.</p>}
      {!!social.recent.length && <><h3>Недавние соперники</h3>{social.recent.map(row)}</>}
      <button class="setting" aria-pressed={social.hidden} onClick={() => action("privacy", own.id)}><span>Не беспокоить<small>Скрыть онлайн и отключить вызовы и заявки</small></span><span class="lever" /></button>
      {<For each={social.blocked}>{entry => <button class="small-link" onClick={() => action("unblock", entry.id)}>Разблокировать · {entry.name}</button>}</For>}
    </Disclosure>}
    {selected && <Popup menu title={selected.name} close={() => _props.select()}>
      <div class="player-card">
        <PublicStats player={selected} />
        {friend(selected.id) && <small>{social.available.includes(selected.id) ? "В лиге" : "Сейчас недоступен"}</small>}
        {meeting && <strong>Личный счёт: {meeting.wins} : {meeting.losses}{meeting.ties > 0 && <> · Ничьих: {meeting.ties}</>}</strong>}
        {social.available.includes(selected.id) && !social.hidden && !social.outgoing && !social.incoming.length && <button class="key mint" onClick={() => {
            action("challenge", selected.id);
            _props.select();
          }}>Вызвать без Elo</button>}
        {social.blocked.some(entry => entry.id === selected.id) ? <button class="key" onClick={() => action("unblock", selected.id)}>Разблокировать</button> : <>
        <button class="key gold" onClick={() => action(friend(selected.id) || social.sent.includes(selected.id) ? "remove" : "request", selected.id)}>
          {friend(selected.id) ? "Удалить из друзей" : pending(selected.id) ? "Принять заявку" : social.sent.includes(selected.id) ? "Отозвать заявку" : "Добавить в друзья"}
        </button>
        <div class="paired-actions">
          <button class="small-link" aria-label={saved() ? "Убрать из избранного" : "В избранное"} aria-pressed={!!saved()} onClick={() => _props.send({
                type: "follow",
                id: selected.id,
                enabled: !saved()
              })}><Icon name="star" />{saved() ? "В избранном" : "В избранное"}</button>
          <Show keyed when={String(selected.id)}>{_key => <BlockButton block={() => {
                  action("block", selected.id);
                  _props.select();
                }} />}</Show>
        </div>
        </>}
        <Show keyed when={selected.id}>{target=><Feedback target={target}/>}</Show>
      </div>
    </Popup>}
  </>;
  };
  return <>{contentView()}</>;
}
