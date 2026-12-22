import type { GameState, HoldemEngine } from "./contracts";
import * as holdem from "./parts";

const ENGINE: HoldemEngine = holdem;

export const { newHand, legalActions, applyAction, pot, payout, buildPots, positionName } = ENGINE;
export function applyTimeout(_game:GameState){
  const next=applyAction(_game,{type:legalActions(_game).canCheck?"check":"fold"});
  next.history[_game.history.length].timedOut=true;
  return next;
}
export type { ActionEvent, GameState, PlayerAction } from "./contracts";
