import type { Grade } from "../coach/analysis";
import type { GameState } from "../game";
import type { ActionId } from "../poker/spot";
import {archivePlatform} from "../platform";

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

function slot(kind:ArchiveKind){
  if(kind==="solo") return archiveSlot;
  const provider=archivePlatform();
  if(provider!=="web"){
    const owner=sessionStorage.getItem("pixel-archive-owner");
    if(!owner) throw new Error("Сначала подключитесь к лиге");
    return archiveSlot+":"+provider+":"+owner;
  }
  return archiveSlot+":web:"+(localStorage.getItem("pixel-archive-owner")??"guest");
}

export function clearArchive(kind:ArchiveKind){
  try{
    localStorage.removeItem(slot(kind));
    if(kind==="room") sessionStorage.removeItem(archiveSlot);
    return true;
  }catch{return false;}
}

export function readArchive(kind:ArchiveKind):HandRecord[]{
  try{
    const name=slot(kind);
    let raw=localStorage.getItem(name);
    if(kind==="room" && raw===null && name.startsWith(archiveSlot+":web:")){
      raw=sessionStorage.getItem(archiveSlot);
      if(raw){
        localStorage.setItem(name,raw);
        sessionStorage.removeItem(archiveSlot);
      }
    }
    const records=JSON.parse(raw??"[]");
    if(!Array.isArray(records)) return [];
    return records.slice(-50).filter(record=>Number.isSafeInteger(record?.hand) && Number.isFinite(record.net)
      && Array.isArray(record.decisions) && Array.isArray(record.replay?.hole)
      && Array.isArray(record.replay.board) && Array.isArray(record.replay.moves));
  }catch{return [];}
}

export function archiveHand(kind:ArchiveKind,record:HandRecord){
  try{
    const records=readArchive(kind);
    localStorage.setItem(slot(kind),JSON.stringify([...records.slice(-49),record]));
  }catch{}
}
