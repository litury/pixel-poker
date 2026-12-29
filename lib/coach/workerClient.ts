import type {calculate} from "./calculation";
import {redactGame} from "../room/protocol";

let worker:Worker|undefined;
let idleTimer:ReturnType<typeof setTimeout>|undefined;
let cancel:(()=>void)|undefined;

function releaseWorker(){
  clearTimeout(idleTimer);
  worker?.terminate();
  worker=undefined;
}

export function cancelCalculation(){
  cancel?.();
}

export function calculateAsync(..._inputs:Parameters<typeof calculate>){
  cancelCalculation();
  const [game,seat,reads]=_inputs;
  const visible=redactGame(game,game.players[seat].id);
  return new Promise<ReturnType<typeof calculate>|null>(resolve=>{
    clearTimeout(idleTimer);
    let active=true;
    function finish(_result:ReturnType<typeof calculate>|null){
      if(!active) return;
      active=false;
      cancel=undefined;
      if(worker){
        worker.onmessage=null;
        worker.onerror=null;
        idleTimer=setTimeout(releaseWorker,60_000);
      }
      resolve(_result);
    }
    function fallback(){
      if(!active) return;
      releaseWorker();
      void import("./calculation").then(module=>{
        if(active) finish(module.calculate(visible,seat,reads));
      }).catch(()=>finish(null));
    }
    try{
      worker??=new Worker(new URL("./coach.worker.ts",import.meta.url),{type:"module"});
      cancel=()=>{
        releaseWorker();
        finish(null);
      };
      worker.onmessage=event=>finish(event.data);
      worker.onerror=fallback;
      worker.postMessage([visible,seat,reads]);
    }catch{fallback();}
  });
}
