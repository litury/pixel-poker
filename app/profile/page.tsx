"use client";
import Link from "next/link";
import {LinkDevice} from "./LinkDevice";
import {HistoryButton} from "@/components/HistoryButton";
import {MenuLoading} from "@/components/MenuLoading";
import {useEffect,useState} from "react";
import {savedName} from "@/lib/room/identity";
import {division} from "@/lib/room/league";
import {cue} from "@/components/arcade/audio";
import {Disclosure,Icon,RankBadge} from "@/components/arcade";
import {avatarCosts,badges,newProfile,readProfile,saveProfile,readPractice,trainingTip} from "@/lib/training";

export default function ProfilePage(){
  const [ready,setReady]=useState(false);
  const [profile,setProfile]=useState(()=>newProfile());
  const [light,setLight]=useState(0);
  const [best,record]=useState<number|null>(null);
  const [name,rename]=useState("");
  const [rating,setRating]=useState<number|null>(null);
  const [portraits,showPortraits]=useState(false);
  const goals=Number(profile.today>=5)+Number(profile.todayWins>=2);
  useEffect(()=>{
    function refresh(){
      setProfile(readProfile());
      setLight(Number(document.documentElement.dataset.light)||0);
      rename(savedName());
      try {
        const saved=localStorage.getItem("pixel-last-elo");
        setRating(saved && Number.isSafeInteger(Number(saved))?Number(saved):null);
      } catch {}
      record(readPractice().best);
      setReady(true);
    }
    const frame=requestAnimationFrame(refresh);
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",refresh);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("focus",refresh);
      window.removeEventListener("storage",refresh);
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
        <div><h1>{name||"Игрок"}</h1><strong>{profile.xp} XP</strong></div>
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
      <LinkDevice/>
      <Disclosure label="Статистика" icon="chart">
        <p>{best==null?"Завершите серию из 10 раздач, чтобы увидеть рекорд.":<>Рекорд серии: <b>{best>0?"+":""}{best} фишек</b></>}</p>
        <p>Итог учитывает выигранные и проигранные фишки без пополнений.</p>
        <p>Тренировки хранятся в этом браузере и не влияют на рейтинг.</p>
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
        <button key={index} aria-label={"Аватар "+(index+1)} aria-pressed={profile.avatar===index} disabled={profile.xp<xp} onClick={()=>choose(index)}>
          <span className="avatar" style={{backgroundPosition:(index%3)*50+"% "+Math.floor(index/3)*100+"%"}}/>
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
