import type { useGame } from "./game";

export let activeGame: typeof useGame | undefined;

export function registerGame(_game: typeof useGame) {
  activeGame = _game;
}
