import {rankOf} from "@/lib/poker/cards";
import {evaluate} from "@/lib/poker/evaluator";

const names=["Старшая карта","Пара","Две пары","Тройка","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш","Роял-флеш"];

export function bestFive(_cards:number[]) {
  const best=evaluate(_cards);
  const kept=_cards.slice();
  for(const card of _cards){
    if(kept.length===5) break;
    const rest=kept.filter(value=>value!==card);
    if(evaluate(rest)===best) kept.splice(kept.indexOf(card),1);
  }
  return kept;
}

export function combinationOf(_cards:number[]){
  if(_cards.length<5 || _cards.some(card=>card<0)) return {level:0,name:"",marked:[] as number[]};
  const five=bestFive(_cards);
  const category=evaluate(five)>>20;
  const level=category===8 && five.every(card=>rankOf(card)>=8)?9:category;
  const marked=[1,2,3,7].includes(level)
    ? five.filter(card=>five.some(other=>other!==card && rankOf(other)===rankOf(card)))
    : five;
  return {level,name:names[level],marked};
}

export function improvement(_hole:number[],_board:number[]){
  if(_board.length<3 || _hole.length!==2 || _hole.some(card=>card<0)) return null;
  const current=combinationOf([..._hole,..._board]);
  if(_board.length===5 && current.level===combinationOf(_board).level) return null;
  const previous=_board.length===3 ? Number(rankOf(_hole[0])===rankOf(_hole[1]))
    : combinationOf([..._hole,..._board.slice(0,-1)]).level;
  return current.level>previous && current.marked.some(card=>_hole.includes(card)) ? current : null;
}

export const collectAt=350;
export const cashAt=650;

export function payoutTier(_net:number,_blind:number){
  if(_net<=0) return 0;
  if(_net>=_blind*75) return 3;
  return _net>=_blind*25?2:1;
}
