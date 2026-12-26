import type {GameState} from "../../../lib/game";
import {progressEnabled} from "../progression";
import {PRIVATE_SECONDS,TURN_SECONDS,redactGame,type RoomSeat,type RoomView} from "../../../lib/room/protocol";

export interface SeatRecord extends RoomSeat {
  session?:RoomView["session"];
  sessionId?:string;
  usedAuto?:boolean;
  forced?:boolean;
  expires?:number;
  stack: number;
  timeouts: number;
}

export interface RoomData {
  readyIds?:string[];
  reactions?:Record<string,number>;
  seats: (SeatRecord | null)[];
  tokens: Record<string, string>;
  hostSeatId: string | null;
  started: boolean;
  game: GameState | null;
  buttonSeatId: string | null;
  handNumber: number;
  turnDeadline: number | null;
  nextHandAt: number | null;
  turnKey: string | null;
}

export function roomView(_room:RoomData, _name:string, _quick:boolean, _seatId: string | null): RoomView {
  return {
    quick: _quick,
    session:_quick && progressEnabled && _seatId?_room.seats.find(seat=>seat?.seatId===_seatId)?.session:undefined,
    code: _quick?"Быстрый стол":_name,
    reactions:_room.reactions,
    readyIds:_room.readyIds,

    seats: _room.seats.map((s) =>
      s
        ? {
            seatId: s.seatId,
            name: s.name,
            isBot: s.isBot,
            personality: s.personality,
            connected: s.connected,
            reconnectUntil: s.connected ? undefined : s.expires,
            away: s.away,
            leaving: s.leaving,
            coached: s.coached,
            auto:!!s.auto,
          }
        : null
    ),
    hostSeatId: _room.hostSeatId,
    started: _room.started,
    mySeatId: _seatId,
    game: _room.game ? redactGame(_room.game, _seatId) : null,
    turnDeadline: _room.turnDeadline,
    turnSeconds:_quick?TURN_SECONDS:PRIVATE_SECONDS,
    nextHandAt: _room.nextHandAt,
    serverNow: Date.now(),
  };
}
