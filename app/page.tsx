"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import { useState,useEffect } from "react";
import {readProfile,readPractice,SERIES_LENGTH} from "@/lib/training";
import {savedName} from "@/lib/room/identity";
import {useGame} from "@/store/game";
import { useRouter } from "next/navigation";
import { makeRoomCode } from "@/lib/room/protocol";
import { Controls, Icon, Popup } from "@/components/arcade";
import dynamic from "next/dynamic";
import {HistoryButton} from "@/components/HistoryButton";

const Guide=dynamic(()=>import("./Guide").then(module=>module.Guide));

export default function Lobby() {
  const router = useRouter();
  const {t,en}=useText();
  const resume=useGame(state=>state.kind==="solo" && !!state.game && !state.game.handOver);
  const [player,setPlayer]=useState({name:"",xp:0,hands:0,rating:""});
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      const profile=readProfile();
      let rating="";
      try{rating=localStorage.getItem("pixel-last-elo")??"";}catch{}
      setPlayer({name:savedName(),xp:profile.xp,hands:readPractice().hands,rating});
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const [code,setCode] = useState("");
  const [mode,setMode] = useState<"friends"|"rules"|"online"|null>(null);
  return <main className="lobby">
    <div aria-hidden className="night-air"><i/><i/><i/><i/><i/><i/></div>
    <nav><Link className="square" aria-label={t("Профиль")} href="/profile" prefetch={false}><span className="avatar portrait"/></Link><Controls/></nav>
    <section className="attract">
      <h1 className="logo" aria-label="Pixel Poker"/>
      <div className="subtitle">{player.xp || player.rating?<Link href="/profile" prefetch={false}>{player.name.slice(0,10) || t("Профиль")} · {player.xp} XP{player.rating?" · "+player.rating+" Elo":""}</Link>:t("Техасский холдем")}</div>
      <div className="lobby-menu">
        <Link href="/solo" className="key gold"><Icon name="play"/>{resume?(en?"Continue":"Продолжить")+" · "+player.hands%SERIES_LENGTH+"/"+SERIES_LENGTH:t("Играть с AI-тренером")}</Link>
        <button className="key mint" onClick={()=>setMode("online")}><Icon name="duel"/>{en?"Play online":"Играть онлайн"}</button>
        <div className="menu-links lobby-secondary">
          <Link href="/daily" prefetch={false}><Icon name="sun"/>{t("Раздача дня")}</Link>
          <button onClick={()=>setMode("friends")}><Icon name="friends"/>{t("Стол с друзьями")}</button>
        </div>
        <div className="menu-links lobby-tools"><Link href="/ranking" prefetch={false}><Icon name="trophy"/>{t("Рейтинг")}</Link><HistoryButton/><button onClick={()=>setMode("rules")}><Icon name="book"/>{t("Как играть?")}</button></div>
      </div>
    </section>
    {mode && <Popup menu title={mode==="online"?en?"Play online":"Играть онлайн":mode==="friends"?t("Стол с друзьями"):t("Как играть?")} close={()=>setMode(null)}>
      {mode==="online"?<div className="online-options">
        <Link href="/room/QUICK-PLAY"><Icon name="cards"/><span>{en?"Quick table":"Быстрый стол"}<small>{en?"6 seats · Bots · AI coach":"6 мест · Боты · Тренер"}</small></span><Icon name="arrow"/></Link>
        <Link href="/duel"><Icon name="duel"/><span>{en?"Coached duel":"Дуэль с тренером"}<small>{en?"1 on 1 · Unranked":"1 на 1 · Без Elo"}</small></span><Icon name="arrow"/></Link>
        <Link href="/league"><Icon name="trophy"/><span>{en?"Ranked duel":"Рейтинговая дуэль"}<small>{en?"1 on 1 · No hints":"1 на 1 · Без подсказок"}</small></span><Icon name="arrow"/></Link>
        <button onClick={()=>setMode("friends")}><Icon name="friends"/><span>{t("Стол с друзьями")}<small>{en?"Create or enter code":"Создать или войти по коду"}</small></span><Icon name="arrow"/></button>
      </div>:mode==="friends" ? <>
        <button className="key mint" onClick={()=>router.push("/room/"+makeRoomCode())}>{t("Создать стол")}</button>
        <Link className="small-link" href="/league#friends"><Icon name="friends"/>{en?"Friends and requests":"Друзья и заявки"}</Link>
        <form className="join" onSubmit={event=>{event.preventDefault(); if(code.length===5) router.push("/room/"+code);}}>
          <label htmlFor="code">{t("Или введите код комнаты")}</label>
          <div className="code-slots">
            <input id="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={event=>setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5))}/>
            {Array.from({length:5},(_,index)=><span key={index} aria-hidden className={index===code.length?"cursor-slot":""}>{code[index]}</span>)}
          </div>
          <button className="key gold" disabled={code.length!==5}>{t("Войти")}</button>
        </form>
      </> : <Guide/>}
    </Popup>}
  </main>;
}
