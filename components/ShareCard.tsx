"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Icon,Popup} from "@/components/arcade";
import {useText} from "@/components/locale";
import {copyLink,shareLink} from "./share";
import {gamePlatform} from "@/lib/platform";

async function makeCard(title:string,detail:string){
  const canvas=document.createElement("canvas");
  canvas.width=1200;
  canvas.height=630;
  const context=canvas.getContext("2d");
  if(!context) throw new Error("Canvas unavailable");
  const cover=new Image();
  cover.src="/pixel/preview-v1.jpg";
  await Promise.all([cover.decode(),document.fonts.load('52px "Russo One"',title+detail)]);
  context.drawImage(cover,0,-94);
  context.fillStyle="#151631";
  context.fillRect(0,426,1200,204);
  context.fillStyle="#ffdf84";
  context.fillRect(0,426,1200,5);
  context.textAlign="center";
  context.font='52px "Russo One", sans-serif';
  context.fillText(title,600,511,1100);
  context.fillStyle="#91f6d8";
  context.font='36px "Russo One", sans-serif';
  context.fillText(detail,600,575,1100);
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.92));
  if(!blob) throw new Error("Card unavailable");
  return new File([blob],"pixel-poker.jpg",{type:"image/jpeg"});
}

export function ShareCard({title,detail,path}:{title:string;detail:string;path:string}){
  const {t}=useText();
  const [open,show]=useState(false);
  const [note,setNote]=useState("");
  const card=useRef<File|null>(null);
  const url=typeof window==="undefined"?"":location.origin+path;
  useEffect(()=>{
    if(gamePlatform()==="yandex") return;
    let active=true;
    card.current=null;
    void makeCard(title,detail).then(file=>{if(active) card.current=file}).catch(()=>{});
    return ()=>{active=false;};
  },[title,detail]);
  const text="Pixel Poker · "+title+" · "+detail;
  async function share(){
    setNote("");
    if(!await shareLink(url,text,card.current)) show(true);
  }
  async function download(){
    try{
      const file=card.current??await makeCard(title,detail);
      const anchor=document.createElement("a");
      anchor.href=URL.createObjectURL(file);
      anchor.download=file.name;
      anchor.click();
      setTimeout(()=>URL.revokeObjectURL(anchor.href),5000);
    }catch{setNote(t("Не удалось сохранить картинку"));}
  }
  async function copy(){
    try{
      await copyLink(url);
      setNote(t("Ссылка скопирована"));
    }catch{setNote(url);}
  }
  const label=t("Поделиться");
  if(gamePlatform()==="yandex") return null;
  return <>
    <button className="small-link share-button" onClick={share}><Icon name="share"/>{label}</button>
    {open && createPortal(<Popup menu title={label} close={()=>show(false)}>
      <div className="share-options">
        <strong>{title}</strong><small>{detail}</small>
        <a className="key mint" href={"https://t.me/share/url?"+new URLSearchParams({url,text})} target="_blank" rel="noopener noreferrer"><Icon name="share"/>Telegram</a>
        <button className="key" onClick={copy}><Icon name="copy"/>{t("Копировать ссылку")}</button>
        <button className="key" onClick={download}><Icon name="cards"/>{t("Сохранить картинку")}</button>
        <span role="status">{note}</span>
      </div>
    </Popup>,document.body)}
  </>;
}
