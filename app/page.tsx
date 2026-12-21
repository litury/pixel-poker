"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import { useState,useEffect } from "react";
import {readPractice,SERIES_LENGTH} from "@/lib/training";
import {ProgressStrip} from "./ProgressStrip";
import {useGame} from "@/store/game";
import { useRouter } from "next/navigation";
import { makeRoomCode } from "@/lib/room/protocol";
import { Controls, Icon, Popup } from "@/components/arcade";
import dynamic from "next/dynamic";
import {HistoryButton} from "@/components/HistoryButton";
import {MyAvatar} from "@/components/platform/MyAvatar";

const Guide=dynamic(()=>import("./Guide").then(module=>module.Guide));

export default function Lobby() {
  const router = useRouter();
  const {t,en}=useText();
  const resume=useGame(state=>state.kind==="solo" && !!state.game && !state.game.handOver);
  const [hands,setHands]=useState(0);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      setHands(readPractice().hands);
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const [code,setCode] = useState("");
  const [mode,setMode] = useState<"friends"|"rules"|null>(null);
  return <main className="lobby">
    <div aria-hidden className="night-air"><i/><i/><i/><i/><i/><i/></div>
    <nav><Link className="square" aria-label={t("Профиль")} href="/profile" prefetch={false}><MyAvatar/></Link><Controls/></nav>
    <section className="attract">
      <h1 className="logo" aria-label="Pixel Poker"/>
      <ProgressStrip/>
      <div className="lobby-menu">
        <Link className="key gold" href="/room/QUICK-PLAY"><Icon name="play"/>{en?"Quick table":"Быстрый стол"}</Link>
        <div className="menu-links lobby-secondary">
          <Link href="/solo"><Icon name="cards"/>{resume?(en?"Resume":"Продолжить")+" · "+hands%SERIES_LENGTH+"/"+SERIES_LENGTH:en?"Practice":"С ботами"}</Link>
          <Link href="/league"><Icon name="duel"/>{en?"Duel · Elo":"Дуэль · Elo"}</Link>
        </div>
        <div className="menu-links lobby-secondary">
          <Link href="/daily" prefetch={false}><Icon name="sun"/>{t("Раздача дня")}</Link>
          <button onClick={()=>setMode("friends")}><Icon name="friends"/>{t("Стол с друзьями")}</button>
        </div>
        <div className="menu-links lobby-tools"><Link href="/ranking" prefetch={false}><Icon name="trophy"/>{t("Рейтинг")}</Link><HistoryButton/><button onClick={()=>setMode("rules")}><Icon name="book"/>{t("Как играть?")}</button></div>
      </div>
    </section>
    {mode && <Popup menu title={mode==="friends"?t("Стол с друзьями"):t("Как играть?")} close={()=>setMode(null)}>
      {mode==="friends" ? <>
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
