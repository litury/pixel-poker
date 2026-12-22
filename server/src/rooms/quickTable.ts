import {addBot,sit} from "./seating";
import {START_STACK} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

export const SEAT_GRACE_MS=45_000;

export function fillTable(_room:RoomData,_waiting:Map<string,string>,_reservations:Set<string>,_dealing=false,_stack=START_STACK){
  if(_room.game && !_room.game.handOver) return;
  if(_room.game && !_dealing){
    _room.started=_waiting.size>0 || _room.seats.some(seat=>seat && !seat.isBot && seat.connected && !seat.away);
    if(!_room.started) _room.nextHandAt=null;
    else if(_waiting.size) _room.nextHandAt??=Date.now()+1000;
    return;
  }
  for(const [token,name] of _waiting){
    const slot=_room.seats.findIndex(seat=>!seat || seat.isBot);
    if(slot<0) break;
    _room.seats[slot]=null;
    sit(_room,true,token,name,slot);
    _room.seats[slot]!.stack=_stack;
    _waiting.delete(token);
    _reservations.delete(token);
  }
  const human=_room.seats.some(seat=>seat && !seat.isBot && seat.connected && !seat.away);
  _room.started=human;
  if(!human){_room.nextHandAt=null;return;}
  while(_room.seats.includes(null)){
    const slot=_room.seats.indexOf(null);
    addBot(_room,slot);
    _room.seats[slot]!.stack=_stack;
  }
}
