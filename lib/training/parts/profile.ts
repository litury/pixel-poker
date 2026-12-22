import type { Grade } from "../../coach/analysis";

export const badges = ["Первая победа","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш","Серия в плюсе"];
export const avatarCosts=[0,25,75,125,200,300];
const utcDay=()=>new Date().toISOString().slice(0,10);

export function newProfile(_day=utcDay()) {
  return {day: _day,hands:0,wins:0,net:0,xp:0,today:0,todayWins:0,avatar:0,
    earned:[] as number[],reviews:{} as Record<string,{total:number;missed:number}>};
}
export type Profile=ReturnType<typeof newProfile>;

const tips:Record<string,string>={
  preflop:"До флопа учитывайте свою позицию.",
  flop:"На флопе сравните шансы и цену колла.",
  turn:"На тёрне осталась одна карта до ривера.",
  river:"На ривере рука уже не усилится.",
};

export function trainingTip(_reviews:Profile["reviews"]){
  const focus=Object.entries(_reviews)
    .filter(([street,stats])=>Object.hasOwn(tips,street) && stats.total>=4 && stats.missed>=2 && stats.missed/stats.total>=.25)
    .sort(([,left],[,right])=>right.missed/right.total-left.missed/left.total)[0];
  return focus ? {street:focus[0],...focus[1],text:tips[focus[0]]} : null;
}

export function daily(_profile:Profile,_day=utcDay()){
  return _profile.day===_day?_profile:{..._profile,day: _day,today:0,todayWins:0};
}

export function progress(_profile:Profile,_net:number,_category:number,_seriesWon:boolean,
  _decisions:{street:string;grade:Grade}[],_day=utcDay()):Profile {
  const current=daily(_profile,_day);
  const won=Number(_net>0);
  const today=current.today+1;
  const todayWins=current.todayWins+won;
  const bonus=(today===5?25:0)+(won && todayWins===2?25:0);
  const earned=new Set(current.earned);
  if(won) earned.add(0);
  if(_category>=4 && _category<=8) earned.add(_category-3);
  if(_seriesWon) earned.add(6);
  const reviews={...current.reviews};
  for(const {street,grade} of _decisions){
    const previous=reviews[street]??{total:0,missed:0};
    reviews[street]={total:previous.total+1,missed:previous.missed+Number(grade==="Mistake")};
  }
  return {...current,today,todayWins,hands:current.hands+1,wins:current.wins+won,net:current.net+_net,
    xp:current.xp+5+won*5+bonus,earned:[...earned],reviews};
}
