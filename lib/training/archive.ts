import type { Grade } from "../coach/analysis";
import type { GameState } from "../game";
import type { ActionId } from "../poker/spot";
import {archivePlatform,gamePlatform} from "../platform";
import {trainingScope} from "./parts";

export interface DecisionRecord {
  automatic?:boolean;
  position:string;
  pot:number;
  reason?:string;
  options:{id:ActionId;label:string;ev?:number}[];
  potOdds:number|null;
  street: string;
  board: string;
  hole: string;
  facing: string;
  chosen: ActionId;
  chosenLabel: string;
  coachChoice: ActionId;
  coachLabel: string;
  probabilities: Partial<Record<ActionId, number>>;
  equity: number;
  grade: Grade;
  source: "jev" | "math";
}

export interface Replay {
  outcome:"Пас"|"Победа"|"Потеря"|"Делёж"|"В ноль";
  results:GameState["results"];
  shown:Record<string,number[]>;
  hole:number[];
  board:number[];
  moves:GameState["history"];
  names:Record<string,string>;
  paid:string[];
}

export type HandRecord={hand:number;decisions:DecisionRecord[];net:number;replay:Replay};
type ArchiveKind="solo"|"room";
const archiveSlot="pixel-hands-v1";
let owner:string|undefined;
const temporary="pending:"+crypto.randomUUID();

export function selectArchiveOwner(_owner?:string,_local?:string){
  if(_owner){
    try {
      const target=archiveSlot+":solo:"+_owner;
      for(const source of [temporary+trainingScope(),_local]){
        if(!source || source===_owner) continue;
        const local=archiveSlot+":solo:"+source;
        const raw=localStorage.getItem(local);
        if(raw){
          const previous=JSON.parse(localStorage.getItem(target)??"[]");
          localStorage.setItem(target,JSON.stringify([...previous,...JSON.parse(raw)].slice(-50)));
          localStorage.removeItem(local);
        }
      }
    } catch {}
  }
  owner=_owner;
}

function slot(_kind:ArchiveKind){
  if(_kind==="solo") return archiveSlot+":solo:"+(owner??(gamePlatform()==="yandex"?"yandex":temporary+trainingScope()));
  const provider=archivePlatform();
  if(provider!=="web"){
    const owner=sessionStorage.getItem("pixel-archive-owner");
    if(!owner) throw new Error("Сначала подключитесь к лиге");
    return archiveSlot+":"+provider+":"+owner;
  }
  return archiveSlot+":web:"+(localStorage.getItem("pixel-archive-owner")??"guest");
}

export function clearArchive(_kind:ArchiveKind){
  try{
    localStorage.removeItem(slot(_kind));
    return true;
  }catch{return false;}
}

export function readArchive(_kind:ArchiveKind):HandRecord[]{
  try{
    const name=slot(_kind);
    const raw=localStorage.getItem(name);
    const records=JSON.parse(raw??"[]");
    if(!Array.isArray(records)) return [];
    return records.slice(-50).filter(record=>Number.isSafeInteger(record?.hand) && Number.isFinite(record.net)
      && Array.isArray(record.decisions) && Array.isArray(record.replay?.hole)
      && Array.isArray(record.replay.board) && Array.isArray(record.replay.moves));
  }catch{return [];}
}

export function archiveHand(_kind:ArchiveKind,_record:HandRecord){
  try{
    const records=readArchive(_kind);
    const last=records.at(-1);
    if(_kind==="room" && last?.hand===_record.hand && JSON.stringify(last.replay)===JSON.stringify(_record.replay)) return;
    localStorage.setItem(slot(_kind),JSON.stringify([...records.slice(-49),_record]));
  }catch{}
}
