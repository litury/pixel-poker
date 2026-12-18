import type { HoldemEngine } from "./contracts";
import * as holdem from "./parts/holdem";

const ENGINE: HoldemEngine = holdem;

export const { newHand, legalActions, applyAction, pot, payout, buildPots, positionName } = ENGINE;
export type { ActionEvent, ActionType, GameState, HoldemEngine, LegalActions, NewHandOptions, Player, PlayerAction, PotResult, Street } from "./contracts";
