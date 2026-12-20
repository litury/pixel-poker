"use client";
import {useEffect,useState} from "react";
import {Disclosure,Segments} from "@/components/arcade";
import {plusRequest} from "@/components/plusClient";
import {dailyReviews,plans,type PlusStatus} from "@/lib/plus";
import {gamePlatform} from "@/lib/platform";

export function Plus(){
  const [status,update]=useState<PlusStatus>();
  const [index,select]=useState(1);
  const [busy,wait]=useState(false);
  const [error,warn]=useState(false);
  const [order,setOrder]=useState<{id:string;days:number;paid:boolean}>();
  useEffect(()=>{
    let active=true;
    const refresh=()=>void plusRequest({action:"status"}).then(data=>{
      if(active) update(data);
    }).catch(()=>{if(active) update(undefined);});
    refresh();
    window.addEventListener("pixel-platform-ready",refresh);
    window.addEventListener("pixel-account-linked",refresh);
    return ()=>{
      active=false;
      window.removeEventListener("pixel-platform-ready",refresh);
      window.removeEventListener("pixel-account-linked",refresh);
    };
  },[]);
  if(!status?.sandbox || gamePlatform()!=="web") return null;
  const plan=plans[index];
  async function simulate(refund=false){
    wait(true);
    warn(false);
    try{
      const request=order??{id:crypto.randomUUID(),days:plan.days,paid:false};
      setOrder(request);
      const {id,days}=request;
      if(!refund) await plusRequest({action:"create",id,days});
      const result=await plusRequest<{active:boolean;refunded:boolean}>({action:refund?"refund":"activate",id,days});
      if(refund?!result.refunded:!result.active) throw new Error();
      setOrder(refund?undefined:{id,days,paid:true});
      update(await plusRequest({action:"status"}));
      window.dispatchEvent(new Event("pixel-progress-changed"));
    }catch{warn(true);}
    finally{wait(false);}
  }
  return <Disclosure label="Pixel Poker Plus" icon="trophy" count={status.sandbox?"Демо":"Активно"}>
    {status.until && <strong>Доступ до {new Date(status.until).toLocaleString("ru-RU")}</strong>}
    <p>Закрытый профиль и разбор последних 12 решений в истории тренировок.</p>
    <p>{status.reviews?"Разборов до 00:00 UTC: "+status.remaining+" из "+dailyReviews:"Разбор временно недоступен"}</p>
    {status.sandbox && gamePlatform()==="web" && <>
      <p>Тест без списаний и автопродления. Вместо AI работает локальная проверка.</p>
      {!order && !status.until && <Segments label="Срок доступа" labels={plans.map(item=>item.days+" дн.")} index={index} select={select}/>}
      {(!status.until || order) && <button className="key gold" disabled={busy} onClick={()=>simulate(!!order?.paid)}>
        {busy?"Проверяем…":order?.paid?"Тестовый возврат":"Тест · "+plan.rubles+" ₽"}
      </button>}
      {error && <p role="alert">Не удалось проверить заказ. Повторите запрос.</p>}
    </>}
  </Disclosure>;
}
