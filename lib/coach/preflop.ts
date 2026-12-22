import type {GameState} from "../game";
import type {DecideResponse} from "./types";
import type {ActionId,ActionOption,SpotFacts} from "../poker/spot";
import {handClass,HAND_CLASSES} from "../poker/ranges";

const groups=[
  "AA KK QQ AKs AKo",
  "JJ TT AQs AQo AJs KQs",
  "99 88 77 66 ATs A9s A5s A4s KJs KTs QJs QTs JTs T9s AJo KQo",
  "55 44 A8s A7s A6s A3s A2s K9s Q9s J9s 98s 87s ATo KJo QJo",
  "33 22 K8s K7s K6s K5s Q8s J8s T8s 97s 86s 76s 65s 54s A9o A8o KTo QTo JTo",
  "K4s K3s K2s Q7s Q6s Q5s Q4s J7s J6s T7s T6s 96s 95s 85s 75s 64s 53s 43s A7o A6o A5o A4o A3o A2o K9o K8o Q9o J9o T9o 98o",
  "Q3s Q2s J5s J4s J3s J2s T5s T4s 94s 84s 74s 63s 52s 42s 32s K7o K6o K5o K4o K3o K2o Q8o Q7o J8o T8o 97o 87o 76o 65o",
].map(group=>new Set(group.split(" ")));

export const openingChart=new Map(HAND_CLASSES.map(({cls})=>{
  const tier=groups.findIndex(group=>group.has(cls));
  return [cls,tier<0?7:tier];
}));
const seats:Record<string,number>={UTG:2,HJ:3,CO:4,BTN:5,SB:4,"BTN/SB":6,BB:5};
export const positions:Record<string,string>={UTG:"Первая",HJ:"Средняя",CO:"Перед дилером",BTN:"Дилер",SB:"Малый блайнд",BB:"Большой блайнд","BTN/SB":"Дилер · МБ"};

export function preflop(_game:GameState,_seat:number,_facts:SpotFacts,_menu:ActionOption[],_equity:number){
  const hero=_game.players[_seat];
  const cls=handClass(hero.hole[0],hero.hole[1]);
  const tier=openingChart.get(cls)??7;
  const opponents=_game.players.filter(player=>player!==hero && !player.folded && !player.sittingOut);
  const depth=Math.min(hero.committed+hero.stack,Math.max(...opponents.map(player=>player.committed+player.stack)))/_game.bb;
  let previousBet=_game.bb;
  const raises=_game.history.filter(event=>{
    if(event.to<=previousBet) return false;
    previousBet=event.to;
    return true;
  });
  const limps=_game.history.filter(event=>event.type==="call").length;
  const blind=_facts.position==="BB";
  const blindDuel=_facts.position==="SB" && opponents.length===1 && !limps;
  const limit=(seats[_facts.position]??2)-Math.min(2,limps)-(depth<20?1:0);
  const has=(_id:ActionId)=>_menu.some(option=>option.id===_id);
  const passive=has("check")?"check":"fold";
  const playable=has("call")?"call":passive;
  const normal=has("raise_small")?"raise_small":has("all_in")?"all_in":playable;
  const aggressive=has("raise_medium") && depth>25?"raise_medium":normal;
  const short=depth<=12 && (hero.stack+hero.committed)/_game.bb<=14;
  const jam=has("all_in") && short?"all_in":normal;
  const odds=_facts.potOdds??0;
  const premium=cls==="AA" || cls==="KK";
  const facing=_game.currentBet/_game.bb;
  let choice:ActionId=passive;
  let reason="";
  if(!raises.length){
    if(tier<=Math.max(1,limit)) choice=short?jam:limps?aggressive:normal;
    else if(blindDuel && depth>=15 && tier<=6 && _equity>=odds+.08) choice=playable;
    else if(!has("all_in") && _equity>=odds+.02) choice=playable;
    else if(limps && tier<=limit+1 && depth>=30 && (cls.endsWith("s") || cls.length===2)) choice=playable;
    reason=choice==="check"?"Блайнд уже внесён. Смотрим флоп бесплатно.":
      choice==="fold"?cls.endsWith("s")?"Карты одной масти, но для этой позиции рука слаба.":"В этой позиции лучше дождаться руки сильнее.":
      choice==="all_in"?"Короткий стек и сильная для этой позиции рука.":
      choice==="call"?(blindDuel?"Остался только ББ. Можно недорого уравнять.":"Цена входа подходит для этой руки."):
      limps?"Уже были коллы. Можно повысить ставку сильнее.":"С этой рукой можно первым повысить ставку.";
  }else if(!has("all_in") || facing>12 || raises.length>=3){
    const commit=premium || (tier===0 && (depth<=40 || facing<=15)) || _equity>=odds+.035;
    choice=!commit?passive:premium && has("all_in")?(short || facing>=depth*.25?"all_in":aggressive):playable;
    reason=choice==="fold"?"Для этой руки колл слишком дорог.":choice==="call"?"С этой рукой можно уравнять ставку.":"Сильная пара против крупной ставки.";
  }else{
    const defend=raises.length>1 || facing>5?1:blind && facing<=2.5?5:facing<=3?3:2;
    if(tier===0 || (tier===1 && raises.length===1 && facing<=3 && !short)) choice=short?jam:aggressive;
    else if(tier<=defend && (depth>18 || tier<=1 || odds<.23)) choice=playable;
    reason=choice==="fold"?"После рейза нужна рука сильнее.":
      choice==="call"?"Можно ответить на рейз без нового повышения.":"Сильная рука для повторного повышения.";
  }
  const weights=_menu.map(option=>{
    if(option.id===choice) return 1;
    if(choice.startsWith("raise") && option.id.startsWith("raise")) return option.id==="raise_big" ? .5 : .8;
    if(blindDuel && choice==="call" && option.id===normal && normal!=="all_in") return .5;
    if(!raises.length && tier===limit+1 && option.id===normal && normal!=="all_in") return .35;
    if(raises.length && option.id==="call" && choice.startsWith("raise")) return .48;
    if(raises.length && Math.abs(_equity-odds)<.045 && ["call","fold"].includes(option.id) && !premium) return .45;
    return .04;
  });
  const sum=weights.reduce((total,value)=>total+value,0);
  const probabilities=Object.fromEntries(_menu.map((option,index)=>[option.id,weights[index]/sum]));
  const decision:DecideResponse={source:"math",choice,probabilities,confidence:probabilities[choice]};
  return {decision,reason,cls,depth:Math.round(depth),raises:raises.length};
}
