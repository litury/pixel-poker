export const metrics=["visit","solo_start","first_action","hand_end","skip","queue","duel","duel_end","coach_detail"] as const;
export type Metric=typeof metrics[number];
const telegramSources=["bot","channel","stickers","share","ad_01","ad_02","ad_03","ad_04","ad_05"] as const;
const webSources=["vk_button","vk_post","vk_clip"] as const;
const sources=[...telegramSources,...webSources];
export const counterEvents=[...metrics,"solo_win","voice_on","invite_copy","progress_open","progress_auto",
  "quick_click","first_cards","first_hand_end","second_hand_start","tutorial_skip","tutorial_complete",
  "invite_start","private_open","private_join","share_start","client_error",
  "link_lost","link_restored","table_session","table_hand","manual_action","auto_action","fold_exit","table_fold","table_wait",
  ...sources.flatMap(source=>[`launch_${source}`,`move_${source}`] as const)] as const;
type CounterEvent=typeof counterEvents[number];
import {gamePlatform,apiUrl} from "./platform";
const host=gamePlatform();
const platform=host==="yandex"?"web":host;

let opened=false;
let counted=false;
let campaign:typeof sources[number]|undefined;
let started:number|undefined;

function send(_path:string,_body:object){
  void fetch(apiUrl(_path),{
    method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,
    credentials:"omit",referrerPolicy:"no-referrer",body:JSON.stringify(_body),
  }).catch(()=>{});
}

export function count(_event:CounterEvent,_elapsed?:number){
  if(typeof window==="undefined" || navigator.doNotTrack==="1") return;
  if(_event==="visit"){
    if(counted) return;
    counted=true;
    const query=new URLSearchParams(window.location?.search);
    if(platform==="telegram") campaign=telegramSources.find(source=>source===query.get("tgWebAppStartParam"));
    if(platform==="web" && host==="web") campaign=webSources.find(source=>source===query.get("src"));
    if(campaign) send("/api/counters",{platform,event:"launch_"+campaign});
  }
  send("/api/counters",{platform,event: _event,elapsed:_elapsed===undefined?undefined:Math.round(_elapsed/1000)*1000});
}

export function campaignMove(){
  if(!campaign) return;
  count(`move_${campaign}`);
  campaign=undefined;
}

export function track(_event:Metric,_elapsed?:number){
  count(_event,_elapsed);
  try {
    if(typeof window==="undefined" || navigator.doNotTrack==="1" ||
      JSON.parse(localStorage.getItem("pixel-settings")??"null")?.analytics!==true) return;
    let visitor=localStorage.getItem("pixel-metrics");
    if(!visitor){
      visitor=crypto.randomUUID();
      localStorage.setItem("pixel-metrics",visitor);
    }
    if(_event==="visit"){
      if(opened) return;
      opened=true;
    }
    send("/api/metrics",{visitor,event: _event,elapsed: _elapsed});
  } catch {}
}

let firstHand:number|undefined;
let completed=false;
export function beginTable(){
  firstHand=undefined;
  completed=false;
  started=performance.now();
}

export function observeHand(_number:number,_finished=false){
  if(firstHand===undefined){
    if(_finished) return;
    firstHand=_number;
    count("first_cards");
  }else if(_number===firstHand && _finished && !completed){
    completed=true;
    count("first_hand_end");
  }else if(completed && !_finished && _number!==firstHand){
    completed=false;
    count("second_hand_start");
  }
}

export function beginTraining(){
  beginTable();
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
