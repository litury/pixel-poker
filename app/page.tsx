"use client";
import {useText} from "@/components/locale";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { makeRoomCode } from "@/lib/room/protocol";
import { Controls, Icon, Popup } from "@/components/arcade";
import {Guide} from "./Guide";
import {HistoryButton} from "@/components/HistoryButton";

export default function Lobby() {
  const router = useRouter();
  const {t}=useText();
  const [code,setCode] = useState("");
  const [mode,setMode] = useState<"friends"|"rules"|null>(null);
  return <main className="lobby">
    <div aria-hidden className="night-air"><i/><i/><i/><i/><i/><i/></div>
    <nav><Link className="square" aria-label="Профиль" href="/profile"><span className="avatar portrait"/></Link><Controls/></nav>
    <section className="attract">
      <h1 className="logo" aria-label="Pixel Poker"/>
      <div className="subtitle">{t("Техасский холдем")}</div>
      <div className="lobby-menu">
        <Link href="/solo" className="key gold"><Icon name="play"/>{t("Играть с AI-тренером")}</Link>
        <Link href="/league" className="key mint"><Icon name="duel"/>{t("Дуэль онлайн")}</Link>
        <div className="menu-links lobby-secondary">
          <Link href="/daily"><Icon name="sun"/>{t("Раздача дня")}</Link>
          <button onClick={()=>setMode("friends")}><Icon name="friends"/>{t("Стол с друзьями")}</button>
        </div>
        <div className="menu-links lobby-tools"><Link href="/ranking"><Icon name="trophy"/>{t("Рейтинг")}</Link><HistoryButton/><button onClick={()=>setMode("rules")}><Icon name="book"/>{t("Как играть?")}</button></div>
      </div>
    </section>
    {mode && <Popup menu title={mode==="friends"?t("Стол с друзьями"):t("Как играть?")} close={()=>setMode(null)}>
      {mode==="friends" ? <>
        <button className="key mint" onClick={()=>router.push("/room/"+makeRoomCode())}>{t("Создать стол")}</button>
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
