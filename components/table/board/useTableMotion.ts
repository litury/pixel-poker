import { watch, reference, type RefObject } from "@/client/reactivity";
import type { GameState } from "@/lib/game";
import { cashAt, collectAt, payoutTier } from "../tools";
export function useTableMotion(game: () => GameState | null, animate: () => boolean, lastBoard: RefObject<number>) {
  const model = {
    get hand() {
      return hand();
    },
    get over() {
      return over();
    },
    get event() {
      return event();
    }
  };
  const stageRef = reference<HTMLElement>(null);
  const hand = () => game()?.handNumber;
  const over = () => game()?.handOver;
  const blind = () => game()?.bb ?? 2;
  const showdown = () => game()?.street === "showdown";
  const event = () => game()?.history.at(-1);
  const actionKey = () => model.hand + ":" + game()?.history.length;
  const actorId = () => model.event?.playerId;
  const added = () => model.event?.added ?? 0;
  const previousDeal = reference<number | undefined>(undefined);
  const dealerSeat = reference<HTMLElement | null>(null);
  watch(() => [animate(), model.hand, game()?.button], () => {
    const stageNode = stageRef.current;
    const dealer = stageNode?.querySelector<HTMLElement>(".dealer");
    const former = dealerSeat.current;
    dealerSeat.current = dealer?.parentElement ?? null;
    if (!animate() || !dealer || !former?.isConnected || former === dealer.parentElement) return;
    const start = former.getBoundingClientRect();
    const end = dealer.getBoundingClientRect();
    const flight = dealer.animate([{
      translate: start.right - end.right + end.width * .4 - 2 + "px " + (start.top - end.top - end.height * .66 + 2) + "px",
      rotate: "-270deg"
    }, {
      translate: "0 0",
      rotate: "0deg"
    }], {
      duration: 380,
      easing: "cubic-bezier(.22,.7,.25,1)"
    });
    return () => flight.cancel();
  });
  watch(() => [animate(), model.hand, lastBoard], () => {
    const stageNode = stageRef.current;
    const previous = previousDeal.current;
    previousDeal.current = model.hand;
    if (!stageNode || !animate() || !model.hand) return;
    const origin = stageNode.getBoundingClientRect();
    const sweep = previous !== undefined && previous !== model.hand;
    const backs: HTMLElement[] = [];
    if (sweep) {
      for (let index = 0; index < lastBoard.current; index++) {
        const back = document.createElement("span");
        back.className = "back-card swept-card";
        back.style.left = 50 + (index - 2) * 9 + "%";
        stageNode.appendChild(back);
        backs.push(back);
        const slide = back.animate([{
          opacity: .7
        }, {
          translate: (2 - index) * 85 + "% -50%",
          scale: .45,
          rotate: "13deg",
          opacity: 0
        }], {
          duration: 145,
          easing: "ease-in"
        });
        slide.onfinish = () => back.remove();
      }
    }
    const flights = Array.from(stageNode.querySelectorAll<HTMLElement>(".seat:not(.folded) .pocket .pc")).map((card, index) => {
      const target = card.getBoundingClientRect();
      const left = origin.left + origin.width * .5 - target.left - target.width / 2;
      const top = origin.top + origin.height * .43 - target.top - target.height / 2;
      return card.animate([{
        translate: left + "px " + top + "px",
        scale: .48,
        opacity: 0
      }, {
        opacity: 1,
        offset: .35
      }, {
        translate: "0px 0px",
        scale: 1,
        opacity: 1
      }], {
        delay: (sweep ? 85 : 0) + (index % 2 * 6 + Math.floor(index / 2)) * 25,
        duration: 210,
        easing: "ease-out",
        fill: "backwards"
      });
    });
    return () => {
      flights.forEach(flight => flight.cancel());
      backs.forEach(back => back.remove());
    };
  });
  watch(() => [animate(), showdown(), model.hand], () => {
    if (!animate() || !showdown() || !stageRef.current) return;
    const cards = Array.from(stageRef.current.querySelectorAll<HTMLElement>(".board .shine,.pocket .shine"));
    const sweep = cards.map((card, index) => card.animate([{
      filter: "brightness(1)",
      scale: 1
    }, {
      filter: "brightness(1.14)",
      scale: 1.06,
      boxShadow: "0 0 0 3px #fff5bc,0 0 18px #ffa72b"
    }, {
      filter: "brightness(1)",
      scale: 1
    }], {
      delay: 540 + index * 72,
      duration: 260,
      easing: "ease-out"
    }));
    return () => sweep.forEach(frame => frame.cancel());
  });
  watch(() => [actionKey(), actorId(), added(), animate(), model.over, blind()], () => {
    if (!animate() || !stageRef.current || !added() && !model.over) return;
    const stageNode = stageRef.current;
    const bank = stageNode.querySelector<HTMLElement>(".bank");
    if (!bank) return;
    const flights: Animation[] = [];
    const chips: HTMLElement[] = [];
    const boundary = stageNode.getBoundingClientRect();
    const target = bank.getBoundingClientRect();
    const centerX = target.left + target.width / 2;
    const centerY = target.top + target.height / 2;
    for (const seat of stageNode.querySelectorAll<HTMLElement>("[data-player]")) {
      const amount = model.over ? Number(seat.dataset.paid) : seat.dataset.player === actorId() ? added() : 0;
      if (!amount) continue;
      const source = seat.getBoundingClientRect();
      const offsetX = source.left + source.width / 2 - centerX;
      const offsetY = source.top + source.height / 2 - centerY;
      const side = offsetX < 0 ? -1 : 1;
      const launch = model.over ? side * Math.min(boundary.width * .36, bank.offsetWidth / 2 + 22) : 0;
      const tier = model.over ? payoutTier(Number(seat.dataset.net), blind()) : 0;
      const total = tier === 3 ? 15 : tier === 2 ? 10 : Math.min(model.over ? 6 : 5, 1 + Math.floor(Math.log2(amount)));
      for (let index = 0; index < total; index++) {
        const chip = document.createElement("span");
        chip.className = "chip flying" + (tier >= 2 ? " cascade" : "");
        chip.style.left = centerX - boundary.left - 11 + "px";
        chip.style.top = centerY - boundary.top - 11 + "px";
        stageNode.appendChild(chip);
        chips.push(chip);
        const wave = tier >= 2 ? Math.floor(index / 5) : 0;
        const spread = tier >= 2 ? (index % 5 - 2) * (9 + wave * 4) : Math.sin(index * 2) * 9;
        const trail = chip.animate([{
          transform: "translate(" + offsetX + "px," + offsetY + "px) scale(.7)",
          opacity: 0
        }, {
          transform: "translate(" + ((model.over && Math.abs(offsetX) < 15 ? launch : offsetX * .54) + spread) + "px," + (offsetY * .54 - 25 - index * 3) + "px) rotate(120deg) scale(1.1)",
          opacity: 1
        }, {
          transform: "translate(" + launch + "px,0) rotate(240deg)",
          opacity: .95
        }], {
          duration: model.over ? cashAt - collectAt + wave * 35 : 225,
          delay: model.over ? collectAt + index * 26 + wave * 50 : index * 17,
          direction: model.over ? "reverse" : "normal",
          easing: "ease-in-out"
        });
        flights.push(trail);
        trail.onfinish = () => chip.remove();
      }
    }
    if (!model.over) flights.push(bank.animate([{
      scale: 1
    }, {
      scale: 1.08
    }, {
      scale: 1
    }], {
      delay: 200,
      duration: 155
    }));
    return () => {
      flights.forEach(flight => flight.cancel());
      chips.forEach(chip => chip.remove());
    };
  });
  return stageRef;
}
