import { expect, it } from "vitest";
import { applyAction, legalActions, newHand, type PlayerAction } from "../game";
import { botDecision, PROFILES } from "../game/bots";
import { cards, fullDeck, shuffle } from "../poker/cards";
import { equityVsRanges, seeded } from "../poker/equity";

it("keeps all chips and deals unique cards through 10000 mixed-stack hands", () => {
  const random = seeded(20261222);
  const profiles = Object.values(PROFILES);
  for (let hand = 0; hand < 10000; hand++) {
    const seats = Array.from({length: 2 + hand % 5}, (_, index) => ({
      id: String(index), name: String(index), stack: 1 + Math.floor(random() * 200), isHuman: false
    }));
    const chips = seats.reduce((sum, player) => sum + player.stack, 0);
    let game = newHand(seats, hand % seats.length, {deck: shuffle(fullDeck(), size => Math.floor(random() * size))});
    for (let step = 0; !game.handOver; step++) {
      if (step > 300) throw new Error("Stuck hand " + hand);
      const legal = legalActions(game);
      const options: PlayerAction[] = [{type: legal.canCheck ? "check" : "call"}];
      if (legal.canFold) options.push({type: "fold"});
      if (legal.canRaise) options.push({type: "allin"}, {type: legal.isBet ? "bet" : "raise", amount: Math.min(legal.minRaiseTo, legal.maxRaiseTo)});
      const action = hand < 100 ? botDecision(game, profiles[(hand + game.toAct) % profiles.length], random)
        : options[Math.floor(random() * options.length)];
      game = applyAction(game, action);
      const balance = game.players.reduce((sum, player) => sum + player.stack + (game.handOver ? 0 : player.totalCommitted), 0);
      if (balance !== chips || game.players.some(player => player.stack < 0)) throw new Error("Invalid balance in hand " + hand);
    }
    const dealt = game.players.flatMap(player => player.hole).concat(game.board);
    expect(new Set(dealt).size).toBe(dealt.length);
  }
}, 30000);

it("discounts two full-house outs from nine flush outs against a set", () => {
  const [first, second] = cards("Kh Kd");
  const result = equityVsRanges(cards("8s 3s"), cards("Ks 2s 7d Jh"),
    [[{a:first, b:second, w:1}]], 20000, seeded(145));
  expect(Math.abs(result.equity - 7 / 44)).toBeLessThan(.01);
});
