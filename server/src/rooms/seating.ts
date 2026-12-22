import {type Personality,rivals} from "../../../lib/game/bots";
import {shuffle} from "../../../lib/poker/cards";
import {START_STACK,MAX_SEATS} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

const newId = () => crypto.randomUUID().slice(0, 8);

export function sit(_room:RoomData,_quick:boolean,_token:string,_name:string,_index:number){
  const seatId=newId();
  _room.seats[_index]={seatId,name: _name,isBot:false,connected:true,away:false,leaving:false,
    coached:true,stack:START_STACK,timeouts:0};
  _room.tokens[_token]=seatId;
  if(!_quick) _room.hostSeatId??=seatId;
}

export function addBot(_room:RoomData,_preferred?:number){
  const index=freeSeat(_room,_preferred);
  const taken=_room.seats.map(seat=>seat?.personality);
  const personality=shuffle<Personality>(["rock","tag","lag","station","maniac"]).find(style=>!taken.includes(style))??"tag";
  const title=rivals[personality].name;
  const name=_room.seats.some(seat=>seat?.name===title)?title+" · Бот":title;
  _room.seats[index]={seatId:newId(),name,isBot:true,personality,connected:true,away:false,leaving:false,
    coached:false,stack:START_STACK,timeouts:0};
}
export function freeSeat(_room:RoomData,_preferred?: number) {
  if (_preferred !== undefined && Number.isInteger(_preferred) && _preferred >= 0 && _preferred < MAX_SEATS && !_room.seats[_preferred]) return _preferred;
  const idx = _room.seats.findIndex((s) => !s);
  if (idx < 0) throw new Error("Все места заняты");
  return idx;
}
