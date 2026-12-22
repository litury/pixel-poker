import { expect, it } from "vitest";
import { validInput } from "./messages";

it("отсекает некорректные сообщения до очереди", () => {
  const move = { type: "act", hand: 1, step: 2, action: { type: "raise", amount: 8 } };
  expect(validInput(move)).toBe(true);
  expect(validInput({type:"deal",hand:1})).toBe(true);
  expect(validInput({type:"deal",hand:-1})).toBe(false);
  expect(validInput({ type: "portrait", avatar: 0, shareTelegram: false })).toBe(false);
  for (const input of [
    null, [], {}, { type: "sit", name: 7 }, { type: "auto", on: "false" },
    { ...move, automatic: 1 }, { ...move, step: -1 }, { ...move, action: null },
    { ...move, action: { type: "raise", amount: 1.5 } }, { type: "social", action: "other", id: "x" }
  ]) expect(validInput(input)).toBe(false);
});
