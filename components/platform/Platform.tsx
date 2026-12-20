"use client";
import Script from "next/script";
import { usePathname,useRouter } from "next/navigation";
import { useEffect,useRef,useState } from "react";
import { bindBack,impact,initializeHostAsync, SDK_SOURCE } from "./parts/host";

export default function Platform() {
  const router = useRouter();
  const started = useRef(false);
  const path=usePathname();
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const activeDialog=()=>Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
    const back=()=>{
      const dialog=activeDialog();
      if(dialog){
        const inner=dialog.querySelector<HTMLButtonElement>(".panel-back");
        if(inner) inner.click();
        else dialog.dispatchEvent(new Event("cancel",{cancelable:true}));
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
      if(activeDialog() || document.querySelector(".menu-dock")) release??=bindBack(back);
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

  async function initializeAsync() {
    if (started.current) return;
    started.current = true;
    try {
      const room = await initializeHostAsync(window);
      setReady(true);
      window.dispatchEvent(new Event("pixel-platform-ready"));
      window.dispatchEvent(new Event("pixel-table-identity"));
      if (room && location.pathname === "/") router.replace("/room/" + room);
    } catch {
      started.current = false;
    }
  }

  return SDK_SOURCE ? <Script src={SDK_SOURCE} onReady={() => void initializeAsync()} /> : null;
}
