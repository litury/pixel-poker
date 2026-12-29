const metrics=["visit","solo_start","first_action","hand_end","skip","queue","duel","duel_end","coach_detail"] as const;
type Metric=typeof metrics[number];
const telegramSources=["bot","channel","stickers","share","ad_01","ad_02","ad_03","ad_04","ad_05"] as const;
const webSources=["vk_button","vk_post","vk_clip"] as const;
const sources=[...telegramSources,...webSources];
export const counterEvents=[...metrics,"solo_win","voice_on","invite_copy","progress_open","progress_auto",
  "quick_click","first_cards","first_hand_end","second_hand_start","tutorial_skip","tutorial_complete",
  "invite_start","private_open","private_join","share_start","client_error","coach_error",
  "link_lost","link_restored","table_session","table_hand","manual_action","auto_action","fold_exit","table_fold","table_wait",
  ...sources.flatMap(source=>[`launch_${source}`,`move_${source}`] as const)] as const;
type CounterEvent=typeof counterEvents[number];
import {gamePlatform,apiUrl} from "./platform";
import {gameVersion} from "./version";
const host=gamePlatform();
const platform=host==="yandex"?"web":host;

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
  const version = ["visit","client_error","coach_error"].includes(_event) ? gameVersion : undefined;
  send("/api/counters",{platform,event: _event,version,elapsed:_elapsed===undefined?undefined:Math.round(_elapsed/1000)*1000});
}

export function campaignMove(){
  if(!campaign) return;
  count(`move_${campaign}`);
  campaign=undefined;
}

export function track(_event:Metric,_elapsed?:number){
  count(_event,_elapsed);
  if(_event==="visit") disableMetrics();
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

function disableMetrics(){
  try {localStorage.removeItem("pixel-metrics");} catch {}
}
