import { playersMessages } from "./playersMessages";
import { useText } from "@/components/locale";
import { For } from "solid-js";
import { createSignal, Show } from "solid-js";
import { Disclosure, Icon, Popup, RankBadge } from "@/components/arcade";
import { SeatAvatar } from "@/components/table";
import type { TableProfile } from "@/lib/room/protocol";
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
  profile?: TableProfile;
}) {
  const textState = useText();
  const copy = () => textState.messages(playersMessages);
  return <>
    <div class="player-summary">
    <SeatAvatar mine={false} profile={_props.profile} slot={_props.player.avatar ?? 0} />
    <div>
    <small>#{_props.player.id.slice(0, 6)}</small>
    {!_props.player.guest && <b class="division"><RankBadge rating={_props.player.rating} />{textState.t(division(_props.player.rating))} · {_props.player.rating} Elo</b>}
    {_props.player.games > 0 && <span>{copy().wins} {_props.player.wins} {copy().of} {_props.player.games}{_props.player.games >= 10 && " · " + Math.round(_props.player.wins * 100 / _props.player.games) + "%"}</span>}
    {_props.player.balance != null && <span><span class="chip" /> {chips(_props.player.balance)}{_props.player.profit != null && copy().profit + signed(_props.player.profit)}</span>}
    </div></div>
    <Show keyed when={String(_props.player.id)}>{_key => <PublicStyle id={_props.player.id} />}</Show>
    {!!_props.player.form?.length && <><small>{copy().recent}</small><div class="form-strip">{<For each={_props.player.form}>{score => <span data-score={score}>{score === 1 ? copy().win : score === 0 ? copy().loss : copy().draw}</span>}</For>}</div></>}
  </>;
}
function BlockButton(_props: {
  block: () => void;
}) {
  const textState = useText();
  const copy = () => textState.messages(playersMessages);
  const [confirm, ask] = createSignal(false);
  return <button class="small-link block-player" onBlur={() => ask(false)} onClick={() => confirm() ? _props.block() : ask(true)}>
    {confirm() ? copy().confirm : copy().block}
  </button>;
}
export function Players(_props: Props & {
  compact?: boolean;
}) {
  const textState = useText();
  const copy = () => textState.messages(playersMessages);
  const [opened] = createSignal((() => typeof window !== "undefined" && location.hash === "#friends")());
  const contentView = () => {
    const {
      social,
      me: own
    } = _props.view;
    const selected = _props.selected;
    const profile = (_player: Rank) => _props.view.profiles?.[_player.id] ?? _player.profile;
    const name = (_player: Rank) => profile(_player)?.displayName ?? _player.name;
    const avatar = (_player: Rank) => <SeatAvatar mine={false} profile={profile(_player)} slot={_player.avatar ?? 0} />;
    if (!own || !social || _props.view.waiting || selected?.guest) return selected ? <Popup menu title={name(selected)} close={() => _props.select()}>
    <div class="player-card"><PublicStats player={selected} profile={profile(selected)} />{!selected.guest && <small>{copy().unlock}</small>}</div>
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
      const available = () => social.available.includes(_player.id);
      return <Show keyed when={String(_player.id)}>{_key => <div class="person">
      <button onClick={() => _props.select(_player)}>{avatar(_player)}<span>{name(_player)}<small>{_player.rating} Elo{available() ? copy().status : ""}</small></span></button>
      {pending(_player.id) ? <><button onClick={() => action("request", _player.id)}>{copy().accept}</button><button aria-label={copy().declineRequest} onClick={() => action("remove", _player.id)}>×</button></> : available() && !social.outgoing && !social.incoming.length ? <button onClick={() => action("challenge", _player.id)}>{copy().challenge}</button> : <button aria-label={copy().card} onClick={() => _props.select(_player)}><Icon name="arrow" /></button>}
    </div>}</Show>;
    };
    return <>
    {<For each={social.incoming}>{entry => <div class="challenge">
      <strong>{name(entry)} {copy().invites}</strong>
      <div class="paired-actions">
        <button class="key mint" onClick={() => action("accept", entry.id)}>{copy().accept}</button>
        <button class="small-link" onClick={() => action("decline", entry.id)}>{copy().decline}</button>
      </div>
    </div>}</For>}
    {social.outgoing && <button class="small-link" onClick={() => action("decline", social.outgoing!.id)}>{copy().waiting} {name(social.outgoing)} · {copy().cancel}</button>}
    {!(_props.compact ?? false) && recent && <div class="rivalry">
      <button onClick={() => _props.select(recent)}>{avatar(recent)}{recent.meeting && <>{copy().you} {recent.meeting.wins} : {recent.meeting.losses} </>}{name(recent)}</button>
      {social.rematchReady && !social.outgoing && !social.incoming.length && <button onClick={() => action("challenge", recent.id)}>{copy().rematch}</button>}
    </div>}
    {!(_props.compact ?? false) && <Disclosure label={copy().friends} icon="friends" initial={opened() || !!social.pending.length} count={social.pending.length ? copy().requestsCount + social.pending.length : social.contacts.length ? copy().online + social.available.length : undefined}>
      {social.pending.length > 0 && <><h3>{copy().requests}</h3>{social.pending.map(row)}</>}
      {social.contacts.length ? social.contacts.map(row) : <p>{copy().addHint}</p>}
      {!!social.recent.length && <><h3>{copy().opponents}</h3>{social.recent.map(row)}</>}
      {<For each={social.blocked}>{entry => <button class="small-link" onClick={() => action("unblock", entry.id)}>{copy().unblock} · {entry.name}</button>}</For>}
    </Disclosure>}
    {selected && <Popup menu title={name(selected)} close={() => _props.select()}>
      <div class="player-card">
        <PublicStats player={selected} profile={profile(selected)} />
        {friend(selected.id) && <small>{social.available.includes(selected.id) ? copy().available : copy().offline}</small>}
        {meeting && <strong>{copy().score} {meeting.wins} : {meeting.losses}{meeting.ties > 0 && <> · {copy().ties} {meeting.ties}</>}</strong>}
        {social.available.includes(selected.id) && !social.outgoing && !social.incoming.length && <button class="key mint" onClick={() => {
            action("challenge", selected.id);
            _props.select();
          }}>{copy().invite}</button>}
        {social.blocked.some(entry => entry.id === selected.id) ? <button class="key" onClick={() => action("unblock", selected.id)}>{copy().unblock}</button> : <>
        <button class="key gold" onClick={() => action(friend(selected.id) || social.sent.includes(selected.id) ? "remove" : "request", selected.id)}>
          {friend(selected.id) ? copy().remove : pending(selected.id) ? copy().approve : social.sent.includes(selected.id) ? copy().withdraw : copy().add}
        </button>
        <div class="paired-actions">
          <button class="small-link" aria-label={saved() ? copy().removeFavorite : copy().favorite} aria-pressed={!!saved() ? "true" : "false"} onClick={() => _props.send({
                type: "follow",
                id: selected.id,
                enabled: !saved()
              })}><Icon name="star" />{saved() ? copy().saved : copy().favorite}</button>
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
