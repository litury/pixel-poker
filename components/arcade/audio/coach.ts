import type {ActionId} from "@/lib/poker/spot";
import type {Mix} from "./index";

const counts={suitedPass:4,opening:5,drawCheck:3,fold:10,price:10,check:10,free:8,call:10,odds:8,raise:10,bet:10,all:6,risk:4,good:4,preflop:3,flop:3,turn:3,river:3};
export {counts};
export type Topic=keyof typeof counts;
const last=new Map<Topic,number>();

export function clip(_topic:Topic){
  const previous=last.get(_topic);
  const count=counts[_topic];
  const index=previous===undefined?Math.floor(Math.random()*count):(previous+1+Math.floor(Math.random()*(count-1)))%count;
  last.set(_topic,index);
  return _topic+"-"+index;
}

export function topicFor(_mode:Mix["mode"],_choice:ActionId,_equity:number,_threshold:number|null,_street:string,_allIn:boolean,_bet:boolean):Topic|null{
  if(_mode==="off") return null;
  const close=_threshold!==null && Math.abs(_equity-_threshold)<.055;
  const pressure=_threshold!==null && _threshold>=.33 && _street!=="preflop";
  if(_mode==="important" && !_allIn && _choice!=="all_in" && !close && !pressure && _choice!=="raise_big") return null;
  if(_choice==="all_in") return "all";
  if(_choice==="fold") return _threshold!==null && _equity<_threshold?"price":"fold";
  if(_choice==="check") return _street==="river" || _street==="preflop"?"check":"free";
  if(_choice==="call"){
    if(_allIn) return "risk";
    return _threshold!==null && _equity>=_threshold?"odds":"call";
  }
  return _bet?"bet":"raise";
}
