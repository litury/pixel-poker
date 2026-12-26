import {NEXT_HAND_MS,PRIVATE_SECONDS,QUICK_HAND_MS,TURN_SECONDS} from "../../../lib/room/protocol";
import type {RoomData} from "./roomView";

const BOT_DELAY_MS = 600;
const AWAY_ACT_DELAY_MS = 700;
export class TurnTimer {
  botAt=0;
  scheduleNext(_room:RoomData, _isQuick:boolean, _now = Date.now()): number | null {
    const g = _room.game;
    if (g && !g.handOver) {
      const actor = g.players[g.toAct];
      const seat = _room.seats.find(entry=>entry?.seatId===actor.id)!;
      const key = `${g.handNumber}:${g.history.length}`;
      if (seat.isBot) {
        _room.turnDeadline = null;
        if (_room.turnKey === key && this.botAt) return this.botAt;
        _room.turnKey = key;
        return this.botAt=_now + BOT_DELAY_MS;
      }
      if (_room.turnKey !== key) {
        _room.turnKey = key;
        const idle=seat.away || (seat.leaving && !_isQuick);
        const seconds=_isQuick || !seat.connected?TURN_SECONDS:PRIVATE_SECONDS;
        _room.turnDeadline=_now+(idle && seat.connected?AWAY_ACT_DELAY_MS:seconds*1000);
      }
      return _room.turnDeadline;
    }
    _room.turnDeadline = null;
    if (!_room.started) return null;
    if (_room.nextHandAt === null) {
      const ready = _room.seats.filter((s) => s && !s.away && (s.isBot || s.connected)).length >= 2;
      if (ready && _room.seats.some(seat => seat && !seat.isBot && seat.connected && !seat.away)) _room.nextHandAt = _now + (g ? _isQuick ? QUICK_HAND_MS : NEXT_HAND_MS : 1000);
    }
    return _room.nextHandAt;
  }
}
