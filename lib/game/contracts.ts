import type { Card } from "../poker/cards";

export type Street = "preflop" | "flop" | "turn" | "river" | "showdown";
export type ActionType = "fold" | "check" | "call" | "bet" | "raise" | "allin";

export interface Player {
  id: string;
  name: string;
  stack: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  committed: number;
  totalCommitted: number;
  needsToAct: boolean;
  isHuman: boolean;
  sittingOut: boolean;
}

export interface ActionEvent {
  timedOut?:boolean;
  street: Street;
  playerId: string;
  type: ActionType | "sb" | "bb";
  to: number;
  added: number;
  potAfter: number;
}

export interface PotResult {
  amount: number;
  eligible: string[];
  winners: string[];
}

export interface GameState {
  players: Player[];
  button: number;
  sb: number;
  bb: number;
  street: Street;
  board: Card[];
  deck: Card[];
  toAct: number;
  currentBet: number;
  minRaise: number;
  history: ActionEvent[];
  handOver: boolean;
  results: PotResult[] | null;
  handNumber: number;
}

export interface PlayerAction {
  type: ActionType;
  amount?: number;
}

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
  isBet: boolean;
}

export interface NewHandOptions {
  sb?: number;
  bb?: number;
  deck?: Card[];
  handNumber?: number;
}

export interface HoldemEngine {
  newHand(_seats: Pick<Player, "id" | "name" | "stack" | "isHuman">[], _button: number, _options?: NewHandOptions): GameState;
  legalActions(_state: GameState): LegalActions;
  applyAction(_state: GameState, _action: PlayerAction): GameState;
  pot(_state: GameState): number;
  payout(_result: PotResult, _id: string): number;
  buildPots(_players: Player[]): { amount: number; eligible: string[] }[];
  positionName(_state: GameState, _seat: number): string;
}
