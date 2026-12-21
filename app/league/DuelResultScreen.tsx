"use client";
import Link from "next/link";
import {MenuDock} from "@/components/MenuDock";
import {useState} from "react";
import {SeatAvatar} from "@/components/table";
import {MyAvatar} from "@/components/platform/MyAvatar";
import {Icon,Popup,RankBadge} from "@/components/arcade";
import {Counter} from "@/components/arcade/Counter";
import {ConnectionIssue} from "@/components/roomSocket";
import {DuelReview} from "@/components/DuelReview";
import {ShareCard} from "@/components/ShareCard";
import {useText} from "@/components/locale";
import {division,rankProgress,type LeagueView,type LeagueMessage,type Rank} from "@/lib/room/league";
import {Players} from "./Players";

type Props={
  view:LeagueView;
  send:(message:LeagueMessage)=>void;
  online:boolean;
  error:string;
  change:number;
  dismiss:()=>void;
};

export function DuelResultScreen({view,send,online,error,change,dismiss}:Props){
  const {t}=useText();
  const [selected,select]=useState<Rank>();
  const [review,open]=useState(false);
  const {me,result,social}=view;
  if(!result || !me || !social) return null;
  const won=result.score===1;
  const tied=result.score===.5;
  const title=won?t("Победа"):tied?t("Ничья"):t("Поражение");
  const reason=result.reason==="timeout"?(won?"Время соперника вышло":"Ваше время вышло"):
    result.reason==="quit"?(won?"Соперник сдался":"Вы сдались"):tied?"Поровну фишек":"По фишкам";
  const opponent=social.recent.find(player=>player.id===result.opponentId);
  const friend=social.contacts.some(player=>player.id===result.opponentId);
  const pending=social.pending.some(player=>player.id===result.opponentId);
  const sent=!!result.opponentId && social.sent.includes(result.opponentId);
  const promoted=result.delta>0 && division(me.rating)!==division(me.rating-result.delta);
  const {next,floor}=rankProgress(me.rating);
  const fraction=(rating:number)=>next?Math.max(0,Math.min(1,(rating-floor)/(next-floor))):1;
  const invitations=social.incoming.length>0 || !!social.outgoing;
  const effect=promoted?"promotion":won?"victory":tied?"tie":"loss";
  return <main className="lab league results-page">
    {!online && <ConnectionIssue/>}
    <section className="frame duel-result" data-effect={effect}>
      <nav className="duel-nav">
        <button className="small-link desktop-return" onClick={dismiss}><Icon name="back"/>{t("Лига")}</button>
        <span>{result.friendly?"Без Elo":"Рейтинговая дуэль"}</span>
        <Link className="small-link" href="/ranking"><Icon name="trophy"/>{t("Рейтинг")}</Link>
      </nav>
      <div className="result-summary">
        <div className="result-head" role="status">
          <div className="result-art" aria-hidden>{effect==="loss" && <Icon name="cards"/>}</div>
          <h1>{title}</h1>
          <p>{reason}</p>
        </div>
        <div className="result-seats">
          <span><MyAvatar/>{t("Вы")}</span>
          <strong>{result.stacks?result.stacks.join(" : "):"VS"}</strong>
          <button disabled={!opponent} onClick={()=>select(opponent)}><span>{result.opponent}</span>
            <SeatAvatar mine={false} crew={false} profile={view.rivalPortrait} slot={view.rivalPortrait?.avatar??opponent?.avatar??0}/></button>
        </div>
        <div className="result-rating">
          <div><span className="division"><RankBadge rating={me.rating}/>{promoted?"Новая лига: ":""}{t(division(me.rating))}</span>{me.place && <span>№ {me.place}</span>}</div>
          <div><strong><Counter amount={me.rating} paid={change} delay={80}/> Elo</strong>
            <b>{result.friendly?"Без изменений":(result.delta>0?"+":"")+result.delta+" Elo"}</b></div>
          <div className="elo-track" aria-hidden><i style={{transform:"scaleX("+fraction(me.rating)+")","--from":fraction(me.rating-change)} as React.CSSProperties}/></div>
          <small>{next?t(division(next))+" · осталось "+(next-me.rating)+" Elo":"Высшая лига"}</small>
        </div>
      </div>
      <div className="result-actions">
        <button className="key gold" disabled={!online} onClick={()=>send({type:"queue",name:me.name})}><Icon name="duel"/>{t(result.friendly?"Рейтинговая дуэль":"Новый соперник")}</button>
        {opponent && <div className="paired-actions">
          <button className="key" disabled={!online || invitations || !social.rematchReady} onClick={()=>send({type:"social",action:"challenge",id:opponent.id})}>
            {social.outgoing?.id===opponent.id?"Вызов отправлен":social.rematchReady?"Реванш без Elo":"Реванш недоступен"}
          </button>
          <button className="key" disabled={!online} onClick={()=>friend || sent?select(opponent):send({type:"social",action:"request",id:opponent.id})}>
            {friend?"В друзьях":sent?"Заявка отправлена":pending?"Принять заявку":"В друзья"}
          </button>
        </div>}
        {error && <p role="alert">{error}</p>}
        <Players view={view} send={send} selected={selected} select={select} compact/>
        <div className="paired-actions">
          <button className="small-link" disabled={!result.review} onClick={()=>open(true)}><Icon name="book"/>Разбор</button>
          <ShareCard title={title} detail={result.friendly?"Дуэль с тренером":me.rating+" Elo"} path={result.friendly?"/":"/league"}/>
        </div>
        {!invitations && opponent?.meeting && <small>Личные встречи: {opponent.meeting.wins} : {opponent.meeting.losses}{opponent.meeting.ties>0 && " · Ничьих: "+opponent.meeting.ties}</small>}
      </div>
      {review && result.review && <Popup menu title="Последняя раздача" close={()=>open(false)}><DuelReview review={result.review}/></Popup>}
    </section>
    <MenuDock><button className="key" onClick={dismiss}><Icon name="duel"/>{t("Лига")}</button></MenuDock>
  </main>;
}
