import {NEXT_HAND_MS,PRIVATE_SECONDS,TURN_SECONDS} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

const BOT_DELAY_MS = 600;
const AWAY_ACT_DELAY_MS = 700;
export class TurnTimer {
  botAt=0;
  scheduleNext(room:RoomData, isQuick:boolean, now = Date.now()): number | null {
    const g = room.game;
    if (g && !g.handOver) {
      const actor = g.players[g.toAct];
      const seat = room.seats.find(entry=>entry?.seatId===actor.id)!;
      const key = `${g.handNumber}:${g.history.length}`;
      if (seat.isBot) {
        room.turnDeadline = null;
        if (room.turnKey === key && this.botAt) return this.botAt;
        room.turnKey = key;
        return this.botAt=now + BOT_DELAY_MS;
      }
      if (room.turnKey !== key) {
        room.turnKey = key;
        const idle=seat.away || (seat.leaving && !isQuick);
        const seconds=isQuick || !seat.connected?TURN_SECONDS:PRIVATE_SECONDS;
        room.turnDeadline=now+(idle && seat.connected?AWAY_ACT_DELAY_MS:seconds*1000);
      }
      return room.turnDeadline;
    }
    room.turnDeadline = null;
    if (!room.started) return null;
    if (room.nextHandAt === null) {
      const ready = room.seats.filter((s) => s && !s.away && (s.isBot || s.connected)).length >= 2;
      if (ready && room.seats.some(seat => seat && !seat.isBot && seat.connected && !seat.away)) room.nextHandAt = now + (g ? NEXT_HAND_MS : 1000);
    }
    return room.nextHandAt;
  }
}
