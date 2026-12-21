import { PokerRoom } from "./rooms";
import type { Database } from "./database";

export function roomDirectory(rooms: Map<string, PokerRoom>, database: Database, fail: (_error: Error) => void) {
  function getRoom(_code: string) {
    let room = rooms.get(_code);
    if (!room) {
      room = new PokerRoom(_code, database, () => rooms.delete(_code), fail);
      rooms.set(_code, room);
    }
    return room;
  }
  function quickTable(token:string,deep:boolean){
    const tables=[...rooms.values()].filter(room=>room.quick);
    let target=tables.find(room=>room.hasPlace(token));
    if(!target){
      for(const table of tables){
        if(table.deep===deep && table.hasSpace() && (!target || table.activePeople()>target.activePeople())) target=table;
      }
    }
    if(!target){
      let index=1;
      const prefix=deep?"quick:deep:":"quick:";
      while(rooms.has(prefix+index)) index++;
      target=getRoom(prefix+index);
    }
    target.reserve(token);
    return target;
  }
  return { getRoom, quickTable };
}
