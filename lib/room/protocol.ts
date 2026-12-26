import type { GameState, PlayerAction } from "../game";
import type { Personality } from "../game/bots";

export const MAX_SEATS = 6;
export const START_STACK = 200;
export const TURN_SECONDS = 15;
export const DUEL_SECONDS = 20;
export const PRIVATE_SECONDS = 30;
export const NEXT_HAND_MS = 3200;
export const QUICK_HAND_MS = 2000;
/** Placeholder for a card the viewer isn't allowed to see. */
const HIDDEN_CARD = -1;

export interface TableProfile {
  platform:"web"|"telegram"|"vk"|"android"|"ios";
  displayName?:string;
  photo?:string;
}

export interface RoomSeat {
  leagueStats?: { rating: number; games: number; wins: number; saved: boolean };
  reconnectUntil?: number;
  profile?:TableProfile;
  /** Public seat id, also used as the engine player id. Never a secret. */
  seatId: string;
  name: string;
  isBot: boolean;
  personality?: Personality;
  connected: boolean;
  /** Sitting out: not dealt in until they come back. */
  away: boolean;
  /** Will leave the table when the current hand ends. */
  leaving: boolean;
  /** Shows everyone that this player is getting coaching. */
  coached: boolean;
  auto?: boolean;
}

export interface RoomView {
  tableKey?: string;
  turnSeconds?:number;
  missedTurn?:boolean;
  wallet?:{balance:number;bonus:number};
  session?:{manual:number;auto:number;hands:number;lastAuto:boolean};
  quick?:boolean;
  canDeal?:boolean;
  joining?:boolean;
  readyIds?:string[];
  waitingForSeat?:boolean;
  reactions?:Record<string,number>;
  code: string;
  /** Fixed-size array of seat slots; null = empty. */
  seats: (RoomSeat | null)[];
  hostSeatId: string | null;
  started: boolean;
  /** The viewer's seat id, or null for spectators. */
  mySeatId: string | null;
  game: GameState | null;
  /** Epoch ms when the current player's turn times out. */
  turnDeadline: number | null;
  /** Epoch ms when the next hand will be dealt. */
  nextHandAt: number | null;
  serverNow: number;
}

export type ClientMessage =
  | {type:"react";hand:number;face:number}
  | {type:"deal";hand:number}
  | { type: "sit"; name: string; seatIndex?: number }
  | { type: "leave"; afterHand?:boolean }
  | { type: "back" }
  | { type: "start" }
  | { type: "act"; action: PlayerAction; hand: number; step: number; automatic?:boolean }
  | {type:"auto";on:boolean}
  | { type: "addBot"; seatIndex?: number }
  | { type: "removeBot"; seatId: string }
  | { type: "kick"; seatId: string }
  | { type: "coach"; on: boolean };

export type ServerMessage = { type: "state"; view: RoomView } | { type: "error"; message: string; seatUnavailable?:boolean };

export function react(_game:GameState|null,_id:string,_used:Record<string,number>,_hand:number,_face:number){
  if(!_game?.handOver || _game.handNumber!==_hand || !_game.players.some(player=>player.id===_id) ||
    !Number.isInteger(_face) || _face<0 || _face>2 || Object.hasOwn(_used,_id)) throw new Error("Реакция недоступна");
  _used[_id]=_face;
}

/**
 * The game state as one viewer is allowed to see it: no deck, and other players' hole cards
 * replaced by placeholders unless they were shown down.
 */
export function redactGame(_game: GameState, _viewerId: string | null): GameState {
  const showdown = _game.street === "showdown";
  return {
    ..._game,
    deck: [],
    players: _game.players.map((p) => ({
      ...p,
      hole: p.id === _viewerId || (showdown && !p.folded) ? [...p.hole] : p.hole.map(() => HIDDEN_CARD),
    })),
  };
}

/** Short, unambiguous room codes (no 0/O/1/I). */
export function makeRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const buf = new Uint32Array(5);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => alphabet[n % alphabet.length]).join("");
}
