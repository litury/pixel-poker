export const RANKS = "23456789TJQKA" as const;
export const SUITS = "shdc" as const;

type Rank = (typeof RANKS)[number];
type Suit = (typeof SUITS)[number];

/** Card encoded as 0..51: rankIndex * 4 + suitIndex. rankIndex 0 = deuce, 12 = ace. */
export type Card = number;

export const rankOf = (_c: Card) => _c >> 2;
export const suitOf = (_c: Card) => _c & 3;

function cardFromString(_s: string): Card {
  const r = RANKS.indexOf(_s[0].toUpperCase() as Rank);
  const su = SUITS.indexOf(_s[1].toLowerCase() as Suit);
  if (r < 0 || su < 0) throw new Error(`Bad card: ${_s}`);
  return r * 4 + su;
}

export const cardToString = (_c: Card) => RANKS[rankOf(_c)] + SUITS[suitOf(_c)];

export const cards = (_s: string): Card[] =>
  _s.trim().split(/\s+/).filter(Boolean).map(cardFromString);

export const fullDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);

/** Uniform random int in [0, n). Uses crypto when available. */
function randInt(_n: number): number {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % _n;
  }
  return Math.floor(Math.random() * _n);
}

export function shuffle<T>(_arr: T[], _rand: (n: number) => number = randInt): T[] {
  const a = _arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = _rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const SUIT_SYMBOL: Record<Suit, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
