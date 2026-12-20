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

export function signed(value:number){
  return value>0?"+"+value:String(value);
}
