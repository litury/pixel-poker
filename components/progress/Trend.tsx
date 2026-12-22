import { createMemo } from "solid-js";
export function Trend(_props: {
  values: number[];
}) {
  const low = () => Math.min(..._props.values);
  const high = () => Math.max(..._props.values);
  const height = (_value: number) => high() === low() ? 40 : 74 - Math.round(68 * (_value - low()) / (high() - low()));
  const points = createMemo(() => _props.values.map((value, index) => [4 + Math.round(index * 292 / Math.max(1, _props.values.length - 1)), height(value)]));
  const last = () => points().at(-1) ?? [0, 0];
  return <svg class="progress-chart" viewBox="0 0 300 80" aria-hidden="true">
    {low() <= 0 && high() >= 0 && <path d={"M0 " + height(0) + "h300"} stroke="#77799f" stroke-dasharray="4 4" />}
    <path d={points().map(([left, top], index) => index ? "H" + Math.round((left + points()[index - 1][0]) / 2) + "V" + top + "H" + left : "M" + left + " " + top).join(" ")} fill="none" stroke="currentColor" stroke-width="3" />
    <rect x={last()[0] - 3} y={last()[1] - 3} width="6" height="6" fill="var(--gold)" />
  </svg>;
}
