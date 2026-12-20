"use client";
import Link from "next/link";
import {LinkDevice} from "./LinkDevice";
import {PlayStats} from "@/components/PlayStats";
import {usePlayerSummary} from "@/components/usePlayerSummary";
import {HistoryButton} from "@/components/HistoryButton";
import {MenuLoading} from "@/components/MenuLoading";
import {useEffect,useState} from "react";
import {savedName} from "@/lib/room/identity";
import {division} from "@/lib/room/league";
import {cue} from "@/components/arcade/audio";
import {Disclosure,Icon,RankBadge} from "@/components/arcade";
import {Avatar} from "@/components/cards";
import {avatarCosts,badges,newProfile,readProfile,saveProfile,readPractice,trainingTip} from "@/lib/training";

const portraitsBySlot=["Пика","Бубна","Трефа","Черва","Дама червей","Король пик"];
const levels=["6","7","8","9","10","J","Q","K","A"];
const thresholds=[0,25,50,75,100,125,160,200,300];

function TrainingLevel({xp}:{xp:number}){
  const next=thresholds.findIndex(cost=>cost>xp);
  const current=next<0?levels.length-1:Math.max(0,next-1);
  return <div className="training-level">
    <strong>{xp} XP</strong>
    <div>{levels.map((level,index)=><span key={level} aria-current={index===current?"step":undefined}
      className={index<=current?"earned":""}>{level}</span>)}</div>
    <small>{next<0?"Туз · Высший уровень":(thresholds[next]-xp)+" XP до "+levels[next]}</small>
  </div>;
}

export default function ProfilePage(){
  const [ready,setReady]=useState(false);
  const [profile,setProfile]=useState(()=>newProfile());
  const [light,setLight]=useState(0);
  const [best,record]=useState<number|null>(null);
  const [name,rename]=useState("");
  const summary=usePlayerSummary(true);
  const rating=summary?.games?summary.rating:null;
  const [portraits,showPortraits]=useState(false);
  const goals=Number(profile.today>=5)+Number(profile.todayWins>=2);
  useEffect(()=>{
    function refresh(){
      setProfile(readProfile());
      setLight(Number(document.documentElement.dataset.light)||0);
      rename(savedName());
      record(readPractice().best);
      setReady(true);
    }
    const frame=requestAnimationFrame(refresh);
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",refresh);
    window.addEventListener("pixel-training-updated",refresh);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("focus",refresh);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("pixel-training-updated",refresh);
    };
  },[]);
  function choose(avatar:number){
    const next={...readProfile(),avatar};
    if(next.xp<avatarCosts[avatar]) return;
    cue("avatar");
    setProfile(next);
    saveProfile(next);
    document.documentElement.setAttribute("data-avatar",String(next.avatar));
  }
  if(!ready) return <MenuLoading label="Профиль"/>;
  const focus=trainingTip(profile.reviews);
  return <main className="lab league profile">
    <section className="frame">
      <div className="duel-nav"><Link href="/"><Icon name="back"/>Лобби</Link><Link href="/ranking">Мой рейтинг<Icon name="arrow"/></Link></div>
      <div className="profile-id">
        <button aria-label="Выбрать персонажа" onClick={()=>{
          showPortraits(true);
          document.getElementById("portraits")?.scrollIntoView({block:"nearest"});
        }}><span className="avatar portrait"/></button>
        <div><h1>{summary?.name||name||"Игрок"}</h1><TrainingLevel xp={profile.xp}/></div>
      </div>
      {rating!=null && <Link href="/ranking" className="last-rating"><span className="division"><RankBadge rating={rating}/>{division(rating)} · {rating} Elo</span><small>После последней дуэли</small></Link>}
      <div className="training-score">
        {profile.hands?<><small>Итог тренировок · фишки</small>
        <strong>{profile.net>0?"+":""}{profile.net.toLocaleString("ru-RU")}</strong>
        <span>Раздач: {profile.hands} · Побед: {profile.wins}</span></>:<><b>Первая тренировка</b><small>Сыграйте раздачу с подсказками тренера</small></>}
      </div>
      {focus && <p>Совет тренера: {focus.text}</p>}
      <div className="paired-actions"><Link href="/solo" className="key gold">За стол</Link><HistoryButton/></div>
      <div className="profile-list">
      <PlayStats key={summary?.name}/>
      <LinkDevice/>
      <Disclosure label="Статистика" icon="chart">
        <p>{best==null?"Завершите серию из 10 раздач, чтобы увидеть рекорд.":<>Рекорд серии: <b>{best>0?"+":""}{best} фишек</b></>}</p>
        <p>Итог учитывает выигранные и проигранные фишки без пополнений.</p>
        <p>Тренировки не влияют на рейтинг. Статистику можно перенести в разделе «Связать устройства».</p>
        {focus && <p>Возможных ошибок на выбранном этапе: {focus.missed} из {focus.total}.</p>}
      </Disclosure>
      <Disclosure label="Задания дня" icon="sun" count={goals+"/2"}>
      {[[5,profile.today,"Сыграть 5 раздач"],[2,profile.todayWins,"Выиграть 2 раздачи"]].map(([goal,count,title])=>
        <div key={title}>
          <div className="flex justify-between">{title}<span>{count>=goal?<Icon name="check"/>:count+"/"+goal}</span></div>
          <progress aria-label={String(title)} max={goal} value={count}/>
        </div>)}
      <p>За задание +25 XP. За раздачу +5 XP, за победу ещё +5 XP.</p>
      <small>Новые задания в 00:00 UTC</small></Disclosure>
      <Disclosure label="Достижения" icon="medal" count={profile.earned.length+"/"+badges.length}>
      <div className="badges">{badges.map((title,index)=>{
        const earned=profile.earned.includes(index);
        const symbols=["star","chart","cards","user","medal","trophy","duel"] as const;
        return <span key={title} className={earned?"unlocked":""} aria-label={title+(earned?" получено":" закрыто")}><Icon name={symbols[index]}/>{title}</span>;
      })}</div>
      </Disclosure>
      <div id="portraits"><Disclosure label="Персонаж" icon="user" open={portraits} onToggle={()=>showPortraits(!portraits)}>
      <div className="skins portraits">{avatarCosts.map((xp,index)=>
        <button key={index} aria-label={portraitsBySlot[index]+(profile.xp<xp?", "+xp+" XP":"")} aria-pressed={profile.avatar===index} disabled={profile.xp<xp} onClick={()=>choose(index)}>
          <Avatar slot={index}/>
          <small>{profile.xp<xp?<><Icon name="lock"/>{xp} XP</>:profile.avatar===index?<Icon name="check"/>:"Выбрать"}</small>
      </button>)}</div>
      <h3>Освещение стола</h3>
      <div className="table-lights">{["Озеро","Сумерки","Полярная ночь"].map((label,index)=>{
        const locked=profile.earned.length<index;
        return <button key={label} disabled={locked} aria-pressed={light===index} onClick={()=>{
          setLight(index);
          document.documentElement.dataset.light=String(index);
          try{localStorage.setItem("pixel-light",String(index));}catch{}
          cue("avatar");
        }}><i/>{label}{locked && <small>{index===1?"1 награда":"2 награды"}</small>}</button>;
      })}</div>
      </Disclosure></div>
      </div>
    </section>
  </main>;
}
