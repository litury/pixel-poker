"use client";
import Link from "next/link";
import {useEffect,type ReactNode} from "react";
import {Icon} from "./arcade";
import {useText} from "./locale";

export function MenuDock({children}:{children?:ReactNode}){
  const {t}=useText();
  useEffect(()=>{
    const notify=()=>{window.dispatchEvent(new Event("pixel-navigation"));};
    notify();
    return notify;
  },[]);
  return <nav className="menu-dock" aria-label={t("Лобби")}>
    {children}
    <Link href="/" replace className="key"><Icon name="back"/>{t("Лобби")}</Link>
  </nav>;
}
