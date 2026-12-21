import { division } from "@/lib/room/league";
const designs = {
  Бронза: ["#ffb470", "#a55334", "M5 1h6v1h2v2h2v8h-2v2h-2v1H5v-1H3v-2H1V4h2V2h2z", "M6 4h4v2h2v4h-2v2H6v-2H4V6h2zM7 1h2v2H7zm0 12h2v2H7zM1 7h2v2H1zm12 0h2v2h-2z"],
  Серебро: ["#e3efff", "#8095bd", "M7 1h2v2h2v2h2v2h2v5h-2v1h-3v-2H9v2h2v2H5v-2h2v-2H6v2H3v-1H1V7h2V5h2V3h2z", "M7 4h2v2H7v2H5v2H3V7h2V6h2z"],
  Золото: ["#ffe479", "#e99b28", "M1 3h2v2h2v2h1V4h1V1h2v3h1v3h1V5h2V3h2v6h-1v5H2V9H1z", "M2 11h12v2H2zm5-5h2v3H7z"],
  Алмаз: ["#87ffff", "#458edc", "M4 2h8v1h2v2h2v3h-2v2h-2v2h-2v2H9v1H7v-1H6v-2H4v-2H2V8H0V5h2V3h2z", "M1 6h14v1H1zm5-3h4v2H6zM5 7h2v3H5zm2 3h2v3H7z"],
  Легенда: ["#ff7b51", "#c53051", "M6 0h2v2h2v2h1v2h1V3h2v4h2v5h-2v2h-3v2H5v-2H2v-2H0V8h2V5h1v2h2V4h1z", "M7 5h2v2h2v2h2v3h-3v-1H9v2h1v1H6v-1h1v-2H6v1H3V9h2V7h2z"]
};
export function RankBadge(_props: {
  rating: number;
}) {
  const design = () => designs[division(_props.rating)];
  return <svg class="rank-badge" viewBox="0 0 16 17" shape-rendering="crispEdges" aria-hidden="true">
    <path d={design()[2]} fill={design()[1]} transform="translate(0 1)" />
    <path d={design()[2]} fill={design()[0]} />
    <path d={design()[3]} fill={_props.rating >= 1400 ? "#fff1a6" : design()[1]} />
    <path d="M5 3h2v1H5z" fill="#fff" opacity=".7" />
  </svg>;
}
