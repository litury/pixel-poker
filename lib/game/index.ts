import type { GameState, HoldemEngine } from "./contracts";
import * as holdem from "./parts/holdem";

const ENGINE: HoldemEngine = holdem;

export const { newHand, legalActions, applyAction, pot, payout, buildPots, positionName } = ENGINE;
export function applyTimeout(game:GameState){
  const next=applyAction(game,{type:legalActions(game).canCheck?"check":"fold"});
  next.history[game.history.length].timedOut=true;
  return next;
}
export type { ActionEvent, GameState, PlayerAction } from "./contracts";
