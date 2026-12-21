import {payout,type GameState} from "@/lib/game";
import {redactGame} from "@/lib/room/protocol";
import {categoryName,evaluate} from "@/lib/poker/evaluator";
import {cardsStr} from "@/lib/coach/analysis";
import {emptyStats,type SessionStats} from "@/lib/jev/types";
import type { Replay } from "@/lib/training/archive";

export function updateStats(game:GameState,stats:Record<string,SessionStats>){
  const next = { ...stats };
  for (const p of game.players) {
    if (p.sittingOut) continue;
    const s = { ...(next[p.id] ?? emptyStats()), showdowns: [...(next[p.id]?.showdowns ?? [])] };
    const mine = game.history.filter((h) => h.playerId === p.id);
    s.hands++;
    const pre = mine.filter((h) => h.street === "preflop");
    if (pre.some((h) => ["call", "raise", "bet", "allin"].includes(h.type))) s.vpipHands++;
    if (pre.some((h) => ["raise", "bet"].includes(h.type) || (h.type === "allin" && h.to > game.bb))) s.pfrHands++;
    for (const h of mine) {
      if (h.type === "bet" || h.type === "raise" || h.type === "allin") s.aggressive++;
      else if (h.type === "call") s.passive++;
      else if (h.type === "check") s.checks++;
      else if (h.type === "fold") s.folds++;
    }
    if (game.street === "showdown" && !p.folded) {
      const lastAgg = mine.filter((h) => ["bet", "raise", "allin"].includes(h.type)).at(-1);
      s.showdowns.push(
        `${cardsStr(p.hole)} (${categoryName(evaluate([...p.hole, ...game.board]))})${lastAgg ? ` after betting the ${lastAgg.street}` : " after only calling/checking"}`
      );
    }
    next[p.id] = s;
  }
  return next;
}

export function buildReplay(game:GameState,hero:GameState["players"][number],heroStackAtStart:number):Replay{
  const names=Object.fromEntries(game.players.map(player=>[player.id,player===hero?"Вы":player.name]));
  return {
    outcome:hero.folded?"Пас":game.results?.some(result=>result.winners.length>1 && result.winners.includes(hero.id))?"Делёж":hero.stack>heroStackAtStart?"Победа":hero.stack<heroStackAtStart?"Потеря":"В ноль",
    results:game.results,
    shown:game.street==="showdown"?Object.fromEntries(redactGame(game,null).players.filter(player=>!player.folded && player.hole.every(card=>card>=0)).map(player=>[player.id,player.hole])):{},
    hole:[...hero.hole],board:[...game.board],moves:game.history.map(event=>({...event})),names,
    paid:game.players.flatMap(player=>{
      const amount=(game.results??[]).reduce((sum,result)=>sum+payout(result,player.id),0);
      return amount?[names[player.id]+" "+amount]:[];
    }),
  };
}
