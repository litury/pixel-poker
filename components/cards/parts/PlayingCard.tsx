import { RANKS, rankOf, SUITS, suitOf, SUIT_SYMBOL } from "@/lib/poker/cards";

const pips = {
  s:"M6 0h2v2h2v2h2v2h2v4h-2v1H9V9H8v3h2v2H4v-2h2V9H5v2H2v-1H0V6h2V4h2V2h2z",
  h:"M2 1h3v1h1v1h2V2h1V1h3v2h2v4h-2v2h-2v2H8v2H6v-2H4V9H2V7H0V3h2z",
  d:"M6 0h2v2h2v2h2v2h2v2h-2v2h-2v2H8v2H6v-2H4v-2H2V8H0V6h2V4h2V2h2z",
  c:"M5 0h4v1h1v3H9v2h1V5h3v1h1v4h-1v1h-3v-1H8v2h2v2H4v-2h2v-2H4v1H1v-1H0V6h1V5h3v1h1V4H4V1h1z",
};

export function PlayingCard({card, delay=0, highlight=false}: {card?:number; delay?:number; highlight?:boolean}) {
  const style = {animationDelay: delay+"ms"};
  if (card === undefined || card < 0) return <span className="pc back-card" style={style} aria-label="Закрытая карта"/>;
  const rank = RANKS[rankOf(card)];
  const suit = SUITS[suitOf(card)];
  const face = "JQK".indexOf(rank);
  const title = (rank === "T" ? "10" : rank);
  return <span role="img" data-card={card} aria-label={title+SUIT_SYMBOL[suit]} className={"pc suit-"+suit+(highlight?" shine":"")} style={style}>
    <strong>{title}</strong>
    <svg className="pip" viewBox="0 0 14 14" shapeRendering="crispEdges" aria-hidden="true">
      <path d={pips[suit as keyof typeof pips]} fill="currentColor"/>
    </svg>
    {face >= 0 && <span className="royal" style={{backgroundPosition:face*50+"% center"}}/>}
  </span>;
}
