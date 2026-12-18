export function ChipStack({amount}:{amount:number}){
  const height=Math.min(6,1+Math.floor(Math.log2(Math.max(1,amount))));
  return <span aria-hidden className={"chip-pile "+(amount>=100?"violet":amount>=20?"mint":"")}>
    {Array.from({length:height},(_,index)=><i key={index} className="chip" style={{bottom:index*2}}/>)}
  </span>;
}
