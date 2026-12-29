import {version} from "../package.json";

export const gameVersion = version;
export const protocolVersion = 1;
export function validVersion(_value: unknown): _value is string {
  return typeof _value === "string" && /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(_value);
}

export function newerVersion(_candidate: unknown, _installed = gameVersion) {
  if (!validVersion(_candidate)) return false;
  const installed = _installed.split(".").map(Number);
  const candidate = _candidate.split(".").map(Number);
  const index = candidate.findIndex((part,position) => part !== installed[position]);
  return index >= 0 && candidate[index] > installed[index];
}
