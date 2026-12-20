import {addBot,sit} from "./seating";
import {START_STACK} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

export const SEAT_GRACE_MS=45_000;

export function fillTable(room:RoomData,waiting:Map<string,string>,reservations:Set<string>,dealing=false,stack=START_STACK){
  if(room.game && !room.game.handOver) return;
  if(room.game && !dealing){
    room.started=waiting.size>0 || room.seats.some(seat=>seat && !seat.isBot && seat.connected && !seat.away);
    if(!room.started) room.nextHandAt=null;
    else if(waiting.size) room.nextHandAt??=Date.now()+1000;
    return;
  }
  for(const [token,name] of waiting){
    const slot=room.seats.findIndex(seat=>!seat || seat.isBot);
    if(slot<0) break;
    room.seats[slot]=null;
    sit(room,true,token,name,slot);
    room.seats[slot]!.stack=stack;
    waiting.delete(token);
    reservations.delete(token);
  }
  const human=room.seats.some(seat=>seat && !seat.isBot && seat.connected && !seat.away);
  room.started=human;
  if(!human){room.nextHandAt=null;return;}
  while(room.seats.includes(null)){
    const slot=room.seats.indexOf(null);
    addBot(room,slot);
    room.seats[slot]!.stack=stack;
  }
}
