"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import {useState,useSyncExternalStore} from "react";
import {ConnectionIssue} from "@/components/roomSocket";
import {playerToken,saveName,savedName} from "@/lib/room/identity";
import {division,levels,rankProgress,ROUNDS} from "@/lib/room/league";
import {DUEL_SECONDS} from "@/lib/room/protocol";
import {Leaderboard} from "./Leaderboard";
import {Players} from "./Players";
import {DuelResultScreen} from "./DuelResultScreen";
import {MenuLoading} from "@/components/MenuLoading";
import {TableScreen} from "@/components/table";
import {Disclosure,Icon,Popup,RankBadge} from "@/components/arcade";
import {MenuDock} from "@/components/MenuDock";
import {useLocationHash} from "@/components/useLocationHash";

import {useLeague} from "./useLeague";
import {TableIdentity} from "@/components/platform/TableIdentity";
import {MyAvatar} from "@/components/platform/MyAvatar";

const subscribe=()=>()=>{};

export default function LeaguePage({ranking=false}:{ranking?:boolean}) {
  const token=useSyncExternalStore(subscribe,playerToken,()=>null);
  if(!token) return <MenuLoading label={ranking?"Рейтинг":"Лига"}/>;
  const screen=<League token={token} ranking={ranking}/>;
  return <TableIdentity>{screen}</TableIdentity>;
}

function League({token,ranking}:{token:string;ranking:boolean}) {
  const {t,en}=useText();
  const {change,dismissed,dismiss,played,view,selected,selectPlayer,online,error,warn,send,inMatch}=useLeague(token);
  const friends=useLocationHash()==="friends";
  const [name,rename]=useState(savedName);
  const [rules,setRules]=useState(false);
  if(inMatch) return <>
    <TableScreen league={{friendly:view?.friendly,rating:view!.me!.rating,rounds:ROUNDS,exit:()=>send({type:"leave"})}} connected={online}/>
    {view?.table?.game?.handNumber===1 && <div className="duel-intro" role="status">
      <span>{view.me?.name}</span><Icon name="duel"/>
      <span>{view.table.seats.find(seat=>seat && seat.seatId!==view.table?.mySeatId)?.name}</span>
    </div>}
    {error && <span className="notice">{error}</span>}
  </>;
  if(!view) return <><MenuLoading label={ranking?"Рейтинг":"Лига"}/><ConnectionIssue/></>;
  const me=view.me;
  if(!ranking && !dismissed && !friends && !view.waiting && view.result && me && view.social && (!view.result.friendly || played)){
    return <DuelResultScreen view={view} send={send} online={online} error={error} change={change} dismiss={()=>{dismiss(true);warn("");}}/>;
  }
  const {next,floor}=rankProgress(me?.rating??1000);
  const status=<span role="status" className={online?"connected":""}><Icon name="signal"/>{online?t("В сети:")+" "+view.online:t("Подключение…")}</span>;
  const rulesTitle=en?"How ratings work":"Как меняется рейтинг?";
  return <main className={"lab league"+(ranking?" ranking-page":"")}>
    {!online && <ConnectionIssue/>}
    <section className="frame">
      <div className="duel-nav">
        <Link className="small-link desktop-return" href="/"><Icon name="back"/>{t("Лобби")}</Link>
        {!ranking && status}
      </div>
      {ranking?<div className="rank-heading">
        <h1>{view.testLeague?(en?"Test rankings":"Тестовый рейтинг"):t("Рейтинг")}</h1>
        {status}
        <button className="square" aria-label={rulesTitle} aria-haspopup="dialog" onClick={()=>setRules(true)}><Icon name="info"/></button>
      </div>:<div className="duel-heading"><h1>{t("Рейтинговая дуэль")}</h1>
        <div className="duel-rules"><span><Icon name="cards"/>{ROUNDS} {t("раздач")}</span><span><Icon name="clock"/>{DUEL_SECONDS}{en?"s per turn":" с на ход"}</span><span><Icon name="duel"/>{t("1 на 1")}</span></div></div>}
      {!ranking && <p className="note">{en?"Autoplay counts toward Elo":"Автоход тоже влияет на Elo"}</p>}
      <div className="rank-overview" aria-label={t("Ваш рейтинг")} role="group">
        <MyAvatar/>
        <span className="division"><RankBadge rating={me?.rating??1000}/>{t(division(me?.rating??1000))}</span>
        <strong>{me?.rating??1000} Elo</strong>
        {me?.place && <span>№ {me.place}</span>}
      </div>
      {!!me?.games && next && <div className="rank-progress">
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
        send({type:"queue",name:name.trim()});
      }}>
        <input aria-label={t("Имя в рейтинге")} placeholder={t("Имя в рейтинге")} value={name} onChange={event=>rename(event.target.value)} maxLength={16}/>
        <button className="key gold" disabled={!online || !view || !name.trim()}><Icon name="duel"/>{t("Найти соперника")}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {!me && friends && <p className="note">После первой дуэли можно добавить соперника в друзья.</p>}
      {view && <Players key={String(friends)} view={view} send={send} selected={selected} select={selectPlayer}/>}
      {!ranking && !view?.waiting && <Link className="small-link desktop-return" href="/ranking"><Icon name="trophy"/>{t("Таблица лидеров")}</Link>}
      {!ranking && <Disclosure label="Как выиграть дуэль?" icon="info">
        <p>На старте у каждого 200 фишек. Заберите все фишки соперника или наберите больше к концу шестой раздачи. При равном счёте будет ничья.</p>
        <p>{en?"First timeout: auto-check or fold. Two missed turns in a row or surrender lose the duel.":"Первый пропуск: авточек или пас. Два пропуска подряд или сдача означают поражение."}</p>
        <p>Пропала связь? Вернитесь за 45 секунд.</p>
      </Disclosure>}
      {ranking && <>
      {view.testLeague && <small className="note">{en?"Includes browser tests. Separate from live rankings.":"Здесь есть матчи автотестов. На основной рейтинг они не влияют."}</small>}
      <Leaderboard view={view} send={send} select={selectPlayer}/>
      <Link className="small-link desktop-return" href="/league"><Icon name="duel"/>{t("К дуэли")}</Link>
      {rules && <Popup menu title={rulesTitle} close={()=>setRules(false)}>
        <p>{en?"Chips: manual quick table profit, excluding bonuses. Season: 3 points per win, 1 per draw.":"Фишки: прибыль за быстрым столом без бонусов и автохода. Сезон: 3 очка за победу, 1 за ничью."}</p>
        <p>{en?"Start at 1000 Elo. Beating stronger players earns more points.":"Вы начинаете с 1000 Elo. Чем сильнее соперник, тем больше очков даёт победа."}</p>
        <p>{en?"Autoplay counts toward Elo. Practice, private challenges and rematches do not.":"Автоход влияет на Elo. Тренировки, личные вызовы и реванши не меняют рейтинг."}</p>
        <dl className="tiers">{[1000,...levels].map(points=><div key={points}><dt className="division"><RankBadge rating={points}/>{t(division(points))}</dt><dd>{points===1000?(en?"Below 1030":"до 1030"):points} Elo</dd></div>)}</dl>
      </Popup>}
      </>}
    </section>
    <MenuDock>
      {ranking?<Link className="key gold" href="/league"><Icon name="duel"/>{t("К дуэли")}</Link>:
        !view.waiting && <Link className="key" href="/ranking"><Icon name="trophy"/>{t("Рейтинг")}</Link>}
    </MenuDock>
  </main>;
}
