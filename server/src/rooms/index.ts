import {roomView,type RoomData,type SeatRecord} from "./roomView";
import {addBot,freeSeat,sit} from "./seating";
import {fillTable,SEAT_GRACE_MS} from "./quickTable";
import {deepTable,rankedTable} from "../../../lib/room/progress";
import {TableWallets} from "./tableWallets";
import {handResults,progressEnabled,type QuickResult} from "../progression";
import {TurnTimer} from "./turnTimer";
import { RoomQueue } from "./roomQueue";
import { WebSocket } from "ws";
import type { Database } from "../database";
import { applyAction, applyTimeout, GameState, legalActions, newHand, PlayerAction } from "../../../lib/game";
import {botDecision,PROFILES,rivals} from "../../../lib/game/bots";
import { LEAGUE, advanceLeague, leagueView, leagueMessage, presence, findDuel, type LeagueState } from "../../../lib/room/league";
import { LeaguePublisher } from "./parts";
import {
  ClientMessage,
  TableProfile,
  MAX_SEATS,
  NEXT_HAND_MS,
  QUICK_HAND_MS,
  react,
  ServerMessage,
  START_STACK,
} from "../../../lib/room/protocol";

interface Connection {
  profile?:TableProfile;
  socket: Pick<WebSocket, "readyState" | "bufferedAmount" | "terminate"> & {
    endSession?:()=>void;
    send(_payload: string): void;
  };
  token: string;
}

export const emptyRoom = (): RoomData => ({
  seats: Array(MAX_SEATS).fill(null),
  tokens: {},
  hostSeatId: null,
  started: false,
  game: null,
  buttonSeatId: null,
  handNumber: 0,
  turnDeadline: null,
  nextHandAt: null,
  turnKey: null,
});

export class PokerRoom {
  readonly tableKey = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  private p_room = emptyRoom();
  private p_results:QuickResult[]=[];
  private readonly p_wallets:TableWallets;
  private readonly p_publisher = new LeaguePublisher();
  private p_league?: LeagueState;
  private p_leagueStore?:Awaited<ReturnType<Database["loadLeagueAsync"]>>;
  private p_clients = new Set<Connection>();
  private readonly p_queue: RoomQueue;
  private p_counters=new Map<string,number>();
  private p_reservations=new Set<string>();
  private p_waiting=new Map<string,string>();
  private p_releases=new Set<string>();
  private p_clock=new TurnTimer();

  get quick(){return this.name.startsWith("quick:");}
  private p_draining=false;

  beginDrain() {
    this.p_draining=true;
  }

  get busy() {
    return this.p_league ? this.p_league.matches.size>0 : !!this.p_room.game && !this.p_room.game.handOver;
  }

  canRejoin(_token:string) {
    return this.p_league ? !!findDuel(this.p_league,_token) : !!this.p_room.tokens[_token];
  }
  get deep(){return this.name.startsWith("quick:deep:");}
  private get buyIn(){return this.deep?deepTable.stack:START_STACK;}
  ready(){return this.p_queue.ready();}
  async refreshPortraitAsync(){
    if(this.p_league) await this.saveLeagueAsync(this.p_league);
    else this.broadcastState();
  }
  refreshVisibility(){
    this.enqueue(async()=>{
      if(this.p_league && this.p_publisher.needsRefresh(this.database)) await this.saveLeagueAsync(this.p_league);
    });
  }
  refreshAlias(_token:string){
    this.enqueue(async()=>{
      const state=this.p_league;
      const user=state?.users.get(_token);
      if(!state || !user) return;
      const alias=await this.database.aliasAsync(_token);
      if(!alias || alias===user.name) return;
      user.name=alias;
      state.revision=(state.revision??0)+1;
      await this.saveLeagueAsync(state);
    });
  }
  hasPlace(_token:string){return !!this.p_room.tokens[_token] || this.p_reservations.has(_token);}
  hasSpace(){return Object.keys(this.p_room.tokens).length+this.p_reservations.size<MAX_SEATS;}
  activePeople(){return this.p_room.seats.filter(seat=>seat && !seat.isBot && seat.connected && !seat.away && !seat.leaving).length+this.p_reservations.size;}
  reserve(_token:string){if(!this.p_room.tokens[_token]) this.p_reservations.add(_token);}

  private increment(_event:string) {
    this.p_counters.set(_event,(this.p_counters.get(_event)??0)+1);
  }

  private flushCounters() {
    for(const [event,hits] of this.p_counters){
      void this.database.countAsync("server",event,hits).catch(()=>console.warn("Не удалось обновить общий счётчик",event));
    }
    this.p_counters.clear();
  }

  constructor(
    private name: string,
    private database: Database,
    _idle: () => void,
    _failed: (_error: Error) => void,
  ) {
    this.p_queue = new RoomQueue({
      alarmAsync: () => this.alarmAsync(),
      onIdle: () => { if (!this.p_clients.size) _idle(); },
      onFailure: _failed
    });
    this.p_wallets=new TableWallets(database.balanceAsync);
    this.enqueue(() => this.restoreAsync());
  }

  enqueue(_task: () => Promise<void>) {
    this.p_queue.enqueue(_task);
  }

  shutdownAsync() {
    return this.p_queue.shutdownAsync();
  }

  private async restoreAsync() {
    if (this.name === LEAGUE) {
      this.p_leagueStore=await this.database.loadLeagueAsync();
      this.p_league=this.p_leagueStore.state;
      await this.database.clearWaitingAsync(this.name,[...new Set(this.p_league.matches.values())].flatMap(match=>match.ids));
      this.p_league.onEvent=event=>this.increment(event);
      advanceLeague(this.p_league, Date.now());
      const disconnectedAt=Date.now();
      for (const match of new Set(this.p_league.matches.values())) {
        for (const token of match.ids) presence(this.p_league, token, false, disconnectedAt);
      }
      await this.saveLeagueAsync(this.p_league);
      return;
    }
    const saved = await this.database.loadAsync<RoomData & {allowCoach?:boolean}>(this.name);
    if(this.quick) await this.database.clearWaitingAsync(this.name,Object.keys(saved?.tokens??{}));
    if (!saved) return;
    if(saved.allowCoach===false){
      for(const seat of saved.seats) if(seat && !seat.isBot) seat.coached=true;
    }
    delete saved.allowCoach;
    this.p_room = saved;
    for (const seat of saved.seats) {
      if(!seat) continue;
      if(!seat.isBot) {
        seat.connected=false;
        seat.auto=false;
        if(this.quick) seat.expires??=Date.now()+SEAT_GRACE_MS;
      }
      else if(seat.personality){
        const name=rivals[seat.personality].name;
        seat.name=name+(saved.seats.some(other=>other!==seat && other?.name===name)?" · Бот":"");
        const player=saved.game?.players.find(entry=>entry.id===seat.seatId);
        if(player) player.name=seat.name;
      }
    }
    await this.commitAsync();
  }

  async connectAsync(_conn: Connection) {
    this.p_clients.add(_conn);
    const { token } = _conn;
    if (this.p_league) {
      presence(this.p_league, token, true, Date.now());
      return this.saveLeagueAsync(this.p_league);
    }
    const seat = this.seatByToken(token);
    if (seat) {
      if(this.quick && progressEnabled) await this.p_wallets.restoreAsync(token);
      seat.connected = true;
      delete seat.expires;
      if (seat.away && !seat.timeouts && !seat.leaving) seat.away = false;
      await this.commitAsync();
    } else {
      this.send(_conn, {type:"state",view:roomView(this.p_room,this.name,this.quick,null)});
    }
  }

  async disconnectAsync(_conn: Connection) {
    if (!this.p_clients.delete(_conn)) return;
    const { token } = _conn;
    if ([...this.p_clients].some(client => client.token === token)) return this.refreshPortraitAsync();
    const queued = this.p_waiting.delete(token);
    const reserved = this.p_reservations.delete(token);
    if (this.p_league) {
      if(this.p_league.waiting.has(token)) await this.database.releaseAsync(token,this.name);
      presence(this.p_league, token, false, Date.now());
      return this.saveLeagueAsync(this.p_league);
    }
    const seat = this.seatByToken(token);
    if (seat) {
      seat.connected = false;
      this.p_room.readyIds=this.p_room.readyIds?.filter(id=>id!==seat.seatId);
      if(this.quick) seat.expires=Date.now()+SEAT_GRACE_MS;
      seat.auto=false;
      await this.commitAsync();
    } else if (queued || reserved) {
      if(queued) await this.database.releaseAsync(token,this.name);
      await this.commitAsync();
    }
  }

  async messageAsync(_conn: Connection, _payload: ClientMessage | import("../../../lib/room/league").LeagueMessage) {
    const {token} = _conn;
    if (!this.p_clients.has(_conn)) return;
    if(this.p_draining && (_payload.type==="queue" || _payload.type==="start" || _payload.type==="sit" ||
      (_payload.type==="social" && ["challenge","accept"].includes(_payload.action)))) {
      this.send(_conn,{type:"error",message:"Обновляем игру. Попробуйте чуть позже."});
      return;
    }
    if(this.p_league) {
      let audience:string[]|undefined;
      let finalHand:GameState|undefined;
      const now=Date.now();
      const due=[...this.p_league.matches.values()].some(match=>match.deadline<=now || Object.values(match.offline).some(at=>at<=now));
      if(due) advanceLeague(this.p_league,now);
      try {
        const message=_payload;
        switch(message.type){
          case "sit":case "back":case "start":case "addBot":case "removeBot":case "kick":
            throw new Error("Недоступно в лиге");
        }
        const pixelId=message.type==="queue" && !this.p_league.users.has(token)
          ? await this.database.pixelIdAsync(token) : undefined;
        if(message.type==="queue" && !message.practice && message.name.trim() && !this.p_league.waiting.has(token) && !findDuel(this.p_league,token)){
          const error=await this.database.reserveAsync(token,this.name,rankedTable.stack);
          if(error){
            this.send(_conn,{type:"error",message:error});
            if(due) await this.saveLeagueAsync(this.p_league);
            return;
          }
        }
        if((message.type==="cancelQueue" || message.type==="leave") && this.p_league.waiting.has(token)){
          await this.database.releaseAsync(token,this.name);
        }
        finalHand=leagueMessage(this.p_league,token,message,now,pixelId);
        if(message.type==="deal" || message.type==="act" || message.type==="react" || message.type==="auto" || message.type==="coach") audience=findDuel(this.p_league,token)?.ids;
        if(message.type==="follow") audience=[token];
      } catch {
        if(_payload.type==="queue" && !this.p_league.waiting.has(token) && !findDuel(this.p_league,token)){
          await this.database.releaseAsync(token,this.name);
        }
        this.send(_conn,{type:"error",message:"Действие недоступно. Проверьте очередь хода."});
        if(due) await this.saveLeagueAsync(this.p_league);
        return;
      }
      await this.saveLeagueAsync(this.p_league,due?undefined:audience,finalHand);
      return;
    }
    const msg=_payload;
    switch(msg.type){
      case "deal":
        if(this.canDeal(token) && (this.p_room.game?.handNumber ?? 0)===msg.hand){
          const ready=this.p_room.readyIds??=[];
          const id=this.p_room.tokens[token];
          if(ready.includes(id)) return;
          ready.push(id);
          await this.commitAsync();
        }
        return;
      case "queue":case "cancelQueue":case "social":case "follow":return;
    }
    if(msg?.type==="sit" && this.deep && this.p_reservations.has(token)){
      if(!progressEnabled || await this.database.balanceAsync(token)<deepTable.unlock){
        this.p_reservations.delete(token);
        this.send(_conn,{type:"error",seatUnavailable:true,message:"Для стола 2/5 нужно "+deepTable.unlock+" фишек"});
        return;
      }
    }
    if(msg.type==="sit" && this.quick && progressEnabled && this.p_reservations.has(token) && !this.p_waiting.has(token) && msg.name.trim()){
      const error=await this.database.reserveAsync(token,this.name,this.buyIn);
      if(error){
        this.p_reservations.delete(token);
        this.send(_conn,{type:"error",seatUnavailable:true,message:error});
        return;
      }
    }
    try {
      this.handle(token, msg);
    } catch (e) {
      this.send(_conn, { type: "error", message: (e as Error).message });
      return;
    }
    await this.commitAsync();
  }

  private handle(_token: string, _msg: ClientMessage) {
    const me = this.seatByToken(_token);
    const isHost = !!me && me.seatId === this.p_room.hostSeatId;
    const hostOnly = () => {
      if (!isHost || this.quick) throw new Error("Это может сделать только ведущий");
    };

    switch (_msg.type) {
      case "react":
        if(!me) throw new Error("Сначала займите место");
        react(this.p_room.game,me.seatId,this.p_room.reactions??={},_msg.hand,_msg.face);
        break;
      case "sit": {
        if (me) throw new Error("Вы уже за столом");
        const name = _msg.name.trim().slice(0, 16);
        if (!name) throw new Error("Введите имя");
        if(this.quick){
          if(!this.p_reservations.has(_token)) throw new Error("Откройте быстрый стол заново");
          this.p_waiting.set(_token,name);
        }else sit(this.p_room,false,_token,name,freeSeat(this.p_room,_msg.seatIndex));
        break;
      }
      case "leave": {
        if(this.p_waiting.delete(_token)) this.p_releases.add(_token);
        this.p_reservations.delete(_token);
        if (!me) return;
        if(this.quick && this.p_room.game && !this.p_room.game.handOver){
          me.leaving=true;
          if(_msg.afterHand!==true){
            me.away=true;
            me.auto=false;
          }
        }else if (this.inHand(me.seatId)) {
          me.leaving = true;
          this.foldIfToAct(me.seatId);
        } else this.removeSeat(me.seatId);
        break;
      }
      case "back": {
        if (!me || me.leaving) return;
        me.away = false;
        me.timeouts = 0;
        break;
      }
      case "start":
        hostOnly();
        this.p_room.started = true;
        break;
      case "addBot": {
        hostOnly();
        addBot(this.p_room,_msg.seatIndex);
        break;
      }
      case "removeBot":
      case "kick": {
        hostOnly();
        const target = this.seatById(_msg.seatId);
        if (!target || target.seatId === this.p_room.hostSeatId) return;
        if (_msg.type === "removeBot" && !target.isBot) return;
        if (this.inHand(target.seatId)) {
          target.leaving = true;
          this.foldIfToAct(target.seatId);
        } else this.removeSeat(target.seatId);
        break;
      }
      case "auto":
        if(!me || typeof _msg.on!=="boolean" || (_msg.on && !me.coached)) throw new Error("Автоход недоступен");
        me.auto=_msg.on;
        break;
      case "coach":
        if (!me) throw new Error("Сначала займите место");
        if (typeof _msg.on !== "boolean") throw new Error("Неверная настройка");
        me.coached = _msg.on;
        if(!_msg.on) me.auto=false;
        break;
      case "act": {
        if (!me) throw new Error("Сначала займите место");
        if(_msg.automatic && !me.auto) throw new Error("Автоход отключён");
        const g = this.p_room.game;
        if (!g || g.handOver) throw new Error("Дождитесь следующей раздачи");
        if (g.players[g.toAct]?.id !== me.seatId) throw new Error("Сейчас ход соперника");
        if(this.p_room.turnDeadline!==null && Date.now()>=this.p_room.turnDeadline) throw new Error("Время вышло");
        if (_msg.hand !== g.handNumber || _msg.step !== g.history.length) throw new Error("Устаревший ход");
        const action = _msg.action;
        if (!action || !["fold","check","call","allin","raise","bet"].includes(action.type) ||
          (["bet","raise"].includes(action.type) && !Number.isSafeInteger(action.amount))) throw new Error("Неверный ход");
        this.apply(action,_msg.automatic || me.auto?me:undefined);
        me.timeouts = 0;
        break;
      }
    }
  }

  private apply(_action: PlayerAction,_automatic?:SeatRecord) {
    const g = this.p_room.game!;
    this.p_room.game = applyAction(g, _action);
    if(_automatic && this.quick) _automatic.usedAuto=true;
    if (this.p_room.game.handOver) this.endHand();
  }

  private foldIfToAct(_seatId: string) {
    const g = this.p_room.game;
    if (g && !g.handOver && g.players[g.toAct]?.id === _seatId) {
      this.apply({ type: legalActions(g).canCheck ? "check" : "fold" });
    }
  }

  private endHand() {
    this.increment("room_hand");
    if(this.quick) this.p_results=handResults(this.p_room);
    const g = this.p_room.game!;
    for (const p of g.players) {
      const seat = this.seatById(p.id);
      if (seat) seat.stack = p.stack;
    }
    for (const s of this.p_room.seats) if (s?.leaving) this.removeSeat(s.seatId);
    this.p_room.turnDeadline = null;
    this.p_room.nextHandAt = Date.now() + (this.quick ? QUICK_HAND_MS : NEXT_HAND_MS);
  }

  private async dealHandAsync() {
    if(this.p_draining) {
      this.p_room.nextHandAt=null;
      return;
    }
    if(this.quick) fillTable(this.p_room,this.p_waiting,this.p_reservations,true,this.buyIn);
    if(this.quick && progressEnabled){
      await this.p_wallets.prepareAsync(this.p_room,this.buyIn);
      for(const seat of this.p_room.seats){
        if(!seat || seat.isBot || seat.stack>0) continue;
        for(const client of this.p_clients) if(this.p_room.tokens[client.token]===seat.seatId){
          this.send(client,{type:"error",seatUnavailable:true,message:"Недостаточно фишек для следующей раздачи"});
        }
        this.removeSeat(seat.seatId);
      }
    }
    this.p_room.reactions={};
    this.p_room.readyIds=[];
    const eligible = this.p_room.seats
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s && !s.away && !s.leaving && (s.isBot || s.connected)) as { s: SeatRecord; i: number }[];
    if (eligible.length < 2 || !eligible.some(({s}) => !s.isBot)) {
      this.p_room.game = this.p_room.game?.handOver ? this.p_room.game : null;
      this.p_room.nextHandAt = null;
      return;
    }
    for (const { s } of eligible) {
      if (s.stack <= 0) s.stack = this.buyIn;
      delete s.usedAuto;
      delete s.forced;
    }

    // Move the button clockwise to the next eligible seat after the previous button
    const prevIdx = this.p_room.seats.findIndex((s) => s?.seatId === this.p_room.buttonSeatId);
    const next =
      eligible.find(({ i }) => i > prevIdx) ?? eligible[0];
    const button = eligible.indexOf(next);
    this.p_room.buttonSeatId = next.s.seatId;
    this.p_room.handNumber++;
    this.p_room.game = newHand(
      eligible.map(({ s }) => ({ id: s.seatId, name: s.name, stack: s.stack, isHuman: !s.isBot })),
      button,
      { handNumber:this.p_room.handNumber,...(this.deep?{sb:deepTable.sb,bb:deepTable.bb}:{}) }
    );
    this.p_room.nextHandAt = null;
    this.p_room.turnKey = null;
    if (this.p_room.game.handOver) this.endHand();
  }

  private async alarmAsync() {
    if(this.p_league) return this.saveLeagueAsync(this.p_league);
    const r = this.p_room;
    const now = Date.now();
    const g = r.game;
    if (g && !g.handOver) {
      const actor = g.players[g.toAct];
      const seat = this.seatById(actor.id)!;
      if (seat.isBot && this.p_clock.botAt<=now) {
        this.apply(botDecision(g, PROFILES[seat.personality!]));
      } else if (r.turnDeadline !== null && now >= r.turnDeadline) {
        seat.forced=true;
        // Timed out: check if possible, otherwise fold. Two timeouts in a row sits them out.
        if (!seat.away && !seat.leaving) {
          this.increment("room_timeout");
          seat.timeouts++;
          if (seat.timeouts >= 2) {
            seat.away = true;
            seat.auto = false;
          }
        }
        r.game=applyTimeout(g);
        if(r.game.handOver) this.endHand();
      }
    } else if (r.started && r.nextHandAt !== null && now >= r.nextHandAt - 50) {
      await this.dealHandAsync();
    }
    await this.commitAsync();
  }

  // ---------- persistence + broadcast ----------

  private async saveLeagueAsync(_state:LeagueState,_audience?:string[],_finalHand?:GameState) {
    const due=[..._state.matches.values()].some(match=>match.deadline<=Date.now());
    const deadline=advanceLeague(_state,Date.now());
    const next = Number.isFinite(deadline) ? deadline : null;
    await this.p_leagueStore!.saveAsync();
    this.flushCounters();
    await this.p_publisher.publishAsync(_state, this.database, this.p_clients, next, due,
      _deadline => this.p_queue.schedule(_deadline), (_conn, _view) => this.send(_conn, _view),
      _audience, _finalHand);
  }

  private async commitAsync() {
    let expiry=Infinity;
    while(this.p_room.game && !this.p_room.game.handOver){
      const actor=this.p_room.game.players[this.p_room.game.toAct];
      const seat=this.seatById(actor.id);
      if(!seat?.leaving || (this.quick && !seat.away)) break;
      this.foldIfToAct(actor.id);
    }
    if(this.quick){
      for(const seat of this.p_room.seats){
        if(!seat?.expires) continue;
        if(seat.expires>Date.now()){expiry=Math.min(expiry,seat.expires);continue;}
        delete seat.expires;
        if(this.p_room.game && !this.p_room.game.handOver && this.p_room.game.players.some(player=>player.id===seat.seatId)) seat.leaving=true;
        else this.removeSeat(seat.seatId);
      }
      fillTable(this.p_room,this.p_waiting,this.p_reservations,false,this.buyIn);
    }
    const room=this.p_room;
    if(room.started && room.nextHandAt && room.readyIds?.length){
      const humans=room.seats.filter(seat=>seat && !seat.isBot && !seat.away && !seat.leaving);
      room.readyIds=room.readyIds.filter(id=>humans.some(seat=>seat?.seatId===id && seat.connected));
      if(!this.p_waiting.size && !this.p_reservations.size && humans.length && humans.length===room.readyIds.length){
        await this.dealHandAsync();
      }
    }
    const timer=this.p_draining && !this.busy ? null : this.p_clock.scheduleNext(this.p_room,this.quick);
    const due=Math.min(timer??Infinity,expiry);
    const at=Number.isFinite(due)?due:null;
    const updates=await this.database.saveAsync(this.name, this.p_room, at,this.p_results);
    this.p_wallets.settle(this.p_room,updates);
    for(const player of this.p_releases) await this.database.releaseAsync(player,this.name);
    this.p_releases.clear();
    this.p_results=[];
    this.flushCounters();
    this.p_queue.schedule(at);
    this.broadcastState();
  }

  private canDeal(_token:string) {
    const room=this.p_room;
    if(!room.started || (room.game && !room.game.handOver) || !room.nextHandAt) return false;
    const me=this.seatByToken(_token);
    return !!me && !me.isBot && me.connected && !me.away && !me.leaving;
  }

  private broadcastState() {
    for (const conn of this.p_clients) {
      const token = conn.token;
      this.send(conn, { type: "state", view: {...roomView(this.p_room,this.name,this.quick,this.p_room.tokens[token]??null),canDeal:this.canDeal(token),joining:!!(this.p_waiting.size || this.p_reservations.size),wallet:this.p_wallets.get(token),waitingForSeat:this.p_waiting.has(token)} });
    }
  }

  private send(_conn: Connection, _msg: ServerMessage | ReturnType<typeof leagueView>) {
    if (_conn.socket.readyState !== WebSocket.OPEN) return;
    if (_conn.socket.bufferedAmount > 512 * 1024) return _conn.socket.terminate();
    const view=_msg.type==="state"?_msg.view:undefined;
    if(view){
      if (this.quick && view.mySeatId) view.tableKey = this.tableKey;
      for(const client of this.p_clients){
        const id=this.p_room.tokens[client.token];
        const seat=id && view.seats.find(item=>item?.seatId===id);
        if(seat && !seat.isBot) seat.profile=client.profile;
      }
    }
    _conn.socket.send(JSON.stringify(_msg));
  }

  // ---------- helpers ----------

  private seatByToken(_token: string) {
    const id = this.p_room.tokens[_token];
    return id ? this.seatById(id) : null;
  }
  private seatById(_id: string) {
    return this.p_room.seats.find((s) => s?.seatId === _id) ?? null;
  }
  private inHand(_seatId: string) {
    const g = this.p_room.game;
    return !!g && !g.handOver && g.players.some((p) => p.id === _seatId && !p.folded);
  }
  private removeSeat(_seatId: string) {
    const idx = this.p_room.seats.findIndex((s) => s?.seatId === _seatId);
    if (idx < 0) return;
    this.p_room.seats[idx] = null;
    for (const [token,id] of Object.entries(this.p_room.tokens)) if(id===_seatId){
      if(this.quick) this.p_releases.add(token);
      this.p_wallets.delete(token);
      delete this.p_room.tokens[token];
    }
    if (this.p_room.hostSeatId === _seatId) {
      // Hand host to the next human at the table
      this.p_room.hostSeatId = this.p_room.seats.find((s) => s && !s.isBot)?.seatId ?? null;
    }
  }
}
