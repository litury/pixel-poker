"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import {useState,useSyncExternalStore} from "react";
import {ConnectionIssue} from "@/components/roomSocket";
import {playerToken,saveName,savedName} from "@/lib/room/identity";
import {division,levels,rankProgress,ROUNDS} from "@/lib/room/league";
import {Players} from "./Players";
import {DuelResultScreen} from "./DuelResultScreen";
import {MenuLoading} from "@/components/MenuLoading";
import {TableScreen} from "@/components/table";
import {Disclosure,Icon,RankBadge,Segments} from "@/components/arcade";
import {useLocationHash} from "@/components/useLocationHash";

import {useLeague} from "./useLeague";

const subscribe=()=>()=>{};
const categories=["top","season","friends"] as const;
export default function LeaguePage({ranking=false,practice=false}:{ranking?:boolean;practice?:boolean}) {
  const token=useSyncExternalStore(subscribe,playerToken,()=>null);
  return token?<League token={token} ranking={ranking} practice={practice}/>:<MenuLoading label={ranking?"Рейтинг":practice?"Дружеская дуэль":"Лига"}/>;
}

function League({token,ranking,practice}:{token:string;ranking:boolean;practice:boolean}) {
  const {t,en}=useText();
  const {change,dismissed,dismiss,played,view,selected,selectPlayer,online,error,warn,send,inMatch}=useLeague(token);
  const friends=useLocationHash()==="friends";
  const [name,rename]=useState(savedName);
  const [index,select]=useState(0);
  const tab=categories[index];
  if(inMatch) return <>
    <TableScreen league={{friendly:view?.friendly,rating:view!.me!.rating,rounds:ROUNDS,exit:()=>send({type:"leave"})}} connected={online}/>
    {view?.table?.game?.handNumber===1 && <div className="duel-intro" role="status">
      <span>{view.me?.name}</span><Icon name="duel"/>
      <span>{view.table.seats.find(seat=>seat && seat.seatId!==view.table?.mySeatId)?.name}</span>
    </div>}
    {error && <span className="notice">{error}</span>}
  </>;
  if(!view) return <><MenuLoading label={ranking?"Рейтинг":practice?"Дружеская дуэль":"Лига"}/><ConnectionIssue/></>;
  const me=view.me;
  const unranked=view.waiting?view.friendly:practice;
  if(!ranking && !dismissed && !friends && !view.waiting && view.result && me && view.social && (view.result.friendly===practice || played)){
    return <DuelResultScreen view={view} send={send} online={online} error={error} change={change} dismiss={()=>{dismiss(true);warn("");}}/>;
  }
  const rows=view?.[tab]??[];
  const {next,floor}=rankProgress(me?.rating??1000);
  return <main className="lab league">
    {!online && <ConnectionIssue/>}
    <section className="frame">
      <div className="duel-nav">
        <Link className="small-link" href="/"><Icon name="back"/>{t("Лобби")}</Link>
        <span role="status" className={online && view?"connected":""}><Icon name="signal"/>{online && view ? t("В сети:")+" "+view.online : t("Подключение…")}</span>
      </div>
      {ranking?<h1>{view.testLeague?(en?"Test rankings":"Тестовый рейтинг"):t("Рейтинг игроков")}</h1>:<div className="duel-heading"><h1>{unranked?(t("Дружеская дуэль")):t("Рейтинговая дуэль")}</h1>
        <div className="duel-rules"><span><Icon name="cards"/>{ROUNDS} {t("раздач")}</span><span><Icon name="clock"/>{t("30 с на ход")}</span><span><Icon name="duel"/>{t("1 на 1")}</span></div></div>}
      {!ranking && <p className="note">{t(unranked?"AI-тренер и автоход · Без Elo":"AI-тренер · Без автохода · За Elo")}</p>}
      {(!unranked || ranking) && <div className="rank-strip">
        <div>{t("Ваш рейтинг")}<strong>{me?.rating??1000} <small>Elo</small></strong></div>
        <div>{t("Лига")}<b className="division"><RankBadge rating={me?.rating??1000}/>{t(division(me?.rating??1000))}</b></div>
        {me?.place && <div>{t("Место")}<b>№ {me.place}</b></div>}
      </div>}
      {!unranked && !!me?.games && next && <div className="rank-progress">
        <span>{division(next)} · осталось {next-me.rating} Elo</span>
        <progress aria-label={"До лиги "+division(next)} max={next-floor} value={Math.max(0,me.rating-floor)}/>
      </div>}
      {ranking?null:view?.waiting ? <>
        <p role="status" className="searching"><Icon name="duel"/>{!online?"Восстанавливаем связь…":view.online<=1?"Ждём второго игрока…":"Ищем соперника…"}</p>
        <button className="key" disabled={!online} onClick={()=>send({type:"cancelQueue"})}>{t("Отменить поиск")}</button>
      </> : <form className="join" onSubmit={event=>{
        event.preventDefault();
        if(!name.trim() || !online || !view) return;
        saveName(name.trim());
        send({type:"queue",name:name.trim(),practice});
      }}>
        <input aria-label={practice?"Ваше имя":"Имя в рейтинге"} placeholder={t(practice?"Ваше имя":"Имя в рейтинге")} value={name} onChange={event=>rename(event.target.value)} maxLength={16}/>
        <button className="key gold" disabled={!online || !view || !name.trim()}><Icon name="duel"/>{t("Найти соперника")}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {!me && friends && <p className="note">После первой дуэли можно добавить соперника в друзья.</p>}
      {view && <Players key={String(friends)} view={view} send={send} selected={selected} select={selectPlayer}/>}
      {!ranking && !view?.waiting && <Link className="small-link" href="/ranking"><Icon name="trophy"/>{t("Таблица лидеров")}</Link>}
      {!ranking && <Disclosure label="Как выиграть дуэль?" icon="info">
        <p>На старте у каждого 200 фишек. Заберите все фишки соперника или наберите больше к концу шестой раздачи. При равном счёте будет ничья.</p>
        <p><b>На ход 30 секунд.</b> Если время вышло или вы сдались, вы проиграли дуэль.</p>
        <p>Пропала связь? Вернитесь за 45 секунд.</p>
      </Disclosure>}
      {ranking && <>
      {view.testLeague && <small className="note">{en?"Includes browser tests. Separate from live rankings.":"Здесь есть матчи автотестов. На основной рейтинг они не влияют."}</small>}
      <Segments labels={[t("Топ-50"),t("Сезон"),t("Избранное")]} label="Рейтинг" index={index} select={select}/>
      <div key={tab} className="rank-rows menu-enter">
      {tab==="season" && <small>{view.month} · {en?"Win +3 · Draw +1 · Elo carries over":"Победа +3 · Ничья +1 · Elo сохраняется"}</small>}
      {view && !rows.length && <p className="note">{tab==="friends"?me?"Отметьте звёздочкой игроков из топа.":"Сначала сыграйте дуэль, затем отметьте игроков в топе.":tab==="season"?"В этом сезоне ещё нет дуэлей.":"Сыграйте первую дуэль, чтобы получить место."}</p>}
      {rows.length>0 && <table>
        <thead><tr><th>№</th><th>{t("Игрок")}</th><th>{tab==="season"?(en?"Points":"Очки"):(en?"Wins / games":"Побед / игр")}</th><th>Elo</th><th/></tr></thead>
        <tbody>{rows.map(entry=>{
          const followed=!!view?.friends?.some(friend=>friend.id===entry.id);
          return <tr key={entry.id} className={entry.id===me?.id?"mine":""}>
            <td data-place={entry.place}>{entry.place && entry.place<=3 && <Icon name="medal"/>}{entry.place}</td><td>{me?.id!==entry.id?<button className="rank-name" aria-haspopup="dialog" onClick={()=>selectPlayer(entry)}>{entry.name}</button>:entry.name} <small>#{entry.id.slice(0,4)}</small>
              <span className="compact-record">{tab==="season"?(en?"Points: ":"Очки: ")+entry.points:(en?"Wins: ":"Побед: ")+entry.wins+"/"+entry.games}</span></td>
            <td>{tab==="season"?entry.points:entry.wins+"/"+entry.games}</td><td>{entry.rating}</td>
            <td>{me && me.id!==entry.id && <button className="follow" aria-label={"Следить за "+entry.name} aria-pressed={followed}
              onClick={()=>send({type:"follow",id:entry.id,enabled:!followed})}><Icon name="star"/></button>}</td>
          </tr>;
        })}</tbody>
      </table>}
      </div>
      <Link className="small-link" href="/league"><Icon name="duel"/>{t("К дуэли")}</Link>
      <Disclosure label="Как меняется рейтинг?" icon="info">
        <p>Вы начинаете с 1000 Elo. Чем сильнее соперник, тем больше очков даёт победа.</p>
        <p>Тренировки и дружеские дуэли не влияют на рейтинг.</p>
        <dl className="tiers">{[1000,...levels].map(points=><div key={points}><dt className="division"><RankBadge rating={points}/>{division(points)}</dt><dd>{points===1000?"до 1030":points} Elo</dd></div>)}</dl>
      </Disclosure>
      </>}
    </section>
  </main>;
}
