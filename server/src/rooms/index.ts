import {roomView,type RoomData,type SeatRecord} from "./roomView";
import {addBot,freeSeat,sit} from "./seating";
import {fillTable,SEAT_GRACE_MS} from "./quickTable";
import {deepTable} from "../../../lib/room/progress";
import {handResults,progressEnabled,type QuickResult} from "../progression";
import {NEXT_HAND_DELAY_MS,TurnTimer} from "./turnTimer";
import { WebSocket } from "ws";
import type { Database } from "../database";
import { applyAction, GameState, legalActions, newHand, PlayerAction } from "../../../lib/game";
import {botDecision,PROFILES,rivals} from "../../../lib/game/bots";
import { LEAGUE, advanceLeague, leagueView, leagueMessage, presence, boards, findDuel, type LeagueState } from "../../../lib/room/league";
import {
  ClientMessage,
  TableProfile,
  MAX_SEATS,
  react,
  ServerMessage,
  START_STACK,
} from "../../../lib/room/protocol";

interface Connection {
  profile?:TableProfile;
  socket: WebSocket;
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
  private room = emptyRoom();
  private results:QuickResult[]=[];
  private wallets=new Map<string,{balance:number;bonus:number}>();
  private visibilityRevision=-1;
  private boardVersion=0;
  private privateProfiles=new Map<string,number>();
  private league?: LeagueState;
  private leagueStore?:Awaited<ReturnType<Database["loadLeagueAsync"]>>;
  private ranking?: ReturnType<typeof boards>;
  private clients = new Set<Connection>();
  private timer?: ReturnType<typeof setTimeout>;
  private deadline: number | null = null;
  private queue = Promise.resolve();
  private pending = 0;
  private stopping = false;
  private counters=new Map<string,number>();
  private reservations=new Set<string>();
  private waiting=new Map<string,string>();
  private clock=new TurnTimer();

  get quick(){return this.name.startsWith("quick:");}
  get deep(){return this.name.startsWith("quick:deep:");}
  ready(){return this.queue;}
  refreshVisibility(){
    this.enqueue(async()=>{
      if(this.league && this.visibilityRevision!==this.database.visibilityRevision) await this.saveLeagueAsync(this.league);
    });
  }
  hasPlace(token:string){return !!this.room.tokens[token] || this.reservations.has(token);}
  hasSpace(){return Object.keys(this.room.tokens).length+this.reservations.size<MAX_SEATS;}
  activePeople(){return this.room.seats.filter(seat=>seat && !seat.isBot && seat.connected && !seat.away && !seat.leaving).length+this.reservations.size;}
  reserve(token:string){if(!this.room.tokens[token]) this.reservations.add(token);}

  private increment(event:string) {
    this.counters.set(event,(this.counters.get(event)??0)+1);
  }

  private flushCounters() {
    for(const [event,hits] of this.counters){
      void this.database.countAsync("server",event,hits).catch(()=>console.warn("Не удалось обновить общий счётчик",event));
    }
    this.counters.clear();
  }

  constructor(
    private name: string,
    private database: Database,
    private idle: () => void,
    private failed: (error: Error) => void,
  ) {
    this.enqueue(() => this.restoreAsync());
  }

  enqueue(_task: () => Promise<void>) {
    if (this.stopping) return;
    this.pending++;
    this.queue = this.queue.then(async () => {
      if (!this.stopping && this.deadline !== null && this.deadline <= Date.now()) await this.alarmAsync();
      await _task();
    }).catch(error => {
      this.stopping = true;
      this.failed(error);
    }).finally(() => {
      this.pending--;
      if (!this.pending && !this.clients.size && this.deadline === null) this.idle();
    });
  }

  async shutdownAsync() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.queue;
  }

  private schedule(_deadline: number | null) {
    clearTimeout(this.timer);
    this.deadline = _deadline;
    if (_deadline === null || this.stopping) return;
    this.timer = setTimeout(() => {
      this.enqueue(async () => {
        if (this.deadline === _deadline && this.deadline > Date.now()) this.schedule(this.deadline);
      });
    }, Math.max(1, _deadline - Date.now()));
  }

  private async restoreAsync() {
    if (this.name === LEAGUE) {
      this.leagueStore=await this.database.loadLeagueAsync();
      this.league=this.leagueStore.state;
      this.league.onEvent=event=>this.increment(event);
      advanceLeague(this.league, Date.now());
      for (const match of new Set(this.league.matches.values())) {
        for (const token of match.ids) presence(this.league, token, false, Date.now());
      }
      await this.saveLeagueAsync(this.league);
      return;
    }
    const saved = await this.database.loadAsync<RoomData & {allowCoach?:boolean}>(this.name);
    if (!saved) return;
    if(saved.allowCoach===false){
      saved.allowAuto=false;
      for(const seat of saved.seats) if(seat && !seat.isBot) seat.coached=true;
    }
    delete saved.allowCoach;
    this.room = saved;
    for (const seat of saved.seats) {
      if(!seat) continue;
      if(!seat.isBot) {seat.connected=false;seat.auto=false;if(this.quick) seat.expires??=Date.now()+SEAT_GRACE_MS;}
      else if(seat.personality){
        const name=rivals[seat.personality].name;
        seat.name=name+(saved.seats.some(other=>other!==seat && other?.name===name)?" · Бот":"");
        const player=saved.game?.players.find(entry=>entry.id===seat.seatId);
        if(player) player.name=seat.name;
      }
    }
    await this.commitAsync();
  }

  async connectAsync(conn: Connection) {
    this.clients.add(conn);
    const { token } = conn;
    if (this.league) {
      presence(this.league, token, true, Date.now());
      return this.saveLeagueAsync(this.league);
    }
    const seat = this.seatByToken(token);
    if (seat) {
      if(this.quick && progressEnabled && !this.wallets.has(token)){
        this.wallets.set(token,{balance:await this.database.balanceAsync(token),bonus:0});
      }
      seat.connected = true;
      delete seat.expires;
      if (seat.away && !seat.timeouts) seat.away = false;
      await this.commitAsync();
    } else {
      this.send(conn, {type:"state",view:roomView(this.room,this.name,this.quick,null)});
    }
  }

  async disconnectAsync(conn: Connection) {
    if (!this.clients.delete(conn)) return;
    const { token } = conn;
    if ([...this.clients].some(client => client.token === token)) return;
    this.reservations.delete(token);
    this.waiting.delete(token);
    if (this.league) {
      presence(this.league, token, false, Date.now());
      return this.saveLeagueAsync(this.league);
    }
    const seat = this.seatByToken(token);
    if (seat) {
      seat.connected = false;
      if(this.quick) seat.expires=Date.now()+SEAT_GRACE_MS;
      seat.auto=false;
      await this.commitAsync();
    }
  }

  async messageAsync(conn: Connection, raw: string) {
    const {token} = conn;
    if (!this.clients.has(conn)) return;
    if(this.league) {
      let audience:string[]|undefined;
      let finalHand:GameState|undefined;
      const now=Date.now();
      const due=[...this.league.matches.values()].some(match=>match.deadline<=now || Object.values(match.offline).some(at=>at<=now));
      if(due) advanceLeague(this.league,now);
      try {
        const message=JSON.parse(raw);
        finalHand=leagueMessage(this.league,token,message,now);
        if(message.type==="act" || message.type==="react" || message.type==="auto" || message.type==="coach") audience=findDuel(this.league,token)?.ids;
        if(message.type==="follow") audience=[token];
      } catch {
        this.send(conn,{type:"error",message:"Действие недоступно. Проверьте очередь хода."});
        if(due) await this.saveLeagueAsync(this.league);
        return;
      }
      await this.saveLeagueAsync(this.league,due?undefined:audience,finalHand);
      return;
    }
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if(msg?.type==="sit" && this.deep && this.reservations.has(token)){
      if(!progressEnabled || await this.database.balanceAsync(token)<deepTable.unlock){
        this.reservations.delete(token);
        this.send(conn,{type:"error",message:"Для стола 2/5 нужно "+deepTable.unlock+" фишек"});
        return;
      }
    }
    try {
      this.handle(token, msg);
    } catch (e) {
      this.send(conn, { type: "error", message: (e as Error).message });
      return;
    }
    await this.commitAsync();
  }

  private handle(token: string, msg: ClientMessage) {
    const me = this.seatByToken(token);
    const isHost = !!me && me.seatId === this.room.hostSeatId;
    const hostOnly = () => {
      if (!isHost || this.quick) throw new Error("Это может сделать только ведущий");
    };

    switch (msg.type) {
      case "react":
        if(!me) throw new Error("Сначала займите место");
        react(this.room.game,me.seatId,this.room.reactions??={},msg.hand,msg.face);
        break;
      case "sit": {
        if (me) throw new Error("Вы уже за столом");
        const name = msg.name.trim().slice(0, 16);
        if (!name) throw new Error("Введите имя");
        if(this.quick){
          if(!this.reservations.has(token)) throw new Error("Откройте быстрый стол заново");
          this.waiting.set(token,name);
        }else sit(this.room,false,token,name,freeSeat(this.room,msg.seatIndex));
        break;
      }
      case "leave": {
        this.waiting.delete(token);
        this.reservations.delete(token);
        if (!me) return;
        if(this.quick && this.room.game && !this.room.game.handOver){
          me.leaving=true;
        }else if (this.inHand(me.seatId)) {
          me.leaving = true;
          this.foldIfToAct(me.seatId);
        } else this.removeSeat(me.seatId);
        break;
      }
      case "back": {
        if (!me) return;
        me.away = false;
        me.timeouts = 0;
        break;
      }
      case "start":
        hostOnly();
        this.room.started = true;
        break;
      case "addBot": {
        hostOnly();
        addBot(this.room,msg.seatIndex);
        break;
      }
      case "removeBot":
      case "kick": {
        hostOnly();
        const target = this.seatById(msg.seatId);
        if (!target || target.seatId === this.room.hostSeatId) return;
        if (msg.type === "removeBot" && !target.isBot) return;
        if (this.inHand(target.seatId)) {
          target.leaving = true;
          this.foldIfToAct(target.seatId);
        } else this.removeSeat(target.seatId);
        break;
      }
      case "allowAuto":
        hostOnly();
        if(typeof msg.on!=="boolean") throw new Error("Неверная настройка");
        this.room.allowAuto=msg.on;
        if(!msg.on) for(const seat of this.room.seats) if(seat) seat.auto=false;
        break;
      case "auto":
        if(!me || typeof msg.on!=="boolean" || (msg.on && (!me.coached || this.room.allowAuto===false))) throw new Error("Автоход недоступен");
        me.auto=msg.on;
        break;
      case "coach":
        if (!me) throw new Error("Сначала займите место");
        if (typeof msg.on !== "boolean") throw new Error("Неверная настройка");
        me.coached = msg.on;
        if(!msg.on) me.auto=false;
        break;
      case "act": {
        if (!me) throw new Error("Сначала займите место");
        if(msg.automatic && !me.auto) throw new Error("Автоход отключён");
        const g = this.room.game;
        if (!g || g.handOver) throw new Error("Дождитесь следующей раздачи");
        if (g.players[g.toAct]?.id !== me.seatId) throw new Error("Сейчас ход соперника");
        if (msg.hand !== g.handNumber || msg.step !== g.history.length) throw new Error("Устаревший ход");
        const action = msg.action;
        if (!action || !["fold","check","call","allin","raise","bet"].includes(action.type) ||
          (["bet","raise"].includes(action.type) && !Number.isSafeInteger(action.amount))) throw new Error("Неверный ход");
        this.apply(action,msg.automatic || me.auto?me:undefined);
        me.timeouts = 0;
        break;
      }
    }
  }

  private apply(action: PlayerAction,automatic?:SeatRecord) {
    const g = this.room.game!;
    this.room.game = applyAction(g, action);
    if(automatic && this.quick) automatic.usedAuto=true;
    if (this.room.game.handOver) this.endHand();
  }

  private foldIfToAct(seatId: string) {
    const g = this.room.game;
    if (g && !g.handOver && g.players[g.toAct]?.id === seatId) {
      this.apply({ type: legalActions(g).canCheck ? "check" : "fold" });
    }
  }

  private endHand() {
    this.increment("room_hand");
    if(this.quick) this.results=handResults(this.room);
    const g = this.room.game!;
    for (const p of g.players) {
      const seat = this.seatById(p.id);
      if (seat) seat.stack = p.stack;
    }
    for (const s of this.room.seats) if (s?.leaving) this.removeSeat(s.seatId);
    this.room.turnDeadline = null;
    this.room.nextHandAt = Date.now() + NEXT_HAND_DELAY_MS;
  }

  private async dealHand() {
    if(this.quick) fillTable(this.room,this.waiting,this.reservations,true,this.deep?deepTable.stack:START_STACK);
    this.room.reactions={};
    const eligible = this.room.seats
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s && !s.away && !s.leaving && (s.isBot || s.connected)) as { s: SeatRecord; i: number }[];
    if (eligible.length < 2 || !eligible.some(({s}) => !s.isBot)) {
      this.room.game = this.room.game?.handOver ? this.room.game : null;
      this.room.nextHandAt = null;
      return;
    }
    if(this.quick && progressEnabled){
      for(const [player,id] of Object.entries(this.room.tokens)){
        const seat=this.seatById(id);
        if(!seat || seat.isBot) continue;
        const balance=this.wallets.get(player)?.balance??await this.database.balanceAsync(player);
        this.wallets.set(player,{balance,bonus:0});
        seat.stack=Math.min(balance,seat.stack>0?seat.stack:this.deep?deepTable.stack:START_STACK);
      }
    }
    for (const { s } of eligible) {
      if (s.stack <= 0) s.stack = this.deep?deepTable.stack:START_STACK;
      delete s.usedAuto;
      delete s.forced;
    }

    // Move the button clockwise to the next eligible seat after the previous button
    const prevIdx = this.room.seats.findIndex((s) => s?.seatId === this.room.buttonSeatId);
    const next =
      eligible.find(({ i }) => i > prevIdx) ?? eligible[0];
    const button = eligible.indexOf(next);
    this.room.buttonSeatId = next.s.seatId;
    this.room.handNumber++;
    this.room.game = newHand(
      eligible.map(({ s }) => ({ id: s.seatId, name: s.name, stack: s.stack, isHuman: !s.isBot })),
      button,
      { handNumber:this.room.handNumber,...(this.deep?{sb:deepTable.sb,bb:deepTable.bb}:{}) }
    );
    this.room.nextHandAt = null;
    this.room.turnKey = null;
    if (this.room.game.handOver) this.endHand();
  }

  private async alarmAsync() {
    if(this.league) return this.saveLeagueAsync(this.league);
    const r = this.room;
    const now = Date.now();
    const g = r.game;
    if (g && !g.handOver) {
      const actor = g.players[g.toAct];
      const seat = this.seatById(actor.id)!;
      if (seat.isBot && this.clock.botAt<=now) {
        this.apply(botDecision(g, PROFILES[seat.personality!]));
      } else if (r.turnDeadline !== null && now >= r.turnDeadline - 50) {
        seat.forced=true;
        // Timed out: check if possible, otherwise fold. Two timeouts in a row sits them out.
        if (!seat.away && !seat.leaving) {
          this.increment("room_timeout");
          seat.timeouts++;
          if (seat.timeouts >= 2) seat.away = true;
        }
        this.apply({ type: legalActions(g).canCheck ? "check" : "fold" });
      }
    } else if (r.started && r.nextHandAt !== null && now >= r.nextHandAt - 50) {
      await this.dealHand();
    }
    await this.commitAsync();
  }

  // ---------- persistence + broadcast ----------

  private async saveLeagueAsync(state:LeagueState,audience?:string[],finalHand?:GameState) {
    const due=[...state.matches.values()].some(match=>match.deadline<=Date.now());
    const deadline=advanceLeague(state,Date.now());
    const next = Number.isFinite(deadline) ? deadline : null;
    await this.leagueStore!.saveAsync();
    this.flushCounters();
    const connections = [...this.clients];
    const profiles=new Map(connections.map(client=>[state.users.get(client.token)?.id,client.profile]));
    const online=new Set(connections.map(conn=>conn.token)).size;
    const month=new Date().toISOString().slice(0,7);
    if(this.visibilityRevision!==this.database.visibilityRevision){
      this.boardVersion++;
      this.visibilityRevision=this.database.visibilityRevision;
      this.privateProfiles=await this.database.privateProfiles();
      this.ranking=undefined;
    }
    const expired=this.ranking && this.ranking.expires<=Date.now();
    if(expired) this.boardVersion++;
    if(!this.ranking || this.ranking.revision!==state.revision || this.ranking.month!==month || expired){
      this.ranking=boards(state,month,this.privateProfiles);
      audience=undefined;
    }
    const wake=Math.min(next??Infinity,this.ranking.expires);
    this.schedule(Number.isFinite(wake)?Math.min(wake,Date.now()+2147483647):null);
    for(const conn of connections) {
      const token=conn.token;
      if(!token || (!due && audience && !audience.includes(token))) continue;
      const view=leagueView(state,token,online,this.ranking,finalHand);
      view.visibilityRevision=this.boardVersion;
      for(const seat of view.table?.seats??[]) if(seat) seat.profile=profiles.get(seat.seatId);
      if(process.env.TEST_LEAGUE==="true") view.testLeague=true;
      this.send(conn,view);
    }
  }

  private async commitAsync() {
    let expiry=Infinity;
    if(this.quick){
      for(const seat of this.room.seats){
        if(!seat?.expires) continue;
        if(seat.expires>Date.now()){expiry=Math.min(expiry,seat.expires);continue;}
        delete seat.expires;
        if(this.room.game && !this.room.game.handOver && this.room.game.players.some(player=>player.id===seat.seatId)) seat.leaving=true;
        else this.removeSeat(seat.seatId);
      }
      fillTable(this.room,this.waiting,this.reservations,false,this.deep?deepTable.stack:START_STACK);
    }
    const due=Math.min(this.clock.scheduleNext(this.room,this.quick)??Infinity,expiry);
    const at=Number.isFinite(due)?due:null;
    const updates=await this.database.saveAsync(this.name, this.room, at,this.results);
    for(const {player,balance,bonus} of updates){
      if(this.room.tokens[player]) this.wallets.set(player,{balance,bonus});
    }
    this.results=[];
    this.flushCounters();
    this.schedule(at);
    this.broadcastState();
  }

  private broadcastState() {
    for (const conn of this.clients) {
      const token = conn.token;
      this.send(conn, { type: "state", view: {...roomView(this.room,this.name,this.quick,this.room.tokens[token]??null),wallet:this.wallets.get(token),waitingForSeat:this.waiting.has(token)} });
    }
  }

  private send(conn: Connection, msg: ServerMessage | ReturnType<typeof leagueView>) {
    if (conn.socket.readyState !== WebSocket.OPEN) return;
    if (conn.socket.bufferedAmount > 512 * 1024) return conn.socket.terminate();
    const view=msg.type==="state"?msg.view:undefined;
    if(view?.mySeatId){
      for(const client of this.clients){
        const id=this.room.tokens[client.token];
        const seat=id && view.seats.find(item=>item?.seatId===id);
        if(seat && !seat.isBot) seat.profile=client.profile;
      }
    }
    conn.socket.send(JSON.stringify(msg));
  }

  // ---------- helpers ----------

  private seatByToken(token: string) {
    const id = this.room.tokens[token];
    return id ? this.seatById(id) : null;
  }
  private seatById(id: string) {
    return this.room.seats.find((s) => s?.seatId === id) ?? null;
  }
  private inHand(seatId: string) {
    const g = this.room.game;
    return !!g && !g.handOver && g.players.some((p) => p.id === seatId && !p.folded);
  }
  private removeSeat(seatId: string) {
    const idx = this.room.seats.findIndex((s) => s?.seatId === seatId);
    if (idx < 0) return;
    this.room.seats[idx] = null;
    for (const [token,id] of Object.entries(this.room.tokens)) if(id===seatId){
      this.wallets.delete(token);
      delete this.room.tokens[token];
    }
    if (this.room.hostSeatId === seatId) {
      // Hand host to the next human at the table
      this.room.hostSeatId = this.room.seats.find((s) => s && !s.isBot)?.seatId ?? null;
    }
  }
}
