"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import {useCallback,useEffect,useState,useSyncExternalStore} from "react";
import {ConnectionIssue,useRoomSocket} from "@/components/roomSocket";
import {playerToken,saveName,savedName} from "@/lib/room/identity";
import {division,LEAGUE,ROUNDS,type LeagueMessage,type LeagueView,type Rank} from "@/lib/room/league";
import {Players} from "./Players";
import {ShareCard} from "@/components/ShareCard";
import {DuelReview} from "@/components/DuelReview";
import {readProfile} from "@/lib/training";
import {useGame} from "@/store/game";
import {TableScreen} from "@/components/table";
import {Disclosure,Icon,RankBadge,Segments,useArcade} from "@/components/arcade";
import {Counter} from "@/components/arcade/Counter";
import {Crown} from "@/components/cards";
import {track} from "@/lib/analytics";
import {cue,setScene} from "@/components/arcade/audio";

const subscribe=()=>()=>{};
const categories=["top","season","friends"] as const;
const levels=[1030,1120,1250,1400];
export default function LeaguePage({ranking=false}:{ranking?:boolean}) {
  const token=useSyncExternalStore(subscribe,playerToken,()=>null);
  return token?<League token={token} ranking={ranking}/>:null;
}

function League({token,ranking}:{token:string;ranking:boolean}) {
  const {options}=useArcade();
  const {t,en}=useText();
  const [change,setChange]=useState(0);
  const [view,update]=useState<LeagueView>();
  const [selected,selectPlayer]=useState<Rank>();
  const [name,rename]=useState(savedName);
  const [online,connect]=useState(false);
  const [error,warn]=useState("");
  const [index,select]=useState(0);
  const tab=categories[index];
  const transmit=useRoomSocket({
    room:LEAGUE,token,
    onOpen:()=>connect(true),onClose:()=>connect(false),
    onMessage(event) {
      const data=JSON.parse(event.data);
      if(data.type==="error") return warn(data.message);
      if(data.type!=="league") return;
      if(!view || data.me?.games!==view.me?.games || data.me?.rating!==view.me?.rating){
        try {
          if(data.me?.games) localStorage.setItem("pixel-last-elo",String(data.me.rating));
          else localStorage.removeItem("pixel-last-elo");
        } catch {}
      }
      if(data.table && !view?.table){
        selectPlayer(undefined);
        setChange(0);
        track("duel");
        cue("match");
      }
      if(data.result && view?.table){
        if(options.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) setChange(data.result.delta);
        track("duel_end");
        const promoted=data.me.rating>view.me!.rating && division(data.me.rating)!==division(view.me!.rating);
        cue(promoted?"promotion":data.result.score===1?"duelWin":data.result.score===0?"loss":"split");
      }
      if(data.table) useGame.getState().applyRoomView(data.table);
      update(data);
    }
  });
  const send=useCallback((message:LeagueMessage)=>{
    if(message.type==="queue") track("queue");
    warn("");
    transmit(JSON.stringify(message.type==="queue"?{...message,avatar:readProfile().avatar}:message));
  },[transmit]);
  const inMatch=!!view?.table;
  useEffect(()=>{setScene(inMatch?"duel":"menu")},[inMatch]);
  useEffect(()=>{
    useGame.getState().enterRoom(message=>{
      const {game}=useGame.getState();
      if(message.type==="act" && game) send({...message,hand:game.handNumber,step:game.history.length});
      if(message.type==="react") send(message);
    });
  },[send]);
  if(inMatch) return <>
    <TableScreen league={{friendly:view?.friendly,rating:view!.me!.rating,rounds:ROUNDS,exit:()=>send({type:"leave"})}} connected={online}/>
    {view?.table?.game?.handNumber===1 && <div className="duel-intro" role="status">{view.me?.name}<Icon name="duel"/>{view.table.seats.find(seat=>seat && seat.seatId!==view.table?.mySeatId)?.name}</div>}
    {error && <span className="notice">{error}</span>}
  </>;
  const result=view?.result;
  const me=view?.me;
  const rows=view?.[tab]??[];
  const next=me && levels.find(level=>level>me.rating);
  const floor=next?levels[levels.indexOf(next)-1]??1000:1000;
  return <main className="lab league">
    {(!online || !view) && <ConnectionIssue/>}
    <section className="frame">
      <div className="duel-nav">
        <Link className="small-link" href="/"><Icon name="back"/>{t("Лобби")}</Link>
        <span role="status" className={online && view?"connected":""}><Icon name="signal"/>{online && view ? t("В сети:")+" "+view.online : t("Подключение…")}</span>
      </div>
      {ranking?<h1>{t("Рейтинг игроков")}</h1>:result && !view?.waiting ? <div className={"verdict "+(result.score===1?"won":result.score===0?"lost":"")} role="status">
        {result.score===1 && <Crown/>}
        <h1>{result.score===1?"Победа":result.score===0?"Поражение":"Ничья"}</h1>
        <b>{result.friendly?"Без изменения Elo":(result.delta>0?"+":"")+result.delta+" Elo"}</b>
        <p>{result.reason==="timeout"?(result.score===1?result.opponent+" не успел сделать ход":"Ваше время вышло"):result.reason==="quit"?(result.score===1?result.opponent+" сдался":"Вы сдались"):result.stacks?"Вы  "+result.stacks.join(" : ")+"  "+result.opponent:"Против "+result.opponent}</p>
      </div> : <div className="duel-heading"><h1>{t("Дуэль 1 на 1")}</h1>
        <div className="duel-rules"><span><Icon name="cards"/>{ROUNDS} {en?"hands":"раздач"}</span><span><Icon name="clock"/>{en?"30s per turn":"30 с на ход"}</span><span><Icon name="lock"/>{t("Без подсказок")}</span></div></div>}
      <div className="rank-strip">
        <div>{t("Ваш рейтинг")}<strong>{view?<Counter key={me?.rating} amount={me?.rating??1000} paid={change} delay={180}/>:"—"} <small>Elo</small></strong></div>
        <div>{t("Лига")}<b className="division">{view?<><RankBadge rating={me?.rating??1000}/>{t(division(me?.rating??1000))}</>:"—"}</b></div>
        {me?.place && <div>{t("Место")}<b>№ {me.place}</b></div>}
      </div>
      {!!me?.games && next && <div className="rank-progress">
        <span>{division(next)} через {next-me.rating} Elo</span>
        <progress aria-label={"До лиги "+division(next)} max={next-floor} value={Math.max(0,me.rating-floor)}/>
      </div>}
      {ranking?null:view?.waiting ? <>
        <p role="status" className="searching"><Icon name="duel"/>{!online?"Восстанавливаем связь…":view.online<=1?"Ждём второго игрока…":"Ищем соперника…"}</p>
        <button className="key" disabled={!online} onClick={()=>send({type:"cancelQueue"})}>{t("Отменить поиск")}</button>
      </> : result && me ? <button className="key gold" disabled={!online} onClick={()=>send({type:"queue",name:me.name})}>{t("Ещё дуэль")}</button> : <form className="join" onSubmit={event=>{
        event.preventDefault();
        if(!name.trim() || !online || !view) return;
        saveName(name.trim());
        send({type:"queue",name:name.trim()});
      }}>
        <input aria-label="Имя в рейтинге" placeholder={t("Имя в рейтинге")} value={name} onChange={event=>rename(event.target.value)} maxLength={16}/>
        <button className="key gold" disabled={!online || !view || !name.trim()}><Icon name="duel"/>{t("Найти соперника")}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {view && <Players view={view} send={send} selected={selected} select={selectPlayer}/>}
      {!ranking && result && !view?.waiting && <>
        {result.review && <Disclosure label="Последняя раздача" icon="book"><DuelReview review={result.review}/></Disclosure>}
        <ShareCard title={result.score===1?"Победа":result.score===0?"Дуэль":"Ничья"} detail={result.friendly?"Дружеская встреча":me?.rating+" Elo"} path="/league"/>
      </>}
      {!ranking && !view?.waiting && <Link className="small-link" href="/ranking"><Icon name="trophy"/>{t("Таблица лидеров")}</Link>}
      {!ranking && <Disclosure label="Как выиграть дуэль?" icon="info">
        <p>У каждого по 200 фишек. Заберите все или закончите шестую раздачу с бо́льшим стеком. Равные стеки — ничья.</p>
        <p>Сдача или пропуск хода — поражение. При обрыве связи вернитесь в течение 45 секунд.</p>
      </Disclosure>}
      {ranking && <>
      <Segments labels={[en?"Top 50":"Топ-50",t("Сезон"),t("Избранное")]} label="Рейтинг" index={index} select={select}/>
      <div key={tab} className="rank-rows menu-enter">
      {tab==="season" && <small>{view?.month} · Победа +3, ничья +1. Elo не сбрасывается.</small>}
      {view && !rows.length && <p className="note">{tab==="friends"?me?"Отметьте звёздочкой игроков из топа.":"Сначала сыграйте дуэль, затем отметьте игроков в топе.":tab==="season"?"В этом сезоне ещё нет дуэлей.":"Сыграйте первую дуэль, чтобы получить место."}</p>}
      {rows.length>0 && <table>
        <thead><tr><th>№</th><th>Игрок</th><th>{tab==="season"?"Очки":"Побед / игр"}</th><th>Elo</th><th/></tr></thead>
        <tbody>{rows.map(entry=>{
          const followed=!!view?.friends?.some(friend=>friend.id===entry.id);
          return <tr key={entry.id} className={entry.id===me?.id?"mine":""}>
            <td data-place={entry.place}>{entry.place && entry.place<=3 && <Icon name="medal"/>}{entry.place}</td><td>{me?.id!==entry.id?<button onClick={()=>selectPlayer(entry)}>{entry.name}</button>:entry.name} <small>#{entry.id.slice(0,4)}</small>
              <span className="compact-record">{tab==="season"?"Очки: "+entry.points:"Побед: "+entry.wins+" из "+entry.games}</span></td>
            <td>{tab==="season"?entry.points:entry.wins+"/"+entry.games}</td><td>{entry.rating}</td>
            <td>{me && me.id!==entry.id && <button className="follow" aria-label={"Следить за "+entry.name} aria-pressed={followed}
              onClick={()=>send({type:"follow",id:entry.id,enabled:!followed})}><Icon name="star"/></button>}</td>
          </tr>;
        })}</tbody>
      </table>}
      </div>
      <Link className="small-link" href="/league"><Icon name="duel"/>{t("К дуэли")}</Link>
      <Disclosure label="Как меняется рейтинг?" icon="info">
        <p>Старт: 1000 Elo. Сильнее соперник, больше очков за победу. Связать устройства можно в профиле.</p>
        <dl className="tiers">{[1000,1030,1120,1250,1400].map(points=><div key={points}><dt className="division"><RankBadge rating={points}/>{division(points)}</dt><dd>{points===1000?"до 1030":points} Elo</dd></div>)}</dl>
      </Disclosure>
      </>}
    </section>
  </main>;
}
