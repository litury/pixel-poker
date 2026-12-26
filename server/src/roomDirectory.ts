import { PokerRoom } from "./rooms";
import type { Database } from "./database";

export function roomDirectory(_rooms: Map<string, PokerRoom>, _database: Database, _disconnect: (_room: PokerRoom) => void) {
  const recovering = new Map<string, ReturnType<typeof setTimeout>>();
  const unavailable = new Map<string, PokerRoom>();
  let stopping = false;
  function restore(_code: string, _attempt = 0): PokerRoom {
    const room = new PokerRoom(_code, _database, () => {
      if (_rooms.get(_code) === room) _rooms.delete(_code);
    }, _error => {
      if (_rooms.get(_code) !== room || stopping) return;
      _rooms.delete(_code);
      if (room.quick && !unavailable.has(_code)) unavailable.set(_code, room);
      const delay = Math.min(30000, 1000 * 2 ** Math.min(_attempt, 5));
      console.error(JSON.stringify({ event: "room_failure", error: _error?.name, attempt: _attempt, delay }));
      recovering.set(_code, setTimeout(() => {
        recovering.delete(_code);
        if (stopping) return;
        const replacement = restore(_code, _attempt + 1);
        void replacement.ready().then(() => {
          if (!recovering.has(_code)) unavailable.delete(_code);
        });
      }, delay));
      _disconnect(room);
    });
    _rooms.set(_code, room);
    return room;
  }
  function getRoom(_code: string) {
    if (stopping || recovering.has(_code)) return;
    return _rooms.get(_code) ?? restore(_code);
  }
  function quickTable(_token: string, _deep: boolean, _join?: string, _skip?: string) {
    if (stopping) return;
    for (const room of unavailable.values()) if (room.hasPlace(_token)) return;
    const tables = [..._rooms.entries()]
      .filter(([code, room]) => room.quick && !unavailable.has(code))
      .map(([, room]) => room);
    let target = tables.find(room => room.hasPlace(_token));
    if (!target && _join) {
      target = tables.find(room => room.tableKey === _join && room.deep === _deep && room.hasSpace());
      if (!target) return;
    }
    if (!target) {
      for (const table of tables) {
        if (table.tableKey === _skip || table.deep !== _deep || !table.hasSpace()) continue;
        if (!target || table.activePeople() > target.activePeople()) target = table;
      }
    }
    if (!target) {
      let index = 1;
      const prefix = _deep ? "quick:deep:" : "quick:";
      while (_rooms.has(prefix + index) || unavailable.has(prefix + index)) index++;
      target = getRoom(prefix + index);
    }
    target?.reserve(_token);
    return target;
  }
  function stopRecovery() {
    stopping = true;
    for (const timer of recovering.values()) clearTimeout(timer);
    recovering.clear();
    unavailable.clear();
  }
  return { getRoom, quickTable, stopRecovery };
}
