"use client";
import {Disclosure,Icon,Popup,RankBadge} from "@/components/arcade";
import {Avatar} from "@/components/cards";
import {chips,signed} from "@/lib/room/progress";
import {PublicStyle} from "@/components/PlayStats";
import {division,type LeagueMessage,type LeagueView,type Rank} from "@/lib/room/league";
import type {SocialAction} from "@/lib/room/social";
import {useState} from "react";

type Props={view:LeagueView;send:(message:LeagueMessage)=>void;selected?:Rank;select:(player?:Rank)=>void};

function PublicStats({player}:{player:Rank}){
  return <>
    <div className="player-summary">
    <Avatar slot={player.avatar??0}/>
    <div>
    <small>#{player.id.slice(0,6)}</small>
    {!player.guest && <b className="division"><RankBadge rating={player.rating}/>{division(player.rating)} · {player.rating} Elo</b>}
    {player.games>0 && <span>Побед: {player.wins} из {player.games}{player.games>=10 && " · "+Math.round(player.wins*100/player.games)+"%"}</span>}
    {player.balance!=null && <span><span className="chip"/> {chips(player.balance)}{player.profit!=null && " · Прибыль "+signed(player.profit)}</span>}
    </div></div>
    <PublicStyle key={player.id} id={player.id}/>
    {!!player.form?.length && <><small>Последние дуэли</small><div className="form-strip">{player.form.map((score,index)=><span key={index} data-score={score}>{score===1?"П":score===0?"ПР":"Н"}</span>)}</div></>}
  </>;
}

function BlockButton({block}:{block:()=>void}){
  const [confirm,ask]=useState(false);
  return <button className="small-link block-player" onBlur={()=>ask(false)} onClick={()=>confirm?block():ask(true)}>
    {confirm?"Да, заблокировать":"Заблокировать"}
  </button>;
}

export function Players({view,send,selected,select,compact=false}:Props & {compact?:boolean}){
  const social=view.social;
  const [opened]=useState(()=>typeof window!=="undefined" && location.hash==="#friends");
  const own=view.me;
  if(!own || !social || view.waiting || selected?.guest) return selected?<Popup menu title={selected.name} close={()=>select()}>
    <div className="player-card"><PublicStats player={selected}/>{!selected.guest && <small>Сыграйте в Лиге, чтобы добавить друзей.</small>}</div>
  </Popup>:null;
  const action=(action:SocialAction,id:string)=>send({type:"social",action,id});
  const friend=(id:string)=>social.contacts.some(entry=>entry.id===id);
  const pending=(id:string)=>social.pending.some(entry=>entry.id===id);
  const recent=social.recent.find(entry=>entry.id===view.result?.opponentId);
  const meeting=social.recent.find(entry=>entry.id===selected?.id)?.meeting;
  const saved=view.friends?.some(entry=>entry.id===selected?.id);
  const row=(player:Rank)=>{
    const available=social.available.includes(player.id);
    return <div key={player.id} className="person">
      <button onClick={()=>select(player)}><Avatar slot={player.avatar??0}/><span>{player.name}<small>{player.rating} Elo{available?" · В лиге":""}</small></span></button>
      {pending(player.id)?<><button onClick={()=>action("request",player.id)}>Принять</button><button aria-label="Отклонить заявку" onClick={()=>action("remove",player.id)}>×</button></>:
        available && !social.hidden && !social.outgoing && !social.incoming.length?<button onClick={()=>action("challenge",player.id)}>Вызвать</button>:<button aria-label="Карточка игрока" onClick={()=>select(player)}><Icon name="arrow"/></button>}
    </div>;
  }
  return <>
    {social.incoming.map(entry=><div className="challenge" key={entry.id}>
      <strong>{entry.name} зовёт на дуэль без Elo</strong>
      <div className="paired-actions">
        <button className="key mint" onClick={()=>action("accept",entry.id)}>Принять</button>
        <button className="small-link" onClick={()=>action("decline",entry.id)}>Отклонить</button>
      </div>
    </div>)}
    {social.outgoing && <button className="small-link" onClick={()=>action("decline",social.outgoing!.id)}>Ждём {social.outgoing.name} · Отменить</button>}
    {!compact && recent && <div className="rivalry">
      <button onClick={()=>select(recent)}><Avatar slot={recent.avatar??0}/>{recent.meeting && <>Вы {recent.meeting.wins} : {recent.meeting.losses} </>}{recent.name}</button>
      {social.rematchReady && !social.outgoing && !social.incoming.length && <button onClick={()=>action("challenge",recent.id)}>Реванш без Elo</button>}
    </div>}
    {!compact && <Disclosure label="Друзья" icon="friends" initial={opened || !!social.pending.length} count={social.pending.length?"Заявки: "+social.pending.length:social.contacts.length?"В сети: "+social.available.length:undefined}>
      {social.pending.length>0 && <><h3>Заявки</h3>{social.pending.map(row)}</>}
      {social.contacts.length?social.contacts.map(row):<p>Откройте карточку соперника после дуэли и отправьте заявку.</p>}
      {!!social.recent.length && <><h3>Недавние соперники</h3>{social.recent.map(row)}</>}
      <button className="setting" aria-pressed={social.hidden} onClick={()=>action("privacy",own.id)}><span>Не беспокоить<small>Скрыть онлайн и отключить вызовы и заявки</small></span><span className="lever"/></button>
      {social.blocked.map(entry=><button key={entry.id} className="small-link" onClick={()=>action("unblock",entry.id)}>Разблокировать · {entry.name}</button>)}
    </Disclosure>}
    {selected && <Popup menu title={selected.name} close={()=>select()}>
      <div className="player-card">
        <PublicStats player={selected}/>
        {friend(selected.id) && <small>{social.available.includes(selected.id)?"В лиге":"Сейчас недоступен"}</small>}
        {meeting && <strong>Личный счёт: {meeting.wins} : {meeting.losses}{meeting.ties>0 && <> · Ничьих: {meeting.ties}</>}</strong>}
        {social.available.includes(selected.id) && !social.hidden && !social.outgoing && !social.incoming.length &&
          <button className="key mint" onClick={()=>{action("challenge",selected.id);select()}}>Вызвать без Elo</button>}
        {social.blocked.some(entry=>entry.id===selected.id)?<button className="key" onClick={()=>action("unblock",selected.id)}>Разблокировать</button>:<>
        <button className="key gold" onClick={()=>action(friend(selected.id) || social.sent.includes(selected.id)?"remove":"request",selected.id)}>
          {friend(selected.id)?"Удалить из друзей":pending(selected.id)?"Принять заявку":social.sent.includes(selected.id)?"Отозвать заявку":"Добавить в друзья"}
        </button>
        <div className="paired-actions">
          <button className="small-link" aria-label={saved?"Убрать из избранного":"В избранное"} aria-pressed={!!saved} onClick={()=>send({type:"follow",id:selected.id,enabled:!saved})}><Icon name="star"/>{saved?"В избранном":"В избранное"}</button>
          <BlockButton key={selected.id} block={()=>{action("block",selected.id);select();}}/>
        </div>
        </>}
      </div>
    </Popup>}
  </>;
}
