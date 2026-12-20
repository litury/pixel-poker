export function Trend({values}:{values:number[]}){
  const low=Math.min(...values);
  const high=Math.max(...values);
  const height=(value:number)=>high===low?40:74-Math.round(68*(value-low)/(high-low));
  const points=values.map((value,index)=>[4+Math.round(index*292/(values.length-1)),height(value)]);
  const [lastX,lastY]=points.at(-1)!;
  return <svg className="progress-chart" viewBox="0 0 300 80" aria-hidden="true">
    {low<=0 && high>=0 && <path d={"M0 "+height(0)+"h300"} stroke="#77799f" strokeDasharray="4 4"/>}
    <path d={points.map(([left,top],index)=>index?"H"+Math.round((left+points[index-1][0])/2)+"V"+top+"H"+left:"M"+left+" "+top).join(" ")} fill="none" stroke="currentColor" strokeWidth="3"/>
    <rect x={lastX-3} y={lastY-3} width="6" height="6" fill="var(--gold)"/>
  </svg>;
}
