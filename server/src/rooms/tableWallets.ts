import type {Database} from "../database";
import type {RoomData} from "./roomView";

type Balance={balance:number;bonus:number};

export class TableWallets {
  private readonly p_cache=new Map<string,Balance>();

  constructor(private readonly load:Database["balanceAsync"]){}

  get(_player:string){return this.p_cache.get(_player);}
  delete(_player:string){this.p_cache.delete(_player);}

  async restoreAsync(_player:string){
    if(!this.p_cache.has(_player)) this.p_cache.set(_player,{balance:await this.load(_player),bonus:0});
  }

  async prepareAsync(_room:RoomData,_buyIn:number){
    for(const [player,id] of Object.entries(_room.tokens)){
      const seat=_room.seats.find(entry=>entry?.seatId===id);
      if(!seat || seat.isBot) continue;
      const balance=this.p_cache.get(player)?.balance??await this.load(player);
      this.p_cache.set(player,{balance,bonus:0});
      seat.stack=seat.stack>0?Math.min(balance,seat.stack):balance>=_buyIn?_buyIn:0;
    }
  }

  settle(_room:RoomData,_updates:(Balance & {player:string})[]){
    for(const {player,balance,bonus} of _updates){
      if(_room.tokens[player]) this.p_cache.set(player,{balance,bonus});
    }
  }
}
