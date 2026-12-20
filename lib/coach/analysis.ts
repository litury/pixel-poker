import { cardToString } from "../poker/cards";
import { ActionEvent, GameState, positionName } from "../game";
import { actionMenu, ActionId, ActionOption, spotFacts, SpotFacts } from "../poker/spot";
import { callingRange, handClass, narrowRange, preflopWidth, Range, topPercentRange } from "../poker/ranges";
import { equityVsRanges,seeded } from "../poker/equity";
import {preflop} from "./preflop";
import {drawInfo} from "./draws";
import { estimateEvs, EvEstimate, evSoftmax, bestByEv, foldProbability } from "../poker/ev";
import type { ActionLine, DecideRequest, DecideResponse, ReadResponse, SessionStats } from "../jev/types";

export const cardsStr = (cs: number[]) => cs.map(cardToString).join(" ");

export function actionLines(s: GameState): ActionLine[] {
  const name = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  return s.history.map((h) => ({
    street: h.street,
    player: name(h.playerId),
    action: describe(h),
    amount: h.type === "fold" || h.type === "check" ? 0 : h.to,
    potAfter: h.potAfter,
  }));
}

function describe(h: ActionEvent): string {
  switch (h.type) {
    case "sb":
      return "posts small blind";
    case "bb":
      return "posts big blind";
    case "allin":
      return "goes all-in to";
    case "raise":
      return "raises to";
    case "bet":
      return "bets";
    case "call":
      return "calls";
    default:
      return h.type + "s";
  }
}

/** What the player did preflop this hand, for choosing their preflop range width. */
function preflopAction(s: GameState, playerId: string): Parameters<typeof preflopWidth>[0] {
  let raisesBefore = 0;
  let result: Parameters<typeof preflopWidth>[0] = "none";
  for (const h of s.history) {
    if (h.street !== "preflop") break;
    const aggressive = h.type === "raise" || h.type === "bet" || (h.type === "allin" && h.to > s.bb);
    if (h.playerId === playerId) {
      if (aggressive) result = raisesBefore === 0 ? "open" : raisesBefore === 1 ? "3bet" : "4bet+";
      else if (h.type === "call") result = raisesBefore === 0 ? "limp" : result === "open" ? "open" : "call";
    }
    if (aggressive) raisesBefore++;
  }
  return result;
}

/** Math-only opponent read, from session stats and this hand's actions. */
export function heuristicRead(stats: SessionStats, s: GameState, playerId: string): ReadResponse {
  const hands = Math.max(1, stats.hands);
  const prior = 4; // shrink towards average with few hands observed
  const vpip = (stats.vpipHands + 0.28 * prior) / (hands + prior);
  const af = (stats.aggressive + 1) / (stats.passive + stats.checks * 0.5 + 1.5);
  // Both map the "average" player (AF ≈ 1, VPIP ≈ 28%) to ~0.5
  const aggression = af / (af + 1);
  const looseness = vpip / (vpip + 0.28);

  const mine = s.history.filter((h) => h.playerId === playerId && h.street !== "preflop");
  const aggro = mine.filter((h) => h.type === "bet" || h.type === "raise" || h.type === "allin").length;
  const calls = mine.filter((h) => h.type === "call").length;
  const pfa = preflopAction(s, playerId);
  let rangeStrength = { none: 0.3, limp: 0.3, call: 0.4, open: 0.45, "3bet": 0.65, "4bet+": 0.8 }[pfa];
  // Aggression from a passive player means more than from a maniac
  rangeStrength += aggro * (0.18 * (1.1 - aggression)) + calls * 0.06;
  const last = s.history.filter((h) => h.playerId === playerId).at(-1);
  const lastAggro = last && (last.type === "bet" || last.type === "raise" || last.type === "allin");
  return {
    aggression,
    looseness,
    rangeStrength: Math.min(0.95, rangeStrength),
    bluffing: lastAggro ? Math.min(0.6, 0.08 + 0.4 * aggression * (1 - Math.min(1, rangeStrength))) : 0.15,
    source: "math",
  };
}

function opponentRange(s: GameState, seat: number, read: ReadResponse, dead: number[], valueOnly = false): Range {
  const p = s.players[seat];
  const width = preflopWidth(preflopAction(s, p.id), read.looseness);
  let r = topPercentRange(width, dead);
  if (s.board.length >= 3) r = narrowRange(r, s.board, read, valueOnly);
  return r;
}

/**
 * Pull style reads (aggression, looseness) towards neutral when few hands have been observed,
 * so two hands of data can't produce an extreme read. Hand-specific reads are left alone.
 */
export function shrinkStyle<T extends { aggression: number; looseness: number }>(read: T, handsObserved: number): T {
  const trust = handsObserved / (handsObserved + 6);
  return {
    ...read,
    aggression: 0.5 + (read.aggression - 0.5) * trust,
    looseness: 0.5 + (read.looseness - 0.5) * trust,
  };
}

export interface Analysis {
  strategy?:ReturnType<typeof preflop>;
  draw:ReturnType<typeof drawInfo>;
  facts: SpotFacts;
  menu: ActionOption[];
  equity: number;
  evs: EvEstimate[];
  request: DecideRequest;
}

export function analyse(s: GameState, heroSeat: number, reads: Record<string, ReadResponse>): Analysis {
  const hero = s.players[heroSeat];
  const facts = spotFacts(s, heroSeat);
  const menu = actionMenu(s);
  const dead = [...hero.hole, ...s.board];
  const opps = s.players.map((p, i) => ({ p, i })).filter(({ p, i }) => i !== heroSeat && !p.folded && !p.sittingOut);
  const ranges: Record<string, Range> = {};
  for (const { p, i } of opps) ranges[p.id] = opponentRange(s, i, reads[p.id], dead);
  const random=seeded(dead.reduce((seed,card)=>seed*53+card,1));
  const { equity } = equityVsRanges(hero.hole, s.board, Object.values(ranges), 9000,random);
  const strategy=s.street==="preflop"?preflop(s,heroSeat,facts,menu,equity):undefined;
  const evs=estimateEvs(menu,facts.pot,equity,equity,opps.map(({p})=>reads[p.id]));
  if(!strategy) for(const option of menu){
    if(!option.id.startsWith("raise") && option.id!=="all_in") continue;
    const target=hero.committed+option.cost;
    const responses=opps.map(({p})=>{
      const cost=Math.min(p.stack,Math.max(0,target-p.committed));
      const fraction=cost/Math.max(1,facts.pot+facts.toCall);
      const fold=p.allIn || !cost?0:Math.min(.9,foldProbability(fraction,reads[p.id])*.8);
      return {fold,cost,covered:cost+p.committed,range:fold?callingRange(ranges[p.id],s.board,1-fold):ranges[p.id]};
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
      const sample=equityVsRanges(hero.hole,s.board,callers.map(entry=>entry.range),Math.ceil(5000*chance)+75,random);
      const share=sample.iterations?sample.equity:equity;
      ev+=chance*(share*total-risk);
      called+=chance*share;
    }
    const estimate=evs.find(entry=>entry.id===option.id)!;
    Object.assign(estimate,{ev,foldEquity:folded,equityIfCalled:called/Math.max(.00001,1-folded)});
  }
  const lines = actionLines(s);

  const request: DecideRequest = {
    hero: {
      cards: cardsStr(hero.hole),
      handClass: handClass(hero.hole[0], hero.hole[1]),
      position: facts.position,
      stack: hero.stack,
    },
    street: s.street,
    board: cardsStr(s.board),
    pot: facts.pot,
    toCall: facts.toCall,
    potOdds: facts.potOdds,
    spr: facts.spr,
    texture: facts.texture?.description ?? null,
    equity,
    opponents: opps.map(({ p, i }) => ({
      name: p.name,
      position: positionName(s, i),
      stack: p.stack,
      read: reads[p.id],
      thisHand: lines.filter((l) => l.player === p.name).map((l) => `${l.street}: ${l.action}${l.amount ? " " + l.amount : ""}`),
    })),
    history: lines,
    options: menu.map((o) => {
      const e = evs.find((x) => x.id === o.id)!;
      return { id: o.id, label: o.label, cost: o.cost, evChips: e.ev, foldEquity: e.foldEquity, equityIfCalled: e.equityIfCalled };
    }),
  };
  return { facts, menu, equity, evs, request,strategy,draw:drawInfo(hero.hole,s.board) };
}

export function mathDecision(a: Analysis): DecideResponse {
  if(a.strategy) return a.strategy.decision;
  const probs = evSoftmax(a.evs, a.facts.pot);
  const top = bestByEv(a.evs);
  const check=a.evs.find(entry=>entry.id==="check");
  const best=check && top.ev-check.ev<=Math.max(.15,a.facts.pot*.04)?check:top;
  if(best!==top) [probs[best.id],probs[top.id]]=[probs[top.id],probs[best.id]];
  return {
    source: "math",
    choice: best.id,
    probabilities: probs as DecideResponse["probabilities"],
    confidence: probs[best.id],
  };
}

export type Grade = "Best" | "Good" | "Questionable" | "Mistake";

export function decisionGrade(options:ReadonlyArray<{id:ActionId;ev?:number}>,pot:number,probabilities:Partial<Record<ActionId,number>>,choice:ActionId,chosen:ActionId):Grade {
  if(choice===chosen) return "Best";
  const target=options.find(option=>option.id===choice)?.ev;
  const actual=options.find(option=>option.id===chosen)?.ev;
  if(target==null || actual==null) return grade(probabilities,chosen);
  const gap=target-actual;
  if(gap<=0) return "Best";
  if(gap<=Math.max(.15,pot*.04)) return "Good";
  return gap<=Math.max(.5,pot*.12)?"Questionable":"Mistake";
}

/** Grade a choice relative to the coach's probability for the top action. */
export function grade(probabilities: Partial<Record<ActionId, number>>, chosen: ActionId): Grade {
  const top = Math.max(...Object.values(probabilities).map((v) => v ?? 0));
  const p = probabilities[chosen] ?? 0;
  const ratio = top > 0 ? p / top : 0;
  if (ratio >= 0.8) return "Best";
  if (ratio >= 0.4) return "Good";
  if (ratio >= 0.12) return "Questionable";
  return "Mistake";
}

/** Map a custom slider raise onto the closest menu option (for grading). */
export function closestOption(menu: ActionOption[], raiseTo: number, maxTo: number): ActionId {
  if (raiseTo >= maxTo) return "all_in";
  const raises = menu.filter((o) => o.action.amount !== undefined);
  if (!raises.length) return "all_in";
  const largest=Math.max(...raises.map(option=>option.action.amount!));
  if(raiseTo>largest && maxTo-raiseTo<raiseTo-largest) return "all_in";
  return raises.reduce((a, b) =>
    Math.abs((b.action.amount ?? 0) - raiseTo) < Math.abs((a.action.amount ?? 0) - raiseTo) ? b : a
  ).id;
}
