"use client";
import {useState} from "react";
import Link from "next/link";
import {savedName,saveName} from "@/lib/room/identity";
import {type ClientMessage} from "@/lib/room/protocol";
import {useGame} from "@/store/game";
import {count} from "@/lib/analytics";
import {invitation,shareVKRoom} from "@/components/platform";
import {copyLink,shareLink} from "@/components/share";
import {Disclosure,Icon} from "@/components/arcade";
import {signed} from "@/lib/room/progress";
import {useText} from "@/components/locale";
import {SeatAvatar} from "@/components/table";
import {rivals} from "@/lib/game/crew";

export function RoomPanel({send}:{send:(message:ClientMessage)=>void}) {
  const {en}=useText();
  const [picked,pick]=useState("");
  const room=useGame(state=>state.room);
  const [name,rename]=useState(savedName);
  const [copy,setCopy]=useState("Пригласить");
  if(!room) return null;
  const me=room.seats.find(seat=>seat?.seatId===room.mySeatId);
  const host=me && me.seatId===room.hostSeatId;
  const players=room.seats.filter(Boolean).length;
  const people=room.seats.filter(seat=>seat && !seat.isBot).length;
  return <section className="room-panel">
    {room.quick?<div className="room-code">За столом: {people} · Боты: {players-people}</div>:<div className="room-code">{room.code} · {players}/6
      <button className="small-link" onClick={async()=>{
        const url=invitation(room.code,location.origin);
        if(await shareVKRoom(url)) return;
        if(url.startsWith("https://") && await shareLink(url,"Pixel Poker · Стол "+room.code)) return;
        try {await copyLink(url);count("invite_copy");setCopy(url===room.code?"Код скопирован":"Ссылка скопирована");}
        catch {setCopy("Код: "+room.code)}
      }}><Icon name="copy"/>{copy}</button>
    </div>}
    {room.session && <div className="rank-strip">
      <div>{en?"Hands":"Раздач"}<strong>{room.session.hands}</strong></div>
      <div>{en?"Manual":"Вручную"}<strong>{signed(room.session.manual)}</strong></div>
      <div>{en?"Auto":"Авто"}<strong>{signed(room.session.auto)}</strong></div>
    </div>}
    {room.quick && !me && <Link href="/" className="small-link">В лобби</Link>}
    {!room.quick && !me && players<6 && <form className="inline-form" onSubmit={event=>{
      event.preventDefault();
      if(!name.trim()) return;
      saveName(name.trim());
      const seatIndex=picked!=="" && !room.seats[Number(picked)]?Number(picked):undefined;
      send({type:"sit",name:name.trim(),seatIndex});
    }}>
      <input id="name-input" placeholder="Имя" aria-label="Ваше имя" value={name} onChange={event=>rename(event.target.value)} maxLength={16}/>
      <select aria-label="Место за столом" value={picked && !room.seats[Number(picked)]?picked:""} onChange={event=>pick(event.target.value)}>
        <option value="">Любое</option>
        {room.seats.map((seat,index)=>!seat && <option key={index} value={index}>№ {index+1}</option>)}
      </select>
      <button className="key gold" disabled={!name.trim()}>Сесть</button>
    </form>}
    {!room.quick && !me && players===6 && <span>Все места заняты. Можно наблюдать за игрой.</span>}
    {host && <button className="setting" aria-pressed={room.allowAuto!==false} onClick={()=>send({type:"allowAuto",on:room.allowAuto===false})}>Разрешить автоход<span className="lever"/></button>}
    {host && <div className="inline-form">
      {players<6 && <button className="key" onClick={()=>send({type:"addBot"})}>+ Бот</button>}
      {!room.started && <button className="key gold" disabled={players<2} onClick={()=>send({type:"start"})}>Начать</button>}
    </div>}
    {me && !host && !room.started && !room.quick && <span>Ждём, пока ведущий начнёт игру</span>}
    {me?.away && <button className="key mint" onClick={()=>send({type:"back"})}>Вернуться</button>}
    {me && <Disclosure initial={room.started} label="Участники" icon="friends">
      {room.seats.map((seat,index)=>seat && <div key={seat.seatId} className="sizes room-person">
        <SeatAvatar mine={seat===me} crew={seat.isBot} profile={seat.profile}
          slot={seat.personality?rivals[seat.personality].portrait:seat.profile?.avatar??index}/>
        <span>{seat.profile?.displayName??seat.name} <small>{[seat.isBot?"Бот":seat.seatId===room.hostSeatId?"Ведущий":"",seat.auto?"Автоход":seat.coached?"С тренером":""].filter(Boolean).join(" · ")}</small></span>
        {host && seat!==me && <button className="small-link" disabled={seat.leaving} onClick={()=>send({type:seat.isBot?"removeBot":"kick",seatId:seat.seatId})}>{seat.leaving?"Выходит":"Убрать"}</button>}
      </div>)}
    </Disclosure>}
  </section>;
}
