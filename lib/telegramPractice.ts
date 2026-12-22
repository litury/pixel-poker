import {applyAction, newHand, pot, type GameState} from "./game";
import {botDecision, PROFILES, rivals} from "./game/bots";
import {actionMenu, type ActionOption} from "./poker/spot";
import {rankOf, RANKS, suitOf} from "./poker/cards";
import {evaluate} from "./poker/evaluator";
import {calculate} from "./coach/calculation";
import {heuristicRead} from "./coach/analysis";
import {emptyStats} from "./coach/types";
import {redactGame} from "./room/protocol";
import {dailySpot} from "./daily";

type Button = {text:string; action:string; style?:"primary"|"success"|"danger"};
type Practice = {
  game: GameState;
  mode: "play"|"raise"|"confirm"|"daily";
  confirm?: string;
  day?: string;
  answer?: number;
  hint?: string;
};
const profiles = Object.values(PROFILES);
const seats = ["Вы", ...Object.values(rivals).map(rival=>rival.name)]
  .map((name,index)=>({id:String(index),name,stack:200,isHuman:index===0}));
const stages = {preflop:"Префлоп",flop:"Флоп",turn:"Тёрн",river:"Ривер",showdown:"Вскрытие"};
const hands = ["Старшая карта","Пара","Две пары","Тройка","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш"];
const cards = (_cards:number[])=>_cards.map(card=>RANKS[rankOf(card)].replace("T","10")+"♠♥♦♣"[suitOf(card)]).join("  ");
const button = (_text:string,_action:string,_style?:Button["style"]):Button=>({text:_text,action:_action,style:_style});

function advance(_game:GameState):Practice {
  let game=_game;
  while(!game.handOver && game.toAct!==0){
    const profile=profiles[game.toAct-1];
    game=applyAction(game,botDecision(game,profile));
  }
  return {game,mode:"play"};
}

export function dealPractice(_number=1):Practice {
  return advance(newHand(seats,(_number+2)%seats.length,{handNumber:_number}));
}

function label(_option:ActionOption){
  const {type,amount}=_option.action;
  return {call:"Колл "+_option.cost,check:"Чек",fold:"Сброс",allin:"Олл-ин",raise:"Рейз до "+amount,bet:"Ставка "+amount} [type];
}

function hint(_game:GameState){
  const visible=redactGame(_game,"0");
  const reads=Object.fromEntries(visible.players.slice(1).map(player=>[player.id,heuristicRead(emptyStats(),visible,player.id)]));
  const result=calculate(visible,0,reads);
  const choice=result.menu.find(option=>option.id===result.decision.choice);
  const call=result.menu.find(option=>option.id==="call");
  const odds=call?" · Для колла "+Math.ceil(100*call.cost/(pot(visible)+call.cost))+"%":"";
  return "🤖 <b>"+(choice?label(choice):"Тренер")+"</b> · Эквити ≈"+Math.round(100*result.equity)+"%"+odds;
}

export function practiceScreen(_state:Practice){
  const {game,mode}=_state;
  const hero=game.players[0];
  const rows:Button[][]=[];
  if(mode==="daily"){
    const spot=dailySpot(_state.day!);
    const lines=["<b>Раздача дня</b>","Стол   "+cards(spot.board),"Рука   "+cards(spot.hole),"Банк "+spot.pot+" · Колл "+spot.cost];
    if(_state.answer===undefined){
      lines.push("Спасёт только флеш. Осталась одна карта. Ваш ход?");
      rows.push([button("Сброс","pass","danger"),button("Колл "+spot.cost,"pay","success")]);
    }else{
      lines.push((_state.answer===spot.answer?"Верно! ":"Лучше выбрать ")+(spot.answer?"колл":"сброс")+".",
        "Флеш: 9 из 46 ≈ 19,6%. Для колла нужно "+spot.odds.toFixed(1)+"%.");
    }
    rows.push([button("К столу","back","primary")]);
    return {text:lines.join("\n\n"),rows};
  }
  const lines=["<b>♠ PIXEL POKER</b>   ·   Тренировка №"+game.handNumber,
    "<b>"+stages[game.street]+"</b>   ·   Банк "+pot(game)+"   ·   Стек "+hero.stack,
    "Стол   <b>"+(cards(game.board)||"·   ·   ·   ·   ·")+"</b>",
    "Рука   <b>"+cards(hero.hole)+"</b>"];
  if(game.board.length>=3&&!hero.folded) lines.push(hands[evaluate([...hero.hole,...game.board])>>20]);
  if(game.handOver){
    const net=hero.stack-200;
    const winners=new Set(game.results?.flatMap(result=>result.winners));
    const summary=game.players.filter(player=>winners.has(player.id)).map(player=>
      player.name+(game.street==="showdown"?" "+cards(player.hole):"")).join(" · ");
    lines.push("", "<b>"+(hero.folded?"Пас":net>0?"🏆 Победа":net===0?"В ноль":"Поражение")+"   "+(net>0?"+":"")+net+"</b>", "Банк: "+summary);
    rows.push([button("Ещё раздача","next","success")]);
  }else{
    const menu=actionMenu(game);
    const last=game.history.filter(move=>move.playerId!=="0"&&["bet","raise","allin"].includes(move.type)&&move.street===game.street).at(-1);
    lines.push("",(last?game.players[Number(last.playerId)].name+" ставит до "+last.to+" · ":"")+"В игре "+game.players.filter(player=>!player.folded).length);
    const raises=menu.filter(option=>option.id.startsWith("raise"));
    const all=menu.find(option=>option.id==="all_in"||option.id==="call"&&option.cost===hero.stack);
    if(mode==="confirm"){
      lines.push("Поставить весь стек ("+hero.stack+")?");
      rows.push([button("Назад","back"),button("Олл-ин","commit","danger")]);
    }else if(mode==="raise"){
      if(raises.length) rows.push(raises.map(option=>button("До "+option.action.amount,option.id,"primary")));
      rows.push([button("Назад","back"),...(all?[button("Олл-ин","all_in","danger")]:[])]);
    }else{
      const actions=menu.filter(option=>["fold","check","call"].includes(option.id))
        .map(option=>button(label(option),option.id,option.id==="fold"?"danger":"success"));
      if(raises.length) actions.push(button(game.currentBet?"Рейз":"Ставка","raise","primary"));
      else if(all?.id==="all_in") actions.push(button("Олл-ин","all_in","primary"));
      rows.push(actions);
      if(_state.hint) lines.push(_state.hint);
    }
  }
  if(mode==="play") rows.push([...(game.handOver||_state.hint?[]:[button("💡 Совет","hint")]),button("Раздача дня","daily")]);
  return {text:lines.join("\n"),rows};
}

export function practiceAction(_state:Practice,_action:string):Practice {
  if(!practiceScreen(_state).rows.flat().some(item=>item.action===_action)) throw new Error("Unavailable action");
  const game=_state.game;
  switch(_action){
    case "next": return dealPractice(game.handNumber+1);
    case "back": return {game,mode:"play",hint:_state.hint};
    case "daily": return {..._state,mode:"daily",day:new Date().toISOString().slice(0,10)};
    case "pass": case "pay": return {..._state,answer:Number(_action==="pay")};
    case "hint": return {..._state,hint:hint(game)};
    case "raise": return {..._state,mode:"raise"};
  }
  const id=_action==="commit"?_state.confirm:_action;
  const option=actionMenu(game).find(item=>item.id===id);
  if(!option) throw new Error("Missing option");
  if(option.cost===game.players[0].stack && _action!=="commit") return {..._state,mode:"confirm",confirm:id};
  return advance(applyAction(game,option.action));
}
