import type { ActionId } from "../poker/spot";
import type { OpponentRead } from "../poker/ranges";

export interface SessionStats {
  hands: number;
  vpipHands: number;
  /** Bets + raises (postflop and preflop). */
  aggressive: number;
  /** Calls. */
  passive: number;
  checks: number;
}

export const emptyStats = (): SessionStats => ({
  hands: 0,
  vpipHands: 0,
  aggressive: 0,
  passive: 0,
  checks: 0,
});

export interface ReadResponse extends OpponentRead {
  /** 0 = nit, 1 = plays nearly everything. */
  looseness: number;
  source: "math";
}

export interface DecideResponse {
  source: "math";
  choice: ActionId;
  probabilities: Partial<Record<ActionId, number>>;
  confidence: number;
}
