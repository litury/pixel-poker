import { watch, reference, type RefObject } from "@/client/reactivity";
import type { GameState } from "@/lib/game";
import { cashAt, collectAt, payoutTier } from "../tools";
export function useTableMotion(_game: () => GameState | null, _animate: () => boolean, _lastBoard: RefObject<number>) {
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
  const hand = () => _game()?.handNumber;
  const over = () => _game()?.handOver;
  const blind = () => _game()?.bb ?? 2;
  const showdown = () => _game()?.street === "showdown";
  const event = () => _game()?.history.at(-1);
  const actionKey = () => model.hand + ":" + _game()?.history.length;
  const actorId = () => model.event?.playerId;
  const added = () => model.event?.added ?? 0;
  const previousDeal = reference<number | undefined>(undefined);
  let lastAction: string | undefined;
  const effects = new Set<HTMLElement>();
  const flights = new Set<Animation>();
  function play(_stage: HTMLElement, _target: Element, _name: string, _horizontal = .5, _vertical = .5) {
    const table = _stage.getBoundingClientRect();
    const target = _target.getBoundingClientRect();
    const effect = document.createElement("i");
    effect.className = "pixel-fx fx-" + _name;
    effect.setAttribute("aria-hidden", "true");
    effect.style.left = (target.left - table.left + target.width * _horizontal) / table.width * 100 + "%";
    effect.style.top = (target.top - table.top + target.height * _vertical) / table.height * 100 + "%";
    effect.onanimationend = () => {
      effects.delete(effect);
      effect.remove();
    };
    effects.add(effect);
    _stage.append(effect);
  }
  watch(() => [model.hand, _animate()], () => () => {
    for (const flight of flights) flight.cancel();
    flights.clear();
    for (const effect of effects) effect.remove();
    effects.clear();
  });
  watch(() => [actionKey(), _animate()], () => {
    const stage = stageRef.current;
    const fresh = lastAction?.startsWith(model.hand + ":") && lastAction !== actionKey();
    lastAction = actionKey();
    if (!fresh || !_animate() || !stage || document.hidden) return;
    const tag = Array.from(stage.querySelectorAll<HTMLElement>("[data-player]"))
      .find(element => element.dataset.player === actorId());
    const action = model.event?.type;
    if (!tag || !action) return;
    if (action === "check") play(stage, tag, "tap", .78, -.33);
    if (action === "allin") play(stage, tag, "allin", .15, .1);
    if (model.over || !added() || action === "allin" || action === "sb" || action === "bb") return;
    const bank = stage.querySelector(".bank");
    if (bank && (action === "raise" || action === "bet") && added() >= 20) {
      play(stage, bank, "raise", .5, -.48);
      const rail = stage.querySelector(".rail");
      const opponent = stage.querySelector(".turn:not(.mine) [data-player]");
      if (opponent) play(stage, opponent, "shock", .18, -.12);
      else if (rail) play(stage, rail, "rim", .57, 0);
    } else if (bank) play(stage, bank, "land", 0);
  });
  const dealerSeat = reference<HTMLElement | null>(null);
  watch(() => [_animate(), model.hand, _game()?.button], () => {
    const stageNode = stageRef.current;
    const dealer = stageNode?.querySelector<HTMLElement>(".dealer");
    const former = dealerSeat.current;
    dealerSeat.current = dealer?.parentElement ?? null;
    if (!_animate() || !dealer || !former?.isConnected || former === dealer.parentElement) return;
    dealer.classList.add("dealer-flight");
    const start = former.getBoundingClientRect();
    const end = dealer.getBoundingClientRect();
    const flight = dealer.animate([{
      translate: start.right - end.right + end.width * .4 - 2 + "px " + (start.top - end.top - end.height * .66 + 2) + "px",
      rotate: "-270deg"
    }, {
      translate: "0 0",
      rotate: "0deg"
    }], {
      duration: 550,
      easing: "cubic-bezier(.22,.7,.25,1)"
    });
    return () => {
      dealer.classList.remove("dealer-flight");
      flight.cancel();
    };
  });
  watch(() => [_animate(), model.hand, _lastBoard], () => {
    const stageNode = stageRef.current;
    const previous = previousDeal.current;
    previousDeal.current = model.hand;
    if (!stageNode || !_animate() || !model.hand) return;
    const origin = stageNode.getBoundingClientRect();
    const sweep = previous !== undefined && previous !== model.hand;
    let sweepArt: HTMLElement | undefined;
    if (sweep && _lastBoard.current) {
      const art = document.createElement("i");
      art.className = "pixel-fx fx-sweep";
      art.setAttribute("aria-hidden", "true");
      stageNode.append(art);
      art.onanimationend = () => art.remove();
      sweepArt = art;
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
      sweepArt?.remove();
    };
  });
  watch(() => [_animate(), showdown(), model.hand], () => {
    if (!_animate() || !showdown() || !stageRef.current) return;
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
  watch(() => [actionKey(), actorId(), added(), _animate(), model.over, blind()], () => {
    if (!_animate() || !stageRef.current || !added() && !model.over) return;
    const stageNode = stageRef.current;
    const bank = stageNode.querySelector<HTMLElement>(".bank");
    if (!bank) return;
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
        effects.add(chip);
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
          duration: model.over ? cashAt - collectAt + wave * 35 : 520,
          delay: model.over ? collectAt + index * 26 + wave * 50 : index * 17,
          direction: model.over ? "reverse" : "normal",
          easing: "ease-in-out"
        });
        flights.add(trail);
        trail.onfinish = () => {
          flights.delete(trail);
          effects.delete(chip);
          chip.remove();
        };
      }
    }
    if (model.over) return;
    const pulse = bank.animate([{
      scale: 1
    }, {
      scale: 1.08
    }, {
      scale: 1
    }], {
      delay: 440,
      duration: 155
    });
    flights.add(pulse);
    pulse.onfinish = () => flights.delete(pulse);
  });
  return stageRef;
}
