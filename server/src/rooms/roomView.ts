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
  allowAuto?:boolean;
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

export function roomView(room:RoomData, name:string, quick:boolean, seatId: string | null): RoomView {
  return {
    quick,
    session:quick && progressEnabled && seatId?room.seats.find(seat=>seat?.seatId===seatId)?.session:undefined,
    code: quick?"Быстрый стол":name,
    allowAuto:room.allowAuto!==false,
    reactions:room.reactions,

    seats: room.seats.map((s) =>
      s
        ? {
            seatId: s.seatId,
            name: s.name,
            isBot: s.isBot,
            personality: s.personality,
            connected: s.connected,
            away: s.away,
            leaving: s.leaving,
            coached: s.coached,
            auto:!!s.auto,
          }
        : null
    ),
    hostSeatId: room.hostSeatId,
    started: room.started,
    mySeatId: seatId,
    game: room.game ? redactGame(room.game, seatId) : null,
    turnDeadline: room.turnDeadline,
    turnSeconds:quick?TURN_SECONDS:PRIVATE_SECONDS,
    nextHandAt: room.nextHandAt,
    serverNow: Date.now(),
  };
}
