import type {ActionId} from "@/lib/poker/spot";
import type {Mix} from "./index";

const counts={suitedPass:4,opening:5,drawCheck:3,fold:10,price:10,check:10,free:8,call:10,odds:8,raise:10,bet:10,all:6,risk:4,good:4,preflop:3,flop:3,turn:3,river:3};
export {counts};
export type Topic=keyof typeof counts;
const last=new Map<Topic,number>();

export function clip(topic:Topic){
  const previous=last.get(topic);
  const count=counts[topic];
  const index=previous===undefined?Math.floor(Math.random()*count):(previous+1+Math.floor(Math.random()*(count-1)))%count;
  last.set(topic,index);
  return topic+"-"+index;
}

export function topicFor(mode:Mix["mode"],choice:ActionId,equity:number,threshold:number|null,street:string,allIn:boolean,bet:boolean):Topic|null{
  if(mode==="off") return null;
  const close=threshold!==null && Math.abs(equity-threshold)<.055;
  const pressure=threshold!==null && threshold>=.33 && street!=="preflop";
  if(mode==="important" && !allIn && choice!=="all_in" && !close && !pressure && choice!=="raise_big") return null;
  if(choice==="all_in") return "all";
  if(choice==="fold") return threshold!==null && equity<threshold?"price":"fold";
  if(choice==="check") return street==="river" || street==="preflop"?"check":"free";
  if(choice==="call"){
    if(allIn) return "risk";
    return threshold!==null && equity>=threshold?"odds":"call";
  }
  return bet?"bet":"raise";
}
