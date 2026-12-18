"use client";
import {Disclosure,Icon,Popup,RankBadge} from "@/components/arcade";
import {Avatar} from "@/components/cards";
import {division,type LeagueMessage,type LeagueView,type Rank} from "@/lib/room/league";
import type {SocialAction} from "@/lib/room/social";

type Props={view:LeagueView;send:(message:LeagueMessage)=>void;selected?:Rank;select:(player?:Rank)=>void};

function PublicStats({player}:{player:Rank}){
  return <>
    <Avatar slot={player.avatar??0}/>
    <small>#{player.id.slice(0,6)}</small>
    <b className="division"><RankBadge rating={player.rating}/>{division(player.rating)} · {player.rating} Elo</b>
    <span>{player.wins} побед из {player.games} · {Math.round(player.wins*100/Math.max(player.games,1))}%</span>
    {!!player.form?.length && <div className="form-strip">{player.form.map((score,index)=><span key={index} data-score={score}>{score===1?"П":score===0?"ПР":"Н"}</span>)}</div>}
  </>;
}

export function Players({view,send,selected,select}:Props){
  const social=view.social;
  const own=view.me;
  if(!own || !social || view.waiting) return selected?<Popup menu title={selected.name} close={()=>select()}>
    <div className="player-card"><PublicStats player={selected}/><small>Сыграйте в Лиге, чтобы добавить друзей.</small></div>
  </Popup>:null;
  const action=(action:SocialAction,id:string)=>send({type:"social",action,id});
  const friend=(id:string)=>social.contacts.some(entry=>entry.id===id);
  const pending=(id:string)=>social.pending.some(entry=>entry.id===id);
  const recent=social.recent.find(entry=>entry.id===view.result?.opponentId);
  const meeting=social.recent.find(entry=>entry.id===selected?.id);
  const saved=view.friends?.some(entry=>entry.id===selected?.id);
  const row=(player:Rank)=>{
    const available=social.available.includes(player.id);
    return <div key={player.id} className="person">
      <button onClick={()=>select(player)}><Avatar slot={player.avatar??0}/><span>{player.name}<small>{player.rating} Elo{available?" · В лиге":""}</small></span></button>
      {pending(player.id)?<><button onClick={()=>action("request",player.id)}>Принять</button><button aria-label="Отклонить заявку" onClick={()=>action("remove",player.id)}>×</button></>:
        available && !social.hidden && !social.outgoing?<button onClick={()=>action("challenge",player.id)}>Вызвать</button>:<button aria-label="Карточка игрока" onClick={()=>select(player)}><Icon name="arrow"/></button>}
    </div>;
  }
  return <>
    {social.incoming.map(entry=><div className="challenge" key={entry.id}>
      <strong>{entry.name} зовёт на дуэль без Elo</strong>
      <button className="key mint" onClick={()=>action("accept",entry.id)}>Принять</button>
      <button className="small-link" onClick={()=>action("decline",entry.id)}>Отклонить</button>
    </div>)}
    {social.outgoing && <button className="small-link" onClick={()=>action("decline",social.outgoing!.id)}>Ждём {social.outgoing.name} · Отменить</button>}
    {recent && <div className="rivalry">
      <button onClick={()=>select(recent)}><Avatar slot={recent.avatar??0}/>Вы {recent.wins} : {recent.losses} {recent.name}</button>
      {!social.hidden && !social.outgoing && !social.incoming.length && <button onClick={()=>action("challenge",recent.id)}>Реванш без Elo</button>}
    </div>}
    <Disclosure label="Игроки" icon="friends" count={social.pending.length?"+ "+social.pending.length:String(social.contacts.length)}>
      {social.pending.length>0 && <><h3>Заявки</h3>{social.pending.map(row)}</>}
      <h3>Друзья</h3>
      {social.contacts.length?social.contacts.map(row):<p>Откройте карточку соперника после дуэли и отправьте заявку.</p>}
      <h3>Недавние соперники</h3>
      {social.recent.map(row)}
      <button className="setting" aria-pressed={social.hidden} onClick={()=>action("privacy",own.id)}>Скрыть онлайн и запретить вызовы<span className="lever"/></button>
      {social.blocked.map(entry=><button key={entry.id} className="small-link" onClick={()=>action("unblock",entry.id)}>Разблокировать · {entry.name}</button>)}
    </Disclosure>
    {selected && <Popup menu title={selected.name} close={()=>select()}>
      <div className="player-card">
        <PublicStats player={selected}/>
        {meeting && <strong>Вы {meeting.wins} : {meeting.losses} {selected.name} · Ничьи {meeting.ties}</strong>}
        {social.blocked.some(entry=>entry.id===selected.id)?<button className="key" onClick={()=>action("unblock",selected.id)}>Разблокировать</button>:<>
        <button className="key gold" onClick={()=>action(friend(selected.id) || social.sent.includes(selected.id)?"remove":"request",selected.id)}>
          {friend(selected.id)?"Удалить из друзей":pending(selected.id)?"Принять заявку":social.sent.includes(selected.id)?"Отозвать заявку":"Добавить в друзья"}
        </button>
        <button className="small-link" aria-pressed={!!saved} onClick={()=>send({type:"follow",id:selected.id,enabled:!saved})}><Icon name="star"/>{saved?"Убрать из избранного":"В избранное"}</button>
        <button className="small-link" onClick={()=>{action("block",selected.id);select();}}>Заблокировать</button>
        </>}
      </div>
    </Popup>}
  </>;
}
