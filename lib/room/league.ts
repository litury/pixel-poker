import { applyAction, applyTimeout, newHand, type GameState, type PlayerAction } from "../game";
import {publicReview,type Review} from "./review";
import {blocked,clearChallenges,recordMeeting,socialAction,socialView,type Network,type SocialMessage,type SocialView} from "./social";
import { DUEL_SECONDS, MAX_SEATS, NEXT_HAND_MS, react, redactGame, START_STACK, type RoomView } from "./protocol";

export const LEAGUE = "ranked-v1";
export const ROUNDS = 6;
export const levels=[1030,1120,1250,1400] as const;
const divisions=["Бронза","Серебро","Золото","Алмаз","Легенда"] as const;
export function rankProgress(rating:number){
  const next=levels.find(level=>level>rating);
  const floor=next?levels[levels.indexOf(next)-1]??1000:levels[levels.length-1];
  return {next,floor};
}
export function division(rating:number){
  const index=levels.findIndex(level=>rating<level);
  return divisions[index<0?levels.length:index];
}
const turnMs = DUEL_SECONDS * 1000;
const graceMs = 45000;

export interface Rank {
  balance?:number;
  profit?:number;
  guest?:boolean;
  avatar?:number;
  form?:number[];
  id: string;
  name: string;
  rating: number;
  games: number;
  wins: number;
  place?: number;
  month?: string;
  points?: number;
}

export interface Outcome {
  opponentId:string|null;
  friendly:boolean;
  review?:Review;
  stacks?: number[];
  delta: number;
  opponent: string;
  score: number;
  reason: "chips" | "timeout" | "quit";
}

export interface Duel {
  missed?:Record<string,boolean>;
  id:string;
  usedAuto?:string[];
  auto?:Record<string,boolean>;
  coaching?: Record<string,boolean>;
  reactions?:Record<string,number>;
  friendly?:boolean;
  ids: string[];
  game: GameState;
  deadline: number;
  reconnectUntil?:number;
  offline: Record<string, number>;
}

export interface LeagueState {
  onHand?:(duel:Duel)=>void;
  onFinish?:(duel:Duel,results:Outcome[])=>void;
  onChange?:(token:string)=>void;
  network:Map<string,Network>;
  connected:Set<string>;
  invites:Map<string,{to:string;until:number}>;
  cooldown:Map<string,number>;
  onEvent?:(event:"match_start"|"match_end"|"match_timeout"|"league_hand")=>void;
  revision?:number;
  follows?:Map<string,string[]>;
  users: Map<string, Rank>;
  waiting: Map<string,"ranked">;
  matches: Map<string, Duel>;
  results: Map<string, Outcome>;
}

export function newLeague(): LeagueState {
  return { users: new Map(), waiting:new Map(), matches: new Map(), results: new Map(),network:new Map(),connected:new Set(),invites:new Map(),cooldown:new Map() };
}

export interface LeagueView {
  visibilityRevision?:number;
  testLeague?:boolean;
  finalHand?:GameState;
  social?:SocialView;
  friendly?:boolean;
  season?: Rank[];
  friends?: Rank[];
  month?: string;
  type: "league";
  top: Rank[];
  me?: Rank;
  waiting: boolean;
  online: number;
  result?: Outcome;
  rivalPortrait?:import("./protocol").TableProfile;
  table?: RoomView;
}

export type LeagueMessage =
  | {type:"coach";on:boolean}
  | {type:"auto";on:boolean}
  | {type:"react";hand:number;face:number}
  | SocialMessage
  | {type:"follow";id:string;enabled:boolean}
  | {type:"queue"; name:string;avatar?:number;practice?:boolean}
  | {type:"cancelQueue"}
  | {type:"leave"}
  | {type:"act"; action:PlayerAction; hand:number; step:number;automatic?:boolean};

export function findDuel(state:LeagueState, token:string) {
  const id = state.users.get(token)?.id;
  return id ? state.matches.get(id) : undefined;
}

function finish(state:LeagueState, duel:Duel, score:number, reason:Outcome["reason"],now:number) {
  state.onEvent?.("match_end");
  if(reason==="timeout") state.onEvent?.("match_timeout");
  state.revision=(state.revision??0)+1;
  const month=new Date(now).toISOString().slice(0,7);
  const [first,second] = duel.ids.map(token=>state.users.get(token)!);
  const expected = 1 / (1 + 10 ** ((second.rating-first.rating)/400));
  const delta = duel.friendly?0:Math.round(32 * (score-expected));
  const outcomes:Outcome[]=[];
  for (const [index,player] of [first,second].entries()) {
    const points = index && delta ? -delta : delta;
    const value = index ? 1-score : score;
    const rival=index?first:second;
    recordMeeting(state,player.id,rival.id,value);
    if(!duel.friendly){
      player.points=(player.month===month?player.points??0:0)+(value===1?3:value===0?0:1);
      player.month=month;
      player.rating += points;
      player.games++;
      if(value===1) player.wins++;
    }
    const stacks=reason==="chips" ? [duel.game.players[index].stack,duel.game.players[1-index].stack] : undefined;
    const review=publicReview(duel.game);
    const outcome={score:value,delta:points,opponent:rival.name,opponentId:rival.id,friendly:!!duel.friendly,reason,stacks,review};
    outcomes.push(outcome);
    state.results.set(player.id,outcome);
    state.matches.delete(player.id);
  }
  state.onFinish?.(duel,outcomes);
}

function settle(state:LeagueState, duel:Duel, now:number) {
  const {game} = duel;
  if(game.handOver){
    state.onEvent?.("league_hand");
    state.onHand?.(duel);
  }
  delete duel.reconnectUntil;
  duel.deadline = now + (game.handOver ? NEXT_HAND_MS : turnMs);
  if (!game.handOver || (game.handNumber<ROUNDS && game.players.every(player=>player.stack>0))) return;
  const [first,second] = game.players;
  finish(state,duel,first.stack===second.stack ? 0.5 : Number(first.stack>second.stack),"chips",now);
}

function startMatch(state:LeagueState,ids:string[],now:number,friendly:boolean){
  const seats=ids.map(entry=>{
    const {id,name}=state.users.get(entry)!;
    clearChallenges(state,id);
    state.results.delete(id);
    return {id,name,stack:START_STACK,isHuman:true};
  });
  const game=newHand(seats,crypto.getRandomValues(new Uint8Array(1))[0]%2,{handNumber:1});
  const match={id:crypto.randomUUID(),ids,game,offline:{},deadline:now+turnMs,friendly};
  state.onEvent?.("match_start");
  for(const seat of seats) state.matches.set(seat.id,match);
}

export function leagueMessage(state:LeagueState,token:string,message:LeagueMessage,now:number) {
  const duel = findDuel(state,token);
  if(message.type==="auto" && duel && typeof message.on==="boolean"){
    const id=state.users.get(token)!.id;
    if(message.on && duel.coaching?.[id]===false) throw new Error("Включите тренера");
    (duel.auto??={})[id]=message.on;
    return;
  }
  if(message.type==="coach" && duel && typeof message.on==="boolean"){
    const coaching=duel.coaching??={};
    coaching[state.users.get(token)!.id]=message.on;
    if(!message.on && duel.auto) delete duel.auto[state.users.get(token)!.id];
    return;
  }
  if(message.type==="react" && duel){
    react(duel.game,state.users.get(token)!.id,duel.reactions??={},message.hand,message.face);
    return;
  }
  if(message.type==="social" && !duel){
    const rival=socialAction(state,token,message,now);
    state.onChange?.(token);
    for(const [other,player] of state.users) if(player.id===message.id) state.onChange?.(other);
    if(rival) startMatch(state,[rival,token],now,true);
    return;
  }
  if(message.type==="follow" && !duel){
    const user=state.users.get(token);
    if(!user || user.id===message.id || blocked(state,user.id,message.id) || typeof message.enabled!=="boolean" ||
      ![...state.users.values()].some(entry=>entry.id===message.id && entry.games)) throw new Error("Нет игрока");
    state.follows??=new Map();
    const ids=new Set(state.follows.get(user.id));
    if(message.enabled) ids.add(message.id);
    else ids.delete(message.id);
    if(ids.size>50) throw new Error("Лимит друзей");
    state.follows.set(user.id,[...ids]);
    state.onChange?.(token);
    return;
  }
  if(message.type==="cancelQueue" || message.type==="leave") {
    state.waiting.delete(token);
    if(duel && message.type==="leave") finish(state,duel,Number(duel.ids[1]===token),"quit",now);
    return;
  }
  if(message.type==="queue" && !duel && !state.waiting.has(token)) {
    if(message.practice) throw new Error("Обновите игру для поиска соперника");
    const name=message.name.trim().slice(0,16);
    if(!name) throw new Error("Укажите имя");
    const player=state.users.get(token) ?? {id:crypto.randomUUID(),rating:1000,games:0,wins:0,name};
    if(!state.users.has(token) || player.name!==name) state.revision=(state.revision??0)+1;
    if(typeof message.avatar==="number" && Number.isInteger(message.avatar) && message.avatar>=0 && message.avatar<6 && player.avatar!==message.avatar){
      player.avatar=message.avatar;
      state.revision=(state.revision??0)+1;
    }
    player.name=name;
    state.users.set(token,player);
    state.onChange?.(token);
    state.results.delete(player.id);
    clearChallenges(state,player.id);
    for(const rival of state.waiting.keys()){
      if(blocked(state,player.id,state.users.get(rival)!.id)) continue;
      state.waiting.delete(rival);
      startMatch(state,[rival,token],now,false);
      return;
    }
    state.waiting.set(token,"ranked");
    return;
  }
  if(!duel || message.type!=="act") throw new Error("Действие недоступно в лиге");
  if(message.automatic && !duel.auto?.[state.users.get(token)!.id]) throw new Error("Автоход недоступен");
  const {game}=duel;
  const {action}=message;
  if(game.handOver || now>=duel.deadline || game.players[game.toAct]?.id!==state.users.get(token)?.id ||
      message.hand!==game.handNumber || message.step!==game.history.length ||
      !["fold","check","call","allin","raise","bet"].includes(action.type) ||
      (["raise","bet"].includes(action.type) && !Number.isSafeInteger(action.amount))) {
    throw new Error("Ход недоступен");
  }
  duel.game=applyAction(game,action);
  if(duel.missed) delete duel.missed[game.players[game.toAct].id];
  if(message.automatic && !duel.usedAuto?.includes(token)) (duel.usedAuto??=[]).push(token);
  settle(state,duel,now);
  if(duel.game.handOver && !findDuel(state,token)) return duel.game;
}

export function presence(state:LeagueState,token:string,connected:boolean,now:number) {
  if(connected) state.connected.add(token);
  else state.connected.delete(token);
  if(!connected){
    state.waiting.delete(token);
  }
  const duel=findDuel(state,token);
  const player=state.users.get(token);
  if(!connected && player) clearChallenges(state,player.id);
  if(!duel || !player) return;
  if(!connected && duel.auto) delete duel.auto[player.id];
  if(connected){
    if(duel.offline[player.id] && !duel.game.handOver && duel.game.players[duel.game.toAct]?.id===player.id){
      duel.deadline=Math.min(duel.deadline,now+turnMs);
    }
    delete duel.offline[player.id];
  }
  else if(!duel.offline[player.id]) {
    duel.offline[player.id]=now+graceMs;
    if(!duel.game.handOver && duel.game.players[duel.game.toAct]?.id===player.id){
      duel.reconnectUntil??=Math.min(duel.deadline,now)+graceMs;
      duel.deadline=duel.offline[player.id]=duel.reconnectUntil;
    }
  }
}

export function advanceLeague(state:LeagueState,now:number) {
  let next=Infinity;
  for(const [id,invite] of state.invites){
    if(invite.until<=now) state.invites.delete(id);
    else next=Math.min(next,invite.until);
  }
  for(const [id,until] of state.cooldown) {
    if(until<=now) state.cooldown.delete(id);
    else next=Math.min(next,until);
  }
  for(const duel of new Set(state.matches.values())) {
    const {game}=duel;
    const expired=game.players.findIndex(player=>duel.offline[player.id]<=now);
    if(expired>=0) {
      finish(state,duel,Number(expired===1),"timeout",now);
      continue;
    }
    if(!game.handOver && now>=duel.deadline){
      const actor=game.players[game.toAct];
      if(duel.missed?.[actor.id]){
        finish(state,duel,Number(game.toAct===1),"timeout",now);
        continue;
      }
      (duel.missed??={})[actor.id]=true;
      const token=duel.ids[game.toAct];
      if(!duel.usedAuto?.includes(token)) (duel.usedAuto??=[]).push(token);
      duel.game=applyTimeout(game);
      settle(state,duel,now);
      if(!state.matches.has(actor.id)) continue;
    }else if(game.handOver && now>=duel.deadline) {
      duel.reactions={};
      duel.usedAuto=[];
      duel.game=newHand(game.players,1-game.button,{handNumber:game.handNumber+1});
      settle(state,duel,now);
    }
    const actor=duel.game.players[duel.game.toAct];
    if(!duel.game.handOver && actor && duel.offline[actor.id]){
      duel.reconnectUntil??=duel.offline[actor.id];
      duel.deadline=duel.offline[actor.id]=duel.reconnectUntil;
    }
    next=Math.min(next,duel.deadline,...Object.values(duel.offline));
  }
  return next;
}

export function standings(state:LeagueState,hidden?:ReadonlySet<string>) {
  return [...state.users.values()].filter(player=>player.games>0 && !hidden?.has(player.id))
    .sort((left,right)=>right.rating-left.rating || right.wins-left.wins || left.id.localeCompare(right.id))
    .map((player,index)=>({...player,place:index+1,form:state.network.get(player.id)?.form}));
}

export function boards(state:LeagueState,month=new Date().toISOString().slice(0,7),privateProfiles:ReadonlyMap<string,number>=new Map()){
  const hidden=new Set<string>();
  let expires=Infinity;
  const now=Date.now();
  for(const [token,until] of privateProfiles){
    if(until<=now) continue;
    const user=state.users.get(token);
    if(user) hidden.add(user.id);
    expires=Math.min(expires,until);
  }
  const ranking=standings(state,hidden);
  const season=ranking.filter(entry=>entry.month===month)
    .sort((left,right)=>(right.points??0)-(left.points??0)).slice(0,50)
    .map((entry,index)=>({...entry,place:index+1}));
  const byId=new Map<string,Rank>(ranking.map(entry=>[entry.id,entry]));
  for(const player of state.users.values()) if(!player.games && !hidden.has(player.id)) byId.set(player.id,player);
  return {month,revision:state.revision,season,top:ranking.slice(0,50),byId,expires};
}

export function leagueView(state:LeagueState,token:string,online:number,ranking=boards(state),finalHand?:GameState):LeagueView {
  const user=state.users.get(token);
  const duel=findDuel(state,token);
  const view:LeagueView={type:"league",online,waiting:state.waiting.has(token),friendly:false,
    me:user && (ranking.byId.get(user.id)??user),top:duel?[]:ranking.top,result:user&&state.results.get(user.id)};
  if(!duel){
    if(user && finalHand?.handOver && finalHand.players.some(player=>player.id===user.id)){
      view.finalHand=redactGame(finalHand,user.id);
    }
    if(user) view.social=socialView(state,user,ranking.byId,Date.now());
    view.month=ranking.month;
    view.season=ranking.season;
    view.friends=(user && state.follows?.get(user.id) || []).flatMap(id=>ranking.byId.get(id)??[])
      .sort((left,right)=>right.rating-left.rating);
  }
  if(duel && user) {
    view.friendly=duel.friendly;
    const game=duel.game;
    const seats:RoomView["seats"]=Array(MAX_SEATS).fill(null);
    game.players.forEach((player,index)=>{
      const coached=duel.coaching?.[player.id]??true;
      seats[index*3]={name:player.name,seatId:player.id,isBot:false,connected:!duel.offline[player.id],away:false,leaving:false,coached,auto:coached && !!duel.auto?.[player.id]};
    });
    view.table={reactions:duel.reactions,code:"Лига",seats,mySeatId:user.id,hostSeatId:null,started:true,game:redactGame(game,user.id),
      turnSeconds:duel.offline[game.players[game.toAct]?.id]?graceMs/1000:DUEL_SECONDS,missedTurn:!!duel.missed?.[user.id],
      turnDeadline:game.handOver?null:duel.deadline,nextHandAt:game.handOver?duel.deadline:null,serverNow:Date.now()};
  }
  return view;
}
