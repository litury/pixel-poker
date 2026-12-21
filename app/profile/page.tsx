"use client";
import Link from "next/link";
import {MenuDock} from "@/components/MenuDock";
import {LinkDevice} from "./LinkDevice";
import {gamePlatform} from "@/lib/platform";
import {Plus} from "./Plus";
import {TableIdentity} from "@/components/platform/TableIdentity";
import {MyAvatar} from "@/components/platform/MyAvatar";
import {selectPortrait,usePortrait,usePortraitSlot} from "@/components/platform/portrait";
import {PlayStats} from "@/components/PlayStats";
import {usePlayerSummary} from "@/components/usePlayerSummary";
import {requestProgress} from "@/components/useProgress";
import {HistoryButton} from "@/components/HistoryButton";
import {MenuLoading} from "@/components/MenuLoading";
import {useEffect,useState} from "react";
import {savedName} from "@/lib/room/identity";
import {BalanceStrip} from "../ProgressStrip";
import {cue} from "@/components/arcade/audio";
import {Disclosure,Icon,useArcade} from "@/components/arcade";
import {useText} from "@/components/locale";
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
  const {options,toggle}=useArcade();
  const {en,t}=useText();
  const [ready,setReady]=useState(false);
  const [profile,setProfile]=useState(()=>newProfile());
  const [light,setLight]=useState(0);
  const [best,record]=useState<number|null>(null);
  const [name,rename]=useState("");
  const summary=usePlayerSummary();
  const [visibility,setVisibility]=useState<"idle"|"saving"|"error">("idle");
  async function togglePrivacy(){
    setVisibility("saving");
    try{
      await requestProgress({privateProfile:!summary?.privateProfile});
      setVisibility("idle");
    }catch{setVisibility("error");}
    window.dispatchEvent(new Event("pixel-progress-changed"));
  }
  const [portraits,showPortraits]=useState(false);
  const portrait=usePortrait();
  const slot=usePortraitSlot();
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
    let midnight:ReturnType<typeof setTimeout>;
    function scheduleRefresh(){
      midnight=setTimeout(()=>{refresh();scheduleRefresh();},86400000-Date.now()%86400000+100);
    }
    scheduleRefresh();
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",refresh);
    window.addEventListener("pixel-training-updated",refresh);
    return ()=>{
      cancelAnimationFrame(frame);
      clearTimeout(midnight);
      window.removeEventListener("focus",refresh);
      window.removeEventListener("storage",refresh);
      window.removeEventListener("pixel-training-updated",refresh);
    };
  },[]);
  function choose(avatar:number){
    const next={...readProfile(),avatar};
    if(next.xp<avatarCosts[avatar] && avatar!==slot) return;
    cue("avatar");
    setProfile(next);
    saveProfile(next);
    selectPortrait(portrait?.account,true,avatar);
    showPortraits(false);
  }
  if(!ready) return <MenuLoading label="Профиль"/>;
  const focus=trainingTip(profile.reviews);
  return <main className="lab league profile">
    <section className="frame">
      <div className="duel-nav desktop-return"><Link href="/"><Icon name="back"/>Лобби</Link><Link href="/ranking">Мой рейтинг<Icon name="arrow"/></Link></div>
      <div className="profile-id">
        <button aria-label={en?"Choose avatar":"Выбрать аватар"} aria-expanded={portraits} aria-controls="portraits"
          onClick={()=>showPortraits(!portraits)}><MyAvatar/><svg className="portrait-edit" aria-hidden viewBox="0 0 16 16" fill="currentColor"><path d="M2 10h2V8h2V6h2V4h2v2h2v2h-2v2H8v2H6v2H2zM11 3V1h2v2h2v2h-2v1h-1V4h-1z"/></svg></button>
        <div><h1>{summary?.name||name||"Игрок"}</h1><TrainingLevel xp={profile.xp}/></div>
      </div>
      <div id="portraits" hidden={!portraits}>
        {portraits && <div className="skins portrait-options">
          {portrait && <button aria-label={portrait.label} aria-pressed={!portrait.manual} onClick={()=>{
            selectPortrait(portrait.account,false);
            showPortraits(false);
            cue("avatar");
          }}><MyAvatar preview/><small>{portrait.label}</small></button>}
          {avatarCosts.map((xp,index)=>(profile.xp>=xp || slot===index) && <button key={index}
            aria-label={en?["Spade","Diamond","Club","Heart","Queen of hearts","King of spades"][index]:portraitsBySlot[index]}
            aria-pressed={(!portrait || portrait.manual) && slot===index} onClick={()=>choose(index)}>
            <Avatar slot={index}/>
          </button>)}
        </div>}
        {avatarCosts.some(cost=>cost>profile.xp) && <small>{en?"Next avatar: ":"Следующий аватар: "}{avatarCosts.find(cost=>cost>profile.xp)} XP</small>}
      </div>
      <BalanceStrip progress={summary}/>
      {focus && <p>Совет тренера: {focus.text}</p>}
      <div className="paired-actions"><Link href="/solo" className="key gold">С ботами</Link><HistoryButton/></div>
      <div className="profile-list">
      {gamePlatform()!=="yandex" && <Plus/>}
      <TableIdentity/>
      <PlayStats key={summary?.name}/>
      {gamePlatform()!=="yandex" && <LinkDevice/>}
      <Disclosure label="Тренировки" icon="chart">
      <div className="training-score">
        {profile.hands?<><small>Итог тренировок · фишки</small>
        <strong>{profile.net>0?"+":""}{profile.net.toLocaleString("ru-RU")}</strong>
        <span>Раздач: {profile.hands} · Побед: {profile.wins}</span></>:<><b>Первая тренировка</b><small>Сыграйте раздачу с подсказками тренера</small></>}
      </div>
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
      <p>{goals===2?"Оба задания выполнены · +50 XP":"За задание +25 XP · Сегодня +"+goals*25+" XP за задания"}</p>
      <p>Только тренировки вручную. За раздачу +5 XP, за победу ещё +5 XP.</p>
      {goals<2 && <Link className="small-link" href="/solo"><Icon name="cards"/>За тренировочный стол</Link>}
      <small>Новые задания в 00:00 UTC</small></Disclosure>
      <Disclosure label="Достижения" icon="medal" count={profile.earned.length+"/"+badges.length}>
      <div className="badges">{badges.map((title,index)=>{
        const earned=profile.earned.includes(index);
        const symbols=["star","chart","cards","user","medal","trophy","duel"] as const;
        return <span key={title} className={earned?"unlocked":""} aria-label={title+(earned?" получено":" закрыто")}><Icon name={symbols[index]}/>{title}</span>;
      })}</div>
      </Disclosure>
      <Disclosure label={en?"Table lighting":"Освещение стола"} icon="sun">
      <div className="table-lights">{["Озеро","Сумерки","Полярная ночь"].map((label,index)=>{
        const locked=profile.earned.length<index;
        return <button key={label} disabled={locked} aria-pressed={light===index} onClick={()=>{
          setLight(index);
          document.documentElement.dataset.light=String(index);
          try{localStorage.setItem("pixel-light",String(index));}catch{}
          cue("avatar");
        }}><i/>{label}{locked && <small>{index===1?"1 награда":"2 награды"}</small>}</button>;
      })}</div>
      </Disclosure>
      <Disclosure label={t("Приватность")} icon="lock">
        <p>{en?"Daily counters exclude names, cards and IDs. Online stats are saved to your account without cards.":"В общих счётчиках нет имён, карт и ID. Статистика онлайн-игр хранится в аккаунте без карт."}</p>
        {summary?.premium && gamePlatform()!=="yandex" && <button className="setting" disabled={visibility==="saving"} aria-pressed={!!summary?.privateProfile} onClick={togglePrivacy}>
          <span>{en?"Hide from rankings":"Скрыть из рейтингов"}</span><span className="lever" aria-hidden/>
        </button>}
        {visibility==="error" && <p role="alert">{en?"Could not save setting":"Не удалось сохранить настройку"}</p>}
        <p>{summary?.privateProfile
          ?en?"Hidden from rankings. Players at your table still see you.":"Профиль скрыт из рейтингов. За столом вас по-прежнему видно."
          :en?"Your nickname, balance and manual profit are public. Style appears after 50 manual hands in one mode.":"Ник, баланс и прибыль за ручную игру открыты. Стиль появится после 50 ручных раздач в одном режиме."}</p>
        <button className="setting" disabled={navigator.doNotTrack==="1" && !options.analytics} aria-pressed={options.analytics} onClick={()=>toggle("analytics")}>
          {t("Статистика возвращений")}<span className="lever" aria-hidden/>
        </button>
        <p>{en?"A random ID links visits, game events and time to first move. Turning this off removes the ID, not past data.":"Случайный ID связывает визиты, игровые события и время до первого хода. Отключение удаляет ID с устройства, но не прошлые данные."}</p>
        {navigator.doNotTrack==="1" && <p>{en?"Do Not Track is on.":"Включён Do Not Track."}</p>}
      </Disclosure>
      </div>
    </section>
    <MenuDock><Link className="key" href="/ranking"><Icon name="trophy"/>Рейтинг</Link></MenuDock>
  </main>;
}
