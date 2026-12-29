import { count } from "@/lib/analytics";
import { currentLanguage } from "@/lib/language";
import { gamePlatform } from "@/lib/platform";
import { gameVersion } from "@/lib/version";
import { activeGame } from "@/store/active";

export let lastDiagnostic = "";

export function reportFailure(_area: "screen" | "coach", _error: unknown) {
  const { room, game, kind } = activeGame?.getState() ?? {};
  const diagnostic = {
    area: _area, version: gameVersion, platform: gamePlatform(), language: currentLanguage(),
    mode: room?.quick ? "quick" : kind,
    type: _error instanceof Error ? _error.constructor.name : typeof _error,
    frames: _error instanceof Error ? _error.stack?.match(/[\w.-]+\.[jt]sx?(?:\?[^\s:)]*)?:\d+:\d+/g)
      ?.slice(0, 6).map(frame => frame.replace(/\?[^:]+/, "")) : undefined,
    waiting: room?.waitingForSeat,
    joining: room?.joining,
    seated: !!room?.mySeatId,
    handOver: game?.handOver,
    street: game?.street
  };
  lastDiagnostic = JSON.stringify(diagnostic);
  console.error("Pixel Poker: " + _area + " error", lastDiagnostic);
  count(_area === "coach" ? "coach_error" : "client_error");
  return lastDiagnostic;
}
