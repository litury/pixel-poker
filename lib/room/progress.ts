import type {Rank} from "./league";

export const INITIAL_CHIPS=2000;
export const DAILY_REFILLS=2;
export const rankedTable={stack:500,sb:2,bb:5};
export const DAILY_CHIPS=100;
export type ChipEntry={kind:"start"|"daily"|"refill"|"manual"|"auto"|"carry"|"duel";amount:number;hand?:number;at:string};
export const deepTable={unlock:2500,stack:500,sb:2,bb:5};
export type Wallet={balance:number;reserved:number;refills:number;peak:number;biggestPot:number;today:number;played:number;entries:ChipEntry[]};
export type ChipRank=Rank & {balance:number;profit:number;guest:boolean};
export type ChipBoard={rows:ChipRank[];mine?:ChipRank;balances:Record<string,number>};

export const chips=(_amount:number)=>_amount.toLocaleString("ru-RU");
export const percent=(_value:number)=>Math.round(_value*100)+"%";

export type QuickStats={
  hands:number;
  net:number;
  today:number;
  week:number;
  best:number|null;
  last:number;
  lastHands:number;
  trend:number[];
};

export type QuickProgress={manual:QuickStats;auto:QuickStats};

export function signed(_value:number){
  return _value>0?"+"+_value:String(_value);
}
