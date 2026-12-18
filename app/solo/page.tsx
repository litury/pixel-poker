"use client";
import { useEffect } from "react";
import { useGame } from "@/store/game";
import { TableScreen } from "@/components/table";

export default function SoloPage() {
  const initAsync = useGame(state=>state.initAsync);
  const solo = useGame(state=>state.kind==="solo");
  useEffect(()=>{
    const pause=()=>useGame.getState().pauseSolo(true);
    let suspended=false;
    const visibility=()=>useGame.getState().pauseSolo(suspended || document.hidden);
    const suspend=()=>{suspended=true;pause();};
    const resume=()=>{suspended=false;visibility();};
    void initAsync();
    visibility();
    window.addEventListener("pixel-pause",suspend);
    window.addEventListener("pixel-resume",resume);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      pause();
      window.removeEventListener("pixel-pause",suspend);
      window.removeEventListener("pixel-resume",resume);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[initAsync]);
  return solo ? <TableScreen/> : null;
}
