import {fullDeck,rankOf,suitOf} from "../poker/cards";
import {evaluate} from "../poker/evaluator";

export function drawInfo(_hole:number[],_board:number[]){
  if(_hole.length!==2 || (_board.length!==3 && _board.length!==4)) return null;
  const known=[..._hole,..._board];
  const made=evaluate(known)>>20;
  if(made>=5) return null;
  const available=fullDeck().filter(card=>!known.includes(card));
  const flush=available.filter(card=>_hole.some(own=>suitOf(own)===suitOf(card)) &&
    known.filter(value=>suitOf(value)===suitOf(card)).length===4);
  const straight=made>=4?[]:available.filter(card=>{
    const next=[..._board,card];
    return (evaluate([...known,card])>>20)===4 && (next.length<5 || (evaluate(next)>>20)!==4);
  });
  const outs=new Set([...flush,...straight]).size;
  if(!outs) return null;
  const ranks=new Set(straight.map(rankOf)).size;
  const label=flush.length?(straight.length?"Флеш или стрит":"Флеш-дро"):ranks>1?"Стрит-дро":"Гатшот";
  const left=available.length;
  const probability=1-(left-outs)/left*(_board.length===3?(left-outs-1)/(left-1):1);
  return {label,outs,percent:Math.round(probability*100)};
}
