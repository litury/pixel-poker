import { cardToString } from "../poker/cards";
import { GameState } from "../game";
import { actionMenu, ActionId, ActionOption, spotFacts, SpotFacts } from "../poker/spot";
import { callingRange, narrowRange, preflopWidth, Range, topPercentRange } from "../poker/ranges";
import { equityVsRanges,seeded } from "../poker/equity";
import {preflop} from "./preflop";
import {drawInfo} from "./draws";
import { estimateEvs, EvEstimate, evSoftmax, bestByEv, foldProbability } from "../poker/ev";
import type { DecideResponse, ReadResponse, SessionStats } from "./types";

export const cardsStr = (_cs: number[]) => _cs.map(cardToString).join(" ");

/** What the player did preflop this hand, for choosing their preflop range width. */
function preflopAction(_s: GameState, _playerId: string): Parameters<typeof preflopWidth>[0] {
  let raisesBefore = 0;
  let result: Parameters<typeof preflopWidth>[0] = "none";
  for (const h of _s.history) {
    if (h.street !== "preflop") break;
    const aggressive = h.type === "raise" || h.type === "bet" || (h.type === "allin" && h.to > _s.bb);
    if (h.playerId === _playerId) {
      if (aggressive) result = raisesBefore === 0 ? "open" : raisesBefore === 1 ? "3bet" : "4bet+";
      else if (h.type === "call") result = raisesBefore === 0 ? "limp" : result === "open" ? "open" : "call";
    }
    if (aggressive) raisesBefore++;
  }
  return result;
}

/** Math-only opponent read, from session stats and this hand's actions. */
export function heuristicRead(_stats: SessionStats, _s: GameState, _playerId: string): ReadResponse {
  const hands = Math.max(1, _stats.hands);
  const prior = 4; // shrink towards average with few hands observed
  const vpip = (_stats.vpipHands + 0.28 * prior) / (hands + prior);
  const af = (_stats.aggressive + 1) / (_stats.passive + _stats.checks * 0.5 + 1.5);
  // Both map the "average" player (AF ≈ 1, VPIP ≈ 28%) to ~0.5
  const aggression = af / (af + 1);
  const looseness = vpip / (vpip + 0.28);

  const mine = _s.history.filter((h) => h.playerId === _playerId && h.street !== "preflop");
  const aggro = mine.filter((h) => h.type === "bet" || h.type === "raise" || h.type === "allin").length;
  const calls = mine.filter((h) => h.type === "call").length;
  const pfa = preflopAction(_s, _playerId);
  let rangeStrength = { none: 0.3, limp: 0.3, call: 0.4, open: 0.45, "3bet": 0.65, "4bet+": 0.8 }[pfa];
  // Aggression from a passive player means more than from a maniac
  rangeStrength += aggro * (0.18 * (1.1 - aggression)) + calls * 0.06;
  const last = _s.history.filter((h) => h.playerId === _playerId).at(-1);
  const lastAggro = last && (last.type === "bet" || last.type === "raise" || last.type === "allin");
  return {
    aggression,
    looseness,
    rangeStrength: Math.min(0.95, rangeStrength),
    bluffing: lastAggro ? Math.min(0.6, 0.08 + 0.4 * aggression * (1 - Math.min(1, rangeStrength))) : 0.15,
    source: "math",
  };
}

function opponentRange(_s: GameState, _seat: number, _read: ReadResponse, _dead: number[], _valueOnly = false): Range {
  const p = _s.players[_seat];
  const width = preflopWidth(preflopAction(_s, p.id), _read.looseness);
  let r = topPercentRange(width, _dead);
  if (_s.board.length >= 3) r = narrowRange(r, _s.board, _read, _valueOnly);
  return r;
}

export interface Analysis {
  strategy?:ReturnType<typeof preflop>;
  draw:ReturnType<typeof drawInfo>;
  facts: SpotFacts;
  menu: ActionOption[];
  equity: number;
  evs: EvEstimate[];
}

export function analyse(_s: GameState, _heroSeat: number, _reads: Record<string, ReadResponse>): Analysis {
  const hero = _s.players[_heroSeat];
  const facts = spotFacts(_s, _heroSeat);
  const menu = actionMenu(_s);
  const dead = [...hero.hole, ..._s.board];
  const opps = _s.players.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== _heroSeat && !p.folded && !p.sittingOut);
  const ranges: Record<string, Range> = {};
  for (const { p, i } of opps) ranges[p.id] = opponentRange(_s, i, _reads[p.id], dead);
  const random=seeded(dead.reduce((seed,card)=>seed*53+card,1));
  const { equity } = equityVsRanges(hero.hole, _s.board, Object.values(ranges), 9000,random);
  const strategy=_s.street==="preflop"?preflop(_s,_heroSeat,facts,menu,equity):undefined;
  const evs=estimateEvs(menu,facts.pot,equity,equity,opps.map(({p})=>_reads[p.id]));
  if(!strategy) for(const option of menu){
    if(!option.id.startsWith("raise") && option.id!=="all_in") continue;
    const target=hero.committed+option.cost;
    const responses=opps.map(({p})=>{
      const cost=Math.min(p.stack,Math.max(0,target-p.committed));
      const fraction=cost/Math.max(1,facts.pot+facts.toCall);
      const fold=p.allIn || !cost?0:Math.min(.9,foldProbability(fraction,_reads[p.id])*.8);
      return {fold,cost,covered:cost+p.committed,range:fold?callingRange(ranges[p.id],_s.board,1-fold):ranges[p.id]};
    });
    let ev=0;
    let called=0;
    let folded=0;
    for(let mask=0;mask<2**responses.length;mask++){
      const chance=responses.reduce((weight,response,index)=>weight*((mask & (1<<index))?1-response.fold:response.fold),1);
      if(!chance) continue;
      if(!mask){
        folded=chance;
        ev+=chance*facts.pot;
        continue;
      }
      const callers=responses.filter((_,index)=>mask & (1<<index));
      const risk=Math.max(0,Math.min(option.cost,Math.max(...callers.map(entry=>entry.covered))-hero.committed));
      const total=facts.pot+risk+callers.reduce((sum,entry)=>sum+entry.cost,0);
      const sample=equityVsRanges(hero.hole,_s.board,callers.map(entry=>entry.range),Math.ceil(5000*chance)+75,random);
      const share=sample.iterations?sample.equity:equity;
      ev+=chance*(share*total-risk);
      called+=chance*share;
    }
    const estimate=evs.find(entry=>entry.id===option.id)!;
    Object.assign(estimate,{ev,foldEquity:folded,equityIfCalled:called/Math.max(.00001,1-folded)});
  }
  return { facts, menu, equity, evs, strategy,draw:drawInfo(hero.hole,_s.board) };
}

export function mathDecision(_a: Analysis): DecideResponse {
  if(_a.strategy) return _a.strategy.decision;
  const probs = evSoftmax(_a.evs, _a.facts.pot);
  const top = bestByEv(_a.evs);
  const check=_a.evs.find(entry=>entry.id==="check");
  const best=check && top.ev-check.ev<=Math.max(.15,_a.facts.pot*.04)?check:top;
  if(best!==top) [probs[best.id],probs[top.id]]=[probs[top.id],probs[best.id]];
  return {
    source: "math",
    choice: best.id,
    probabilities: probs as DecideResponse["probabilities"],
    confidence: probs[best.id],
  };
}

export type Grade = "Best" | "Good" | "Questionable" | "Mistake";

export function decisionGrade(_options:ReadonlyArray<{id:ActionId;ev?:number}>,_pot:number,_probabilities:Partial<Record<ActionId,number>>,_choice:ActionId,_chosen:ActionId):Grade {
  if(_choice===_chosen) return "Best";
  const target=_options.find(option=>option.id===_choice)?.ev;
  const actual=_options.find(option=>option.id===_chosen)?.ev;
  if(target==null || actual==null) return grade(_probabilities,_chosen);
  const gap=target-actual;
  if(gap<=0) return "Best";
  if(gap<=Math.max(.15,_pot*.04)) return "Good";
  return gap<=Math.max(.5,_pot*.12)?"Questionable":"Mistake";
}

/** Grade a choice relative to the coach's probability for the top action. */
export function grade(_probabilities: Partial<Record<ActionId, number>>, _chosen: ActionId): Grade {
  const top = Math.max(...Object.values(_probabilities).map((v) => v ?? 0));
  const p = _probabilities[_chosen] ?? 0;
  const ratio = top > 0 ? p / top : 0;
  if (ratio >= 0.8) return "Best";
  if (ratio >= 0.4) return "Good";
  if (ratio >= 0.12) return "Questionable";
  return "Mistake";
}

/** Map a custom slider raise onto the closest menu option (for grading). */
export function closestOption(_menu: ActionOption[], _raiseTo: number, _maxTo: number): ActionId {
  if (_raiseTo >= _maxTo) return "all_in";
  const raises = _menu.filter((o) => o.action.amount !== undefined);
  if (!raises.length) return "all_in";
  const largest=Math.max(...raises.map(option=>option.action.amount!));
  if(_raiseTo>largest && _maxTo-_raiseTo<_raiseTo-largest) return "all_in";
  return raises.reduce((a, b) =>
    Math.abs((b.action.amount ?? 0) - _raiseTo) < Math.abs((a.action.amount ?? 0) - _raiseTo) ? b : a
  ).id;
}
