export const plans=[
  {days:7,rubles:149},
  {days:30,rubles:399},
  {days:365,rubles:2990},
] as const;
export const dailyReviews=10;
export type PlusStatus={sandbox:boolean;until:string|null;remaining:number;reviews:boolean};
