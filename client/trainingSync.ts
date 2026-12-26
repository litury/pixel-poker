import { loginProof } from "@/components/platform/host";
import { playerToken } from "@/lib/room/identity";
import { apiUrl,gamePlatform } from "@/lib/platform";
import { publishPortrait } from "@/components/platform/sdkPortrait";
import { telegramPreview } from "@/lib/room/telegram";
import { selectArchiveOwner } from "@/lib/training/archive";
import { postAsync } from "./api";
import { readProfile, readPractice, saveProfile, savePractice, setTrainingScope, trainingScope,
  type Profile, type Practice, type TrainingHand } from "@/lib/training";

type Snapshot={profile:Profile;series:Practice};
type Hand=TrainingHand & {id:string;day:string};
type Queue={pixelId?:string;localOwner?:string;baseline?:Snapshot;events:Hand[]};
const key=()=> "pixel-training-sync"+trainingScope();
const journal=(_owner?:string)=>key()+":pending:"+(_owner??"local")+":";
function pending(_owner?:string){
  const prefix=journal(_owner);
  const entries:{name:string;event:Hand;at:number}[]=[];
  for(let index=0;index<localStorage.length;index++){
    const name=localStorage.key(index);
    if(!name?.startsWith(prefix)) continue;
    try {
      const {event,at}=JSON.parse(localStorage.getItem(name)??"null");
      if(event?.id && name===prefix+event.id && Array.isArray(event.decisions)) entries.push({name,event,at});
    }catch{continue;}
  }
  return entries.sort((left,right)=>left.at-right.at);
}
function readQueue():Queue{
  const raw=localStorage.getItem(key());
  if(!raw) return {events:[]};
  try{
    const queue=JSON.parse(raw);
    if(Array.isArray(queue?.events) && queue.events.every((entry:Hand)=>typeof entry?.id==="string" && Array.isArray(entry.decisions))
      && (queue.pixelId===undefined || typeof queue.pixelId==="string")
      && (!queue.baseline || (queue.baseline.profile && queue.baseline.series))) return queue;
  }catch{}
  localStorage.setItem(key()+":invalid:"+Date.now(),raw);
  localStorage.removeItem(key());
  return {events:[]};
}
const saveQueue=(_queue:Queue)=>localStorage.setItem(key(),JSON.stringify(_queue));
let running=Promise.resolve("idle");
let activeId:string|undefined;

function changeOwner(_id?:string,_local?:string){
  const changed=activeId!==undefined && activeId!==_id && activeId!==_local;
  activeId=_id;
  selectArchiveOwner(_id,_local);
  if(changed) window.dispatchEvent(new Event("pixel-owner-changed"));
}

export function syncTrainingAsync(_manual=false) {
  const scope=trainingScope();
  const runAsync=async()=>{
    if(scope!==trainingScope()) return "local";
    if(gamePlatform()==="yandex") return "local";
    const login=loginProof(playerToken());
    if(!login.proof) return "local";
    const sendAsync=(_body:object)=>postAsync("/api/training",{...login,..._body},AbortSignal.timeout(10000));
    const status=await sendAsync({action:"status"});
    if(!status.ok) throw new Error("Training login failed");
    const {pixelId,localOwner,archiveOwner,portrait}=await status.json();
    if(scope!==trainingScope() || loginProof(playerToken()).proof!==login.proof) return "local";
    const platform=gamePlatform();
    if(platform==="android" || platform==="ios"){
      publishPortrait(portrait ? pixelId : undefined,platform==="ios"?"iOS":"Android",
        portrait?.name??"",portrait?.photo ? apiUrl(portrait.photo) : undefined);
    }
    let queue=readQueue();
    const previous=queue.pixelId??queue.localOwner;
    if(previous && (queue.pixelId ? queue.pixelId!==pixelId : queue.localOwner!==localOwner)){
      localStorage.setItem(key()+":"+previous,JSON.stringify({queue,profile:readProfile(),series:readPractice()}));
      const archive=localStorage.getItem(key()+":"+(pixelId??localOwner));
      let restored:{queue:Queue;profile:Profile;series:Practice}|undefined;
      try{
        const snapshot=archive && JSON.parse(archive);
        if(snapshot?.profile && snapshot.series && Array.isArray(snapshot.queue?.events)) restored=snapshot;
      }catch{}
      queue=restored?.queue??{pixelId,localOwner,events:[]};
      saveQueue(queue);
      localStorage.removeItem("pixel-profile-v1"+scope);
      localStorage.removeItem("pixel-practice"+scope);
      if(restored){
        saveProfile(restored.profile);
        savePractice(restored.series);
      }
      window.dispatchEvent(new Event("pixel-training-updated"));
    }
    const storage=login.provider==="web"?localStorage:sessionStorage;
    if(archiveOwner) storage.setItem("pixel-archive-owner",archiveOwner);
    else storage.removeItem("pixel-archive-owner");
    changeOwner(pixelId??localOwner,localOwner);
    if(!pixelId){
      if(localOwner && queue.localOwner!==localOwner) saveQueue({...queue,localOwner});
      return "local";
    }
    const backlog=pending(queue.pixelId??queue.localOwner);
    if(!queue.pixelId && !queue.baseline && !queue.events.length && !backlog.length && readProfile().hands){
      queue.baseline={profile:readProfile(),series:readPractice()};
    }
    if(queue.baseline && !_manual && !queue.events.length && !backlog.length) return "local";
    queue.pixelId=pixelId;
    const known=new Set(queue.events.map(event=>event.id));
    for(const {event} of backlog) if(!known.has(event.id)) queue.events.push(event);
    saveQueue(queue);
    for(const {name} of backlog) localStorage.removeItem(name);
    do {
      const events=queue.events.slice(0,8);
      const response=await sendAsync({action:"sync",pixelId,events,...queue.baseline});
      if(response.status===409) return "conflict";
      if(!response.ok) throw new Error("Training sync failed");
      const result:Snapshot|null=await response.json();
      if(scope!==trainingScope() || loginProof(playerToken()).proof!==login.proof) return "local";
      queue=readQueue();
      if(queue.pixelId!==pixelId) return "local";
      const done=new Set(events.map(event=>event.id));
      queue.events=queue.events.filter(event=>!done.has(event.id));
      delete queue.baseline;
      saveQueue(queue);
      if(result && !queue.events.length && !pending(pixelId).length) {
        saveProfile({...result.profile,avatar:readProfile().avatar});
        savePractice(result.series);
        window.dispatchEvent(new Event("pixel-training-updated"));
      }
    } while(queue.events.length);
    return "synced";
  };
  const task=running.then(async()=>globalThis.navigator?.locks
    ? await navigator.locks.request("pixel-training-sync"+scope,runAsync) : runAsync());
  running=task.catch(()=>"offline");
  return task;
}

export function startTrainingSync(){
  const refresh=()=>{
    if(document.hidden || gamePlatform()==="yandex") return;
    const login=loginProof(playerToken());
    const id=login.provider==="telegram"?telegramPreview(login.proof)?.id:
      login.provider==="vk"?new URLSearchParams(login.proof).get("vk_user_id"):null;
    if(login.provider!=="web" && !id) return;
    const previous=trainingScope();
    setTrainingScope(id?login.provider+":"+id:"");
    if(previous!==trainingScope()){
      changeOwner();
      sessionStorage.removeItem("pixel-archive-owner");
      window.dispatchEvent(new Event("pixel-training-updated"));
    }
    void syncTrainingAsync().catch(()=>{});
  };
  const record=(_event:Event)=>{
    if(gamePlatform()==="yandex") return;
    try {
      const {event,before,previous,complete}=(_event as CustomEvent<{event:Hand;before:Profile;previous:Practice;complete:boolean}>).detail;
      const queue=readQueue();
      const owner=queue.pixelId??queue.localOwner;
      if(!queue.pixelId && !queue.events.length && !queue.baseline && before.hands && !pending(owner).length){
        queue.baseline={profile:before,series:previous};
        saveQueue(queue);
      }
      localStorage.setItem(journal(owner)+event.id,JSON.stringify({event,at:Date.now()}));
      if(complete) refresh();
    } catch { return; }
  };
  window.addEventListener("pixel-training-hand",record);
  const events=["pixel-platform-ready","pixel-account-linked","online","focus"];
  const storage=(_event:StorageEvent)=>{
    if(_event.key==="jev-poker-token" || _event.key===null) location.reload();
    else if(_event.key==="pixel-practice"+trainingScope()) window.dispatchEvent(new Event("pixel-training-updated"));
  };
  window.addEventListener("storage",storage);
  document.addEventListener("visibilitychange",refresh);
  for(const event of events) window.addEventListener(event,refresh);
  refresh();
  return ()=>{
    window.removeEventListener("pixel-training-hand",record);
    window.removeEventListener("storage",storage);
    document.removeEventListener("visibilitychange",refresh);
    for(const event of events) window.removeEventListener(event,refresh);
  };
}
