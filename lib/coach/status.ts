import {gamePlatform,apiUrl} from "../platform";

type CoachStatus={review:boolean};
let pending:Promise<CoachStatus>|undefined;

export function coachStatus(){
  if(gamePlatform()==="yandex") return Promise.resolve({review:false});
  pending??=fetch(apiUrl("/api/status"),{signal:AbortSignal.timeout(5000)})
    .then(async response=>{
      if(!response.ok) throw new Error("Coach status unavailable");
      const data=await response.json();
      return {review:!!data.review};
    })
    .catch(()=>({review:false}))
    .finally(()=>{pending=undefined;});
  return pending;
}
