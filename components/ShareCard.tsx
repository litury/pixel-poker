"use client";
import {useState} from "react";

export function ShareCard({title,detail,path,label="Поделиться карточкой"}:{title:string;detail:string;path:string;label?:string}){
  const [note,setNote]=useState("");
  async function share(){
    const canvas=document.createElement("canvas");
    canvas.width=900;
    canvas.height=480;
    const context=canvas.getContext("2d");
    if(!context) return;
    context.fillStyle="#161633";
    context.fillRect(0,0,900,480);
    context.strokeStyle="#ffdb78";
    context.lineWidth=8;
    context.strokeRect(20,20,860,440);
    context.textAlign="center";
    context.fillStyle="#ffe197";
    context.font='36px "Press Start 2P", monospace';
    context.fillText("PIXEL POKER",450,112);
    context.fillStyle="#77ffdb";
    context.font='62px "Russo One", sans-serif';
    context.fillText(title,450,235,810);
    context.font='34px "Russo One", sans-serif';
    context.fillStyle="#fff6dc";
    context.fillText(detail,450,318,810);
    const link=location.origin+path;
    context.font="24px monospace";
    context.fillText(link,450,405,800);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
    if(!blob) return;
    const files=[new File([blob],"pixel-poker.png",{type:"image/png"})];
    if(navigator.canShare?.({files})){
      try{await navigator.share({title,text:detail+" "+link,files});return;}
      catch(error){if(error instanceof Error && error.name==="AbortError") return;}
    }
    const anchor=document.createElement("a");
    anchor.href=URL.createObjectURL(blob);
    anchor.download=files[0].name;
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(anchor.href),5000);
    setNote("Скачать ещё раз");
  }
  return <button className="small-link" onClick={share}>{note||label}</button>;
}
