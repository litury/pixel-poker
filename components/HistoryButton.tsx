"use client";
import dynamic from "next/dynamic";
import {useState} from "react";
import {createPortal} from "react-dom";
import {Icon} from "@/components/arcade";
import {useText} from "@/components/locale";

const Archive=dynamic(()=>import("./table/parts/Analysis").then(module=>module.Archive),{ssr:false});

export function HistoryButton(){
  const [open,show]=useState(false);
  const {t}=useText();
  return <>
    <button className="history-link" onClick={()=>show(true)}><Icon name="history"/>{t("История")}</button>
    {open && createPortal(<Archive close={()=>show(false)}/>,document.body)}
  </>;
}
