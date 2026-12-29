export function ChipStack(_props: {
  amount: number;
}) {
  const height = () => Math.min(6, 1 + Math.floor(Math.log2(Math.max(1, _props.amount))));
  return <span aria-hidden="true" class={"chip-pile " + (_props.amount >= 100 ? "violet" : _props.amount >= 20 ? "mint" : "")}>
    {Array.from({
      length: height()
    }, (_, index) => <i class="chip" style={{
      "bottom": index * 2 + "px"
    }} />)}
  </span>;
}
