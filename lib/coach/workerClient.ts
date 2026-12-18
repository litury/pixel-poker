import {calculate} from "./calculation";
import {redactGame} from "../room/protocol";

let cancel:(()=>void)|undefined;
export function cancelCalculation(){
  cancel?.();
  cancel=undefined;
}

export function calculateAsync(...inputs:Parameters<typeof calculate>){
  cancelCalculation();
  const [game,seat,reads]=inputs;
  const visible=redactGame(game,game.players[seat].id);
  return new Promise<ReturnType<typeof calculate>|null>(resolve=>{
    let worker:Worker|undefined;
    function finish(result:ReturnType<typeof calculate>|null){
      worker?.terminate();
      cancel=undefined;
      resolve(result);
    }
    function fallback(){
      finish(calculate(visible,seat,reads));
    }
    try{
      worker=new Worker(new URL("./coach.worker.ts",import.meta.url),{type:"module"});
      cancel=()=>finish(null);
      worker.onmessage=event=>finish(event.data);
      worker.onerror=fallback;
      worker.postMessage([visible,seat,reads]);
    }catch{fallback();}
  });
}
