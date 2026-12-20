import type {Database} from "../database";
import type {RoomData} from "./roomView";

type Balance={balance:number;bonus:number};

export class TableWallets {
  private readonly cache=new Map<string,Balance>();

  constructor(private readonly load:Database["balanceAsync"]){}

  get(player:string){return this.cache.get(player);}
  delete(player:string){this.cache.delete(player);}

  async restore(player:string){
    if(!this.cache.has(player)) this.cache.set(player,{balance:await this.load(player),bonus:0});
  }

  async prepare(room:RoomData,buyIn:number){
    for(const [player,id] of Object.entries(room.tokens)){
      const seat=room.seats.find(entry=>entry?.seatId===id);
      if(!seat || seat.isBot) continue;
      const balance=this.cache.get(player)?.balance??await this.load(player);
      this.cache.set(player,{balance,bonus:0});
      seat.stack=Math.min(balance,seat.stack>0?seat.stack:buyIn);
    }
  }

  settle(room:RoomData,updates:(Balance & {player:string})[]){
    for(const {player,balance,bonus} of updates){
      if(room.tokens[player]) this.cache.set(player,{balance,bonus});
    }
  }
}
