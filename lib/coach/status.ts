import {gamePlatform} from "../platform";

type CoachStatus={jev:boolean;review:boolean};
let pending:Promise<CoachStatus>|undefined;

export function coachStatus(){
  if(gamePlatform()==="yandex") return Promise.resolve({jev:false,review:false});
  pending??=fetch("/api/status",{signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok) throw new Error("Coach status unavailable");
      const data=await response.json();
      return {jev:!!data.jev,review:!!data.review};
    })
    .catch(()=>({jev:false,review:false}))
    .finally(()=>{pending=undefined;});
  return pending;
}
