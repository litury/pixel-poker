import { MAX_SEATS, type ClientMessage } from "../../lib/room/protocol";
import type { LeagueMessage } from "../../lib/room/league";

type Input = ClientMessage | LeagueMessage | { type: "portrait"; avatar?: number };

function integer(_value: unknown, _max = Number.MAX_SAFE_INTEGER): _value is number {
  return typeof _value === "number" && Number.isSafeInteger(_value) && _value >= 0 && _value <= _max;
}

function record(_value: unknown): _value is Record<string, unknown> {
  return !!_value && typeof _value === "object" && !Array.isArray(_value) && !ArrayBuffer.isView(_value);
}

export function validInput(_data: unknown): _data is Input {
  if (!record(_data)) return false;
  const seat = _data.seatIndex === undefined || integer(_data.seatIndex, MAX_SEATS - 1);
  const avatar = _data.avatar === undefined || integer(_data.avatar, 5);
  const name = typeof _data.name === "string" && _data.name.length <= 64;
  switch (_data.type) {
    case "portrait":
      return avatar && ["publicIdentity", "hidePhoto", "shareTelegram", "shareFullName", "shareLink", "shareVK", "shareVKName"]
        .every(_key => _data[_key] === undefined || typeof _data[_key] === "boolean");
    case "sit": return name && seat;
    case "queue": return name && avatar && (_data.practice === undefined || typeof _data.practice === "boolean");
    case "leave": return _data.afterHand === undefined || typeof _data.afterHand === "boolean";
    case "back": case "start": case "cancelQueue": return true;
    case "addBot": return seat;
    case "kick": case "removeBot": return typeof _data.seatId === "string";
    case "auto": case "coach": case "allowAuto": return typeof _data.on === "boolean";
    case "react": return integer(_data.hand) && integer(_data.face, 2);
    case "deal": return integer(_data.hand);
    case "follow": return typeof _data.id === "string" && typeof _data.enabled === "boolean";
    case "social": return typeof _data.id === "string" && typeof _data.action === "string" &&
      ["request", "remove", "block", "unblock", "privacy", "challenge", "decline", "accept"].includes(_data.action);
    case "act": {
      const action = _data.action;
      if (!integer(_data.hand) || !integer(_data.step) || !record(action) ||
        (_data.automatic !== undefined && typeof _data.automatic !== "boolean")) return false;
      if (action.type === "raise" || action.type === "bet") return integer(action.amount) && action.amount > 0;
      return typeof action.type === "string" && ["check", "fold", "call", "allin"].includes(action.type) &&
        (action.amount === undefined || integer(action.amount));
    }
    default: return false;
  }
}
