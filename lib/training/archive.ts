import type {DecisionRecord,Replay} from "@/store/game";

export type HandRecord={hand:number;decisions:DecisionRecord[];net:number;replay:Replay};
export type ArchiveKind="solo"|"room";
const archiveSlot="pixel-hands-v1";

function storage(kind:ArchiveKind){
  return kind==="solo"?localStorage:sessionStorage;
}

export function readArchive(kind:ArchiveKind):HandRecord[]{
  try{
    const records=JSON.parse(storage(kind).getItem(archiveSlot)??"[]");
    if(!Array.isArray(records)) return [];
    return records.slice(-50).filter(record=>Number.isSafeInteger(record?.hand) && Number.isFinite(record.net)
      && Array.isArray(record.decisions) && Array.isArray(record.replay?.hole)
      && Array.isArray(record.replay.board) && Array.isArray(record.replay.moves));
  }catch{return [];}
}

export function archiveHand(kind:ArchiveKind,record:HandRecord){
  try{
    const records=readArchive(kind);
    storage(kind).setItem(archiveSlot,JSON.stringify([...records.slice(-49),record]));
  }catch{}
}
