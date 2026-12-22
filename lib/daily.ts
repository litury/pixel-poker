import {cards} from "./poker/cards";

export function dailySpot(_day:string){
  const index=Math.floor(Date.parse(_day)/86400000);
  const examples=["As Js Ts 7s Kh 2c","Qh Jh Th 8h 2s 3d","Ac 9c 5c Tc 8d 2s","Kd Qd 4d 8d Ts 3c","Ks 9s Qs 4s Td 2c","Ah 6h 5h 9h Kc 3d","Qc Tc 8c 7c 4d 2s"];
  const [first,second,...board]=cards(examples[index%examples.length]);
  const pot=80+20*(index%5);
  const cost=[15,35,60,25,50,20,45,30][index%8];
  const odds=100*cost/(pot+cost);
  return {hole:[first,second],board,pot,cost,odds,answer:9/46>cost/(pot+cost)?1:0};
}
