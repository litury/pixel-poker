import {useEffect,useState} from "react";

export function Counter({amount,paid,delay}:{amount:number;paid:number;delay:number}){
  const [shown,show]=useState(amount-paid);
  useEffect(()=>{
    if(!paid) return;
    let frame=0;
    const timer=window.setTimeout(()=>{
      const start=performance.now();
      function count(now:number){
        const remaining=Math.max(0,1-(now-start)/(delay?340:190));
        show(amount-Math.round(paid*remaining*remaining));
        if(remaining>0) frame=requestAnimationFrame(count);
      }
      frame=requestAnimationFrame(count);
    },delay);
    return ()=>{clearTimeout(timer);cancelAnimationFrame(frame);};
  },[amount,paid,delay]);
  return paid?shown:amount;
}
