export const metrics=["visit","solo_start","first_action","hand_end","skip","queue","duel","duel_end","coach_detail"] as const;
export type Metric=typeof metrics[number];
const sources=["bot","channel","stickers","share","ad_01","ad_02","ad_03","ad_04","ad_05"] as const;
export const counterEvents=[...metrics,"solo_win","voice_on","invite_copy","progress_open","progress_auto",
  ...sources.flatMap(source=>[`launch_${source}`,`move_${source}`] as const)] as const;
type CounterEvent=typeof counterEvents[number];
import {gamePlatform} from "./platform";
const host=gamePlatform();
const platform=host==="yandex"?"web":host;

let opened=false;
let counted=false;
let campaign:typeof sources[number]|undefined;
let started:number|undefined;

function send(path:string,body:object){
  void fetch(path,{
    method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,
    credentials:"omit",referrerPolicy:"no-referrer",body:JSON.stringify(body),
  }).catch(()=>{});
}

export function count(event:CounterEvent,elapsed?:number){
  if(typeof window==="undefined" || navigator.doNotTrack==="1") return;
  if(event==="visit"){
    if(counted) return;
    counted=true;
    if(platform==="telegram"){
      const start=new URLSearchParams(window.location.search).get("tgWebAppStartParam");
      campaign=sources.find(source=>source===start);
      if(campaign) send("/api/counters",{platform,event:"launch_"+campaign});
    }
  }
  send("/api/counters",{platform,event,elapsed:elapsed===undefined?undefined:Math.round(elapsed/1000)*1000});
}

export function campaignMove(){
  if(!campaign) return;
  count(`move_${campaign}`);
  campaign=undefined;
}

export function track(event:Metric,elapsed?:number){
  count(event,elapsed);
  try {
    if(typeof window==="undefined" || navigator.doNotTrack==="1" ||
      JSON.parse(localStorage.getItem("pixel-settings")??"null")?.analytics!==true) return;
    let visitor=localStorage.getItem("pixel-metrics");
    if(!visitor){
      visitor=crypto.randomUUID();
      localStorage.setItem("pixel-metrics",visitor);
    }
    if(event==="visit"){
      if(opened) return;
      opened=true;
    }
    send("/api/metrics",{visitor,event,elapsed});
  } catch {}
}

export function beginTraining(){
  started=performance.now();
  track("solo_start");
}

export function firstAction(){
  if(started===undefined) return;
  const elapsed=Math.round(performance.now()-started);
  started=undefined;
  track("first_action",elapsed<=3600000?elapsed:undefined);
}

export function disableMetrics(){
  opened=false;
  try {localStorage.removeItem("pixel-metrics");} catch {}
}
