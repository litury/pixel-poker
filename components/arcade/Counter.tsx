import { untrack, createSignal } from "solid-js";
import { watch } from "@/client/reactivity";
export function Counter(_props: {
  amount: number;
  paid: number;
  delay: number;
}) {
  const [shown, show] = createSignal(untrack(() => _props.amount - _props.paid));
  watch(() => [_props.amount, _props.paid, _props.delay], () => {
    if (!_props.paid) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      function count(_now: number) {
        const remaining = Math.max(0, 1 - (_now - start) / (_props.delay ? 340 : 190));
        show(_props.amount - Math.round(_props.paid * remaining * remaining));
        if (remaining > 0) frame = requestAnimationFrame(count);
      }
      frame = requestAnimationFrame(count);
    }, _props.delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  });
  const contentView = () => {
    return _props.paid ? shown() : _props.amount;
  };
  return <>{contentView()}</>;
}
