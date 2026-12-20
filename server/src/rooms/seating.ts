import {type Personality,rivals} from "../../../lib/game/bots";
import {shuffle} from "../../../lib/poker/cards";
import {START_STACK,MAX_SEATS} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

const newId = () => crypto.randomUUID().slice(0, 8);

export function sit(room:RoomData,quick:boolean,token:string,name:string,index:number){
  const seatId=newId();
  room.seats[index]={seatId,name,isBot:false,connected:true,away:false,leaving:false,
    coached:room.allowCoach!==false,stack:START_STACK,timeouts:0};
  room.tokens[token]=seatId;
  if(!quick) room.hostSeatId??=seatId;
}

export function addBot(room:RoomData,preferred?:number){
  const index=freeSeat(room,preferred);
  const taken=room.seats.map(seat=>seat?.personality);
  const personality=shuffle<Personality>(["rock","tag","lag","station","maniac"]).find(style=>!taken.includes(style))??"tag";
  const title=rivals[personality].name;
  const name=room.seats.some(seat=>seat?.name===title)?title+" · Бот":title;
  room.seats[index]={seatId:newId(),name,isBot:true,personality,connected:true,away:false,leaving:false,
    coached:false,stack:START_STACK,timeouts:0};
}
export function freeSeat(room:RoomData,preferred?: number) {
  if (preferred !== undefined && Number.isInteger(preferred) && preferred >= 0 && preferred < MAX_SEATS && !room.seats[preferred]) return preferred;
  const idx = room.seats.findIndex((s) => !s);
  if (idx < 0) throw new Error("Все места заняты");
  return idx;
}
