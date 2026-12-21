import {rankOf} from "@/lib/poker/cards";
import {evaluate} from "@/lib/poker/evaluator";

const names=["Старшая карта","Пара","Две пары","Тройка","Стрит","Флеш","Фулл-хаус","Каре","Стрит-флеш","Роял-флеш"];

export function bestFive(cards:number[]) {
  const best=evaluate(cards);
  const kept=cards.slice();
  for(const card of cards){
    if(kept.length===5) break;
    const rest=kept.filter(value=>value!==card);
    if(evaluate(rest)===best) kept.splice(kept.indexOf(card),1);
  }
  return kept;
}

export function combinationOf(cards:number[]){
  if(cards.length<5 || cards.some(card=>card<0)) return {level:0,name:"",marked:[] as number[]};
  const five=bestFive(cards);
  const category=evaluate(five)>>20;
  const level=category===8 && five.every(card=>rankOf(card)>=8)?9:category;
  const marked=[1,2,3,7].includes(level)
    ? five.filter(card=>five.some(other=>other!==card && rankOf(other)===rankOf(card)))
    : five;
  return {level,name:names[level],marked};
}

export function improvement(hole:number[],board:number[]){
  if(board.length<3 || hole.length!==2 || hole.some(card=>card<0)) return null;
  const current=combinationOf([...hole,...board]);
  if(board.length===5 && current.level===combinationOf(board).level) return null;
  const previous=board.length===3 ? Number(rankOf(hole[0])===rankOf(hole[1]))
    : combinationOf([...hole,...board.slice(0,-1)]).level;
  return current.level>previous && current.marked.some(card=>hole.includes(card)) ? current : null;
}

export const collectAt=350;
export const cashAt=650;

export function payoutTier(net:number,blind:number){
  if(net<=0) return 0;
  if(net>=blind*75) return 3;
  return net>=blind*25?2:1;
}
