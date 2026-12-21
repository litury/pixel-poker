"use client";
import Script from "next/script";
import { usePathname,useRouter } from "next/navigation";
import { useCallback,useEffect,useRef,useState } from "react";
import { bindBack,impact,initializeHostAsync,refreshHostPortrait, SDK_SOURCE } from "./parts/host";
import {syncPortrait} from "./portrait";

export default function Platform() {
  const router = useRouter();
  const started = useRef(false);
  const path=usePathname();
  const [ready,setReady]=useState(false);
  const [attempt,retry]=useState(0);
  const loadFailed=useRef(false);
  const initializeAsync=useCallback(async()=>{
    if(started.current) return;
    started.current=true;
    try{
      const room=await initializeHostAsync(window);
      setReady(true);
      window.dispatchEvent(new Event("pixel-platform-ready"));
      window.dispatchEvent(new Event("pixel-table-identity"));
      void syncPortrait();
      if(room && location.pathname==="/") router.replace("/room/"+room);
    }catch{started.current=false;}
  },[router]);
  useEffect(()=>{
    function resume(){
      if(document.hidden) return;
      if(loadFailed.current){
        loadFailed.current=false;
        retry(value=>value+1);
      }else if(!started.current && SDK_SOURCE){
        if("Telegram" in window || "vkBridge" in window || "YaGames" in window) void initializeAsync();
      }else{
        void refreshHostPortrait(window).catch(()=>{});
        window.dispatchEvent(new Event("pixel-table-identity"));
        void syncPortrait();
      }
    }
    if(!SDK_SOURCE) void syncPortrait();
    window.addEventListener("online",resume);
    window.addEventListener("pixel-account-linked",resume);
    document.addEventListener("visibilitychange",resume);
    return ()=>{
      window.removeEventListener("online",resume);
      window.removeEventListener("pixel-account-linked",resume);
      document.removeEventListener("visibilitychange",resume);
    };
  },[initializeAsync]);
  useEffect(()=>{
    const activeDialog=()=>Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
    const back=()=>{
      const dialog=activeDialog();
      if(dialog){
        const inner=dialog.querySelector<HTMLButtonElement>(".panel-back");
        if(inner) inner.click();
        else dialog.dispatchEvent(new Event("cancel",{cancelable:true}));
      }else if(document.querySelector(".game-shell")){
        const target=document.querySelector<HTMLElement>(".game-shell .table-back");
        const expanded=document.querySelector<HTMLElement>(".move-feed [aria-expanded=true]");
        (expanded??target)?.click();
      }else if(document.querySelector(".menu-dock")) router.replace("/");
      else return;
      if(document.documentElement.dataset.haptics==="on") impact(false);
    };
    let start:Touch|undefined;
    const begin=(event:TouchEvent)=>{
      start=undefined;
      if(event.touches.length!==1 || !matchMedia("(max-width:760px)").matches) return;
      if(!(event.target instanceof Element) || !event.target.closest(".menu-popup,.lab:has(.menu-dock)") ||
        event.target.closest("input,select,textarea,button,a,[role=slider]")) return;
      if(event.touches[0].clientX>30) start=event.touches[0];
    };
    const end=(event:TouchEvent)=>{
      const origin=start;
      start=undefined;
      const touch=event.changedTouches[0];
      if(!origin || !touch || touch.identifier!==origin.identifier) return;
      const distance=touch.clientX-origin.clientX;
      if(distance>90 && distance>3*Math.abs(touch.clientY-origin.clientY)) back();
    };
    let release:(()=>void)|undefined;
    const sync=()=>{
      if(!ready) return;
      if(activeDialog() || document.querySelector(".menu-dock,.game-shell")) release??=bindBack(back);
      else {release?.();release=undefined;}
    };
    window.addEventListener("pixel-navigation",sync);
    sync();
    document.addEventListener("touchstart",begin,{passive:true});
    document.addEventListener("touchend",end,{passive:true});
    return ()=>{
      window.removeEventListener("pixel-navigation",sync);
      release?.();
      document.removeEventListener("touchstart",begin);
      document.removeEventListener("touchend",end);
    };
  },[path,ready,router]);

  return SDK_SOURCE ? <Script key={attempt} src={SDK_SOURCE+(attempt?"?retry="+attempt:"")}
    onError={()=>{loadFailed.current=true;}} onReady={() => void initializeAsync()} /> : null;
}
