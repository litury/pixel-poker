import {payout,type GameState} from "@/lib/game";
import {redactGame} from "@/lib/room/protocol";
import {emptyStats,type SessionStats} from "@/lib/coach/types";
import type { Replay } from "@/lib/training/archive";

export function updateStats(_game:GameState,_stats:Record<string,SessionStats>){
  const next = { ..._stats };
  for (const p of _game.players) {
    if (p.sittingOut) continue;
    const s = { ...(next[p.id] ?? emptyStats()) };
    const mine = _game.history.filter((h) => h.playerId === p.id);
    s.hands++;
    const pre = mine.filter((h) => h.street === "preflop");
    if (pre.some((h) => ["call", "raise", "bet", "allin"].includes(h.type))) s.vpipHands++;
    for (const h of mine) {
      if (h.type === "bet" || h.type === "raise" || h.type === "allin") s.aggressive++;
      else if (h.type === "call") s.passive++;
      else if (h.type === "check") s.checks++;
    }
    next[p.id] = s;
  }
  return next;
}

export function buildReplay(_game:GameState,_hero:GameState["players"][number],_heroStackAtStart:number):Replay{
  const names=Object.fromEntries(_game.players.map(player=>[player.id,player===_hero?"Вы":player.name]));
  return {
    outcome:_hero.folded?"Пас":_game.results?.some(result=>result.winners.length>1 && result.winners.includes(_hero.id))?"Делёж":_hero.stack>_heroStackAtStart?"Победа":_hero.stack<_heroStackAtStart?"Потеря":"В ноль",
    results:_game.results,
    shown:_game.street==="showdown"?Object.fromEntries(redactGame(_game,null).players.filter(player=>!player.folded && player.hole.every(card=>card>=0)).map(player=>[player.id,player.hole])):{},
    hole:[..._hero.hole],board:[..._game.board],moves:_game.history.map(event=>({...event})),names,
    paid:_game.players.flatMap(player=>{
      const amount=(_game.results??[]).reduce((sum,result)=>sum+payout(result,player.id),0);
      return amount?[names[player.id]+" "+amount]:[];
    }),
  };
}
