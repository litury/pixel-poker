import type { GameState, LegalActions, NewHandOptions, Player, PlayerAction, PotResult } from "../contracts";
import { fullDeck, shuffle } from "../../poker/cards";
import { evaluate, winners as bestOf } from "../../poker/evaluator";

export function payout(_result: PotResult, _id: string) {
  const order = _result.winners.indexOf(_id);
  if (order < 0) return 0;
  const count = _result.winners.length;
  return Math.floor(_result.amount / count) + Number(order < _result.amount % count);
}

const clone = (_s: GameState): GameState => ({
  ..._s,
  players: _s.players.map((p) => ({ ...p, hole: [...p.hole] })),
  board: [..._s.board],
  deck: [..._s.deck],
  history: [..._s.history],
  results: _s.results ? [..._s.results] : null,
});

export const pot = (_s: GameState) => _s.players.reduce((t, p) => t + p.totalCommitted, 0);

const inHand = (_p: Player) => !_p.sittingOut && !_p.folded;
const canAct = (_p: Player) => inHand(_p) && !_p.allIn;

function nextSeat(_s: GameState, _from: number, _pred: (p: Player) => boolean): number {
  const n = _s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (_from + i) % n;
    if (_pred(_s.players[idx])) return idx;
  }
  return -1;
}

export function newHand(
  _seats: Pick<Player, "id" | "name" | "stack" | "isHuman">[],
  _button: number,
  _opts: NewHandOptions = {}
): GameState {
  const sb = _opts.sb ?? 1;
  const bb = _opts.bb ?? 2;
  const players: Player[] = _seats.map((p) => ({
    ...p,
    hole: [],
    folded: false,
    allIn: false,
    committed: 0,
    totalCommitted: 0,
    needsToAct: false,
    sittingOut: p.stack <= 0,
  }));
  let s: GameState = {
    players,
    button: _button,
    sb,
    bb,
    street: "preflop",
    board: [],
    deck: _opts.deck ? [..._opts.deck] : shuffle(fullDeck()),
    toAct: -1,
    currentBet: 0,
    minRaise: bb,
    history: [],
    handOver: false,
    results: null,
    handNumber: _opts.handNumber ?? 1,
  };

  const active = players.filter((p) => !p.sittingOut);
  if (active.length < 2) throw new Error("Need at least 2 players with chips");
  if (players[_button].sittingOut) s.button = nextSeat(s, _button, (p) => !p.sittingOut);

  for (let round = 0; round < 2; round++) {
    let idx = s.button;
    for (let k = 0; k < active.length; k++) {
      idx = nextSeat(s, idx, (p) => !p.sittingOut);
      s.players[idx].hole.push(s.deck.shift()!);
    }
  }

  const headsUp = active.length === 2;
  const sbSeat = headsUp ? s.button : nextSeat(s, s.button, (p) => !p.sittingOut);
  const bbSeat = nextSeat(s, sbSeat, (p) => !p.sittingOut);
  s = postBlind(s, sbSeat, sb, "sb");
  s = postBlind(s, bbSeat, bb, "bb");
  s.currentBet = bb;
  s.minRaise = bb;
  for (const p of s.players) p.needsToAct = canAct(p);
  s.toAct = nextSeat(s, bbSeat, canAct);
  return settleIfDone(s);
}

function postBlind(_s: GameState, _seat: number, _amount: number, _type: "sb" | "bb"): GameState {
  const p = _s.players[_seat];
  const paid = Math.min(_amount, p.stack);
  p.stack -= paid;
  p.committed += paid;
  p.totalCommitted += paid;
  if (p.stack === 0) p.allIn = true;
  _s.history.push({ street: "preflop", playerId: p.id, type: _type, to: p.committed, added: paid, potAfter: pot(_s) });
  return _s;
}

export function legalActions(_s: GameState): LegalActions {
  const p = _s.players[_s.toAct];
  const callAmount = Math.min(_s.currentBet - p.committed, p.stack);
  const maxRaiseTo = p.committed + p.stack;
  const minRaiseTo = Math.min(_s.currentBet + _s.minRaise, maxRaiseTo);

  const othersCanAct = _s.players.some((o, i) => i !== _s.toAct && canAct(o));
  return {
    canFold: callAmount > 0,
    canCheck: callAmount === 0,
    canCall: callAmount > 0,
    callAmount,
    canRaise: maxRaiseTo > _s.currentBet && othersCanAct,
    minRaiseTo,
    maxRaiseTo,
    isBet: _s.currentBet === 0,
  };
}

export function applyAction(_state: GameState, _action: PlayerAction): GameState {
  if (_state.handOver) throw new Error("Hand is over");
  const s = clone(_state);
  const p = s.players[s.toAct];
  const legal = legalActions(s);
  let type = _action.type;

  const commitTo = (_to: number) => {
    const added = _to - p.committed;
    p.stack -= added;
    p.committed = _to;
    p.totalCommitted += added;
    if (p.stack === 0) p.allIn = true;
    return added;
  };

  let added = 0;
  switch (type) {
    case "fold":
      if (!legal.canFold) type = "check";
      else p.folded = true;
      break;
    case "check":
      if (!legal.canCheck) throw new Error("Cannot check facing a bet");
      break;
    case "call":
      if (!legal.canCall) throw new Error("Nothing to call");
      added = commitTo(p.committed + legal.callAmount);
      if (p.allIn) type = "allin";
      break;
    case "bet":
    case "raise":
    case "allin": {
      const to = type === "allin" ? legal.maxRaiseTo : Math.round(_action.amount ?? 0);
      if (to <= s.currentBet) {

        if (type === "allin" && legal.canCall) {
          added = commitTo(legal.maxRaiseTo);
          break;
        }
        throw new Error(`Raise to ${to} must exceed current bet ${s.currentBet}`);
      }
      if (to > legal.maxRaiseTo) throw new Error("Not enough chips");
      if (to < legal.minRaiseTo && to !== legal.maxRaiseTo) throw new Error(`Min raise is to ${legal.minRaiseTo}`);
      const increment = to - s.currentBet;
      added = commitTo(to);
      const fullRaise = increment >= s.minRaise;
      if (fullRaise) s.minRaise = increment;
      s.currentBet = to;
      for (const o of s.players) {
        if (o !== p && canAct(o) && (fullRaise || o.committed < s.currentBet)) o.needsToAct = true;
      }
      if (p.allIn) type = "allin";
      else type = legal.isBet ? "bet" : "raise";
      break;
    }
  }
  p.needsToAct = false;
  s.history.push({ street: s.street, playerId: p.id, type, to: p.committed, added, potAfter: pot(s) });
  s.toAct = nextSeat(s, s.toAct, (o) => canAct(o) && o.needsToAct);
  return settleIfDone(s);
}

function settleIfDone(_s: GameState): GameState {
  const remaining = _s.players.filter(inHand);
  if (remaining.length === 1) return finishHand(_s);

  const roundOpen = _s.players.some((p) => canAct(p) && p.needsToAct);
  if (roundOpen && _s.toAct >= 0) return _s;

  const actors = _s.players.filter(canAct);
  const runOut = actors.length <= 1;
  while (true) {
    if (_s.street === "river") return finishHand(_s);
    dealNextStreet(_s);
    if (!runOut) {
      for (const p of _s.players) p.needsToAct = canAct(p);
      _s.toAct = nextSeat(_s, _s.button, canAct);
      return _s;
    }
  }
}

function dealNextStreet(_s: GameState) {
  for (const p of _s.players) p.committed = 0;
  _s.currentBet = 0;
  _s.minRaise = _s.bb;
  _s.deck.shift();
  if (_s.street === "preflop") {
    _s.board.push(_s.deck.shift()!, _s.deck.shift()!, _s.deck.shift()!);
    _s.street = "flop";
  } else if (_s.street === "flop") {
    _s.board.push(_s.deck.shift()!);
    _s.street = "turn";
  } else if (_s.street === "turn") {
    _s.board.push(_s.deck.shift()!);
    _s.street = "river";
  }
}

export function buildPots(_players: Player[]): { amount: number; eligible: string[] }[] {
  const levels = [...new Set(_players.filter((p) => p.totalCommitted > 0).map((p) => p.totalCommitted))].sort(
    (a, b) => a - b
  );
  const pots: { amount: number; eligible: string[] }[] = [];
  let prev = 0;
  for (const level of levels) {
    const amount = _players.reduce(
      (t, p) => t + Math.max(0, Math.min(p.totalCommitted, level) - Math.min(p.totalCommitted, prev)),
      0
    );
    const eligible = _players.filter((p) => inHand(p) && p.totalCommitted >= level).map((p) => p.id);
    prev = level;
    if (amount === 0) continue;
    const last = pots[pots.length - 1];
    if (last && sameSet(last.eligible, eligible)) last.amount += amount;
    else if (eligible.length === 0 && last) last.amount += amount;
    else pots.push({ amount, eligible });
  }
  return pots;
}

const sameSet = (_a: string[], _b: string[]) => _a.length === _b.length && _a.every((x) => _b.includes(x));

function finishHand(_s: GameState): GameState {
  const [leader,runnerUp]=[..._s.players].sort((left,right)=>right.totalCommitted-left.totalCommitted);
  const uncalled=leader.totalCommitted-runnerUp.totalCommitted;
  if(uncalled>0 && inHand(leader)){
    leader.stack+=uncalled;
    leader.totalCommitted-=uncalled;
    leader.committed=Math.max(0,leader.committed-uncalled);
    _s.currentBet=Math.max(..._s.players.map(player=>player.committed));
  }
  const remaining = _s.players.filter(inHand);
  _s.toAct = -1;
  _s.handOver = true;
  if (remaining.length === 1) {
    const w = remaining[0];
    const amount = pot(_s);
    w.stack += amount;
    _s.results = [{ amount, eligible: [w.id], winners: [w.id] }];
    return _s;
  }

  while (_s.board.length < 5) {
    _s.deck.shift();
    _s.board.push(_s.deck.shift()!);
  }
  _s.street = "showdown";
  const scores = new Map(remaining.map((p) => [p.id, evaluate([...p.hole, ..._s.board])]));
  const results: PotResult[] = [];
  for (const potInfo of buildPots(_s.players)) {
    const elig = potInfo.eligible;
    const idxs = bestOf(elig.map((id) => scores.get(id)!));
    const winnerIds = idxs.map((i) => elig[i]);

    const ordered = orderFromButton(_s, winnerIds);
    const result = { amount: potInfo.amount, eligible: elig, winners: ordered };
    for (const id of ordered) {
      const pl = _s.players.find((p) => p.id === id)!;
      pl.stack += payout(result, id);
    }
    results.push(result);
  }
  _s.results = results;
  return _s;
}

function orderFromButton(_s: GameState, _ids: string[]): string[] {
  const n = _s.players.length;
  const out: string[] = [];
  for (let i = 1; i <= n; i++) {
    const p = _s.players[(_s.button + i) % n];
    if (_ids.includes(p.id)) out.push(p.id);
  }
  return out;
}

export function positionName(_s: GameState, _seat: number): string {
  const active = _s.players.map((p, i) => ({ p, i })).filter(({ p }) => !p.sittingOut);
  const n = active.length;
  const order: number[] = [];
  let idx = _s.button;
  for (let k = 0; k < n; k++) {
    order.push(idx);
    idx = nextSeat(_s, idx, (p) => !p.sittingOut);
  }
  const k = order.indexOf(_seat);
  if (k < 0) return "";
  if (n === 2) return k === 0 ? "BTN/SB" : "BB";
  const names: Record<number, string[]> = {
    3: ["BTN", "SB", "BB"],
    4: ["BTN", "SB", "BB", "CO"],
    5: ["BTN", "SB", "BB", "UTG", "CO"],
    6: ["BTN", "SB", "BB", "UTG", "HJ", "CO"],
  };
  return (names[n] ?? names[6])[k] ?? `MP${k}`;
}
