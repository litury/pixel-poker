import { createSoloTurns } from "./soloTurns";
import { registerGame } from "./active";
import { createSnapshot } from "./snapshot";
import {beginTable,beginTraining,campaignMove,count,firstAction,observeHand,track} from "@/lib/analytics";
import { archiveHand, type HandRecord, type DecisionRecord } from "@/lib/training/archive";
import { emptyPractice, readPractice, recordTrainingHand, SERIES_LENGTH, type Practice } from "@/lib/training";
import { applyAction, applyTimeout, GameState, legalActions, newHand, PlayerAction, pot, payout } from "@/lib/game";
import { botDecision, Personality, PROFILES, rivals } from "@/lib/game/bots";
import { shuffle } from "@/lib/poker";
import {buildReplay,updateStats} from "./handSummary";
import {evaluate} from "@/lib/poker/evaluator";
import { createAdvice } from "./advice";
import type {Analysis} from "@/lib/coach/analysis";
import type { ActionId, ActionOption, SpotFacts } from "@/lib/poker/spot";
import type { EvEstimate } from "@/lib/poker/ev";
import {
  cardsStr,
  closestOption,
  decisionGrade,
} from "@/lib/coach/analysis";
import type { DecideResponse, SessionStats } from "@/lib/coach/types";
import type { ClientMessage, RoomView } from "@/lib/room/protocol";

const HERO_ID = "hero";
import {START_STACK} from "@/lib/room/protocol";

interface Seat {
  id: string;
  name: string;
  isHuman: boolean;
  personality?: Personality;
}

interface Advice {
  strategy?:Analysis["strategy"];
  draw:Analysis["draw"];
  step: number;
  facts: SpotFacts;
  menu: ActionOption[];
  equity: number;
  evs: EvEstimate[];
  decision: DecideResponse;
}

export interface Store {
  practice: Practice;
  reward:string;
  seats: Seat[];
  game: GameState | null;
  button: number;
  handNumber: number;
  mode: "coach" | "quiz";
  stats: Record<string, SessionStats>;
  advice: Advice | null;
  decisions: DecisionRecord[];
  history: HandRecord[];
  botDelayMs: number;
  manualPause:boolean;
  suspended:boolean;
  setTempo(delay:number):void;
  togglePause():void;
  nextBot():void;
  /** "solo" = local table vs bots; "room" = multiplayer, game state comes from the room server. */
  kind: "solo" | "room";
  /** Engine player id of the person using this browser. */
  heroId: string;
  coachOn: boolean;
  room: RoomView | null;
  /** Server clock minus local clock, for countdowns. */
  clockSkew: number;

  init(): void;
  resetOwner():void;
  pauseSolo(paused:boolean):void;
  startHand(): void;
  skipFoldedHand(): void;
  fastFold(game:GameState):void;
  expireTurn(hand:number,step:number):void;
  skipped?:{hand:number;summary:string};
  humanAct(action: PlayerAction, optionId?: ActionId, automatic?:boolean): void;
  setMode(m: "coach" | "quiz"): void;
  newSession(): void;
  /** Switch the store into multiplayer mode, sending actions with `send`. */
  enterRoom(send: (msg: ClientMessage) => void): void;
  applyRoomView(view: RoomView): void;
  cancelRoomAction():void;
  setCoach(on: boolean): void;
  setAutoPlay(on:boolean):void;
  react(face:number):void;
  dealNow(hand:number):void;
}

let heroStackAtStart = START_STACK;
let sendToRoom: ((msg: ClientMessage) => void) | null = null;
let finishedHand = -1;

function makeSeats(): Seat[] {
  const personalities = shuffle<Personality>(["rock", "tag", "lag", "station", "maniac"]);
  return [
    { id: HERO_ID, name: "Вы", isHuman: true },
    ...personalities.map(personality => ({ id: "bot-"+personality, name:rivals[personality].name, isHuman:false, personality })),
  ];
}

export const useGame = createSnapshot<Store>((set, get) => {
  const coachRequests = createAdvice(get, set);
  let pending:{hand:number;step:number;hero:string;action:PlayerAction;record?:DecisionRecord;automatic:boolean}|undefined;
  let usedAuto=false;
  const turns = createSoloTurns(get, set, () => finishHand(), coachRequests.requestAdviceAsync);
  const { tick } = turns;


  const finishHand = () => {
    const { game, stats } = get();
    if (!game) return;
    const next=updateStats(game,stats);
    const hero = game.players.find((p) => p.id === get().heroId);
    if (!hero) return set({ stats: next, advice: null });
    observeHand(game.handNumber,true);
    const replay=buildReplay(game,hero,heroStackAtStart);
    const record = { hand: game.handNumber, decisions: get().decisions, net: hero.stack - heroStackAtStart,replay };
    if (get().kind === "solo") {
      const category = game.street === "showdown" && !hero.folded ? evaluate([...hero.hole, ...game.board]) >> 20 : -1;
      if(usedAuto || game.history.some(event=>event.timedOut)) set({reward:""});
      else set(recordTrainingHand(get().practice, { ...record, category }));
      track("hand_end");
      if(record.net>0) count("solo_win");
    }
    archiveHand(get().kind,record);
    set({ stats: next, advice: null, history: [...get().history, record].slice(-50) });
  };

  return {
    practice:emptyPractice,
    reward:"",
    seats: makeSeats(),
    game: null,
    button: 0,
    handNumber: 0,
    mode: "coach",
    stats: {},
    advice: null,
    decisions: [],
    history: [],
    botDelayMs: 440,
    manualPause:false,
    suspended:false,
    ...turns.controls,
    kind: "solo",
    heroId: HERO_ID,
    coachOn: true,
    room: null,
    clockSkew: 0,

    resetOwner(){
      turns.cancel();
      coachRequests.cancel();
      pending=undefined;
      sendToRoom=null;
      finishedHand=-1;
      set({kind:"solo",heroId:HERO_ID,game:null,room:null,seats:makeSeats(),handNumber:0,
        history:[],decisions:[],advice:null,stats:{},reward:"",skipped:undefined,practice:readPractice(),
        manualPause:false,suspended:false,coachOn:true});
    },
    init() {
      try{
        const delay=Number(localStorage.getItem("pixel-tempo")??440);
        if([0,440,900,1550].includes(delay)) set({botDelayMs:delay});
      }catch{}
      set({practice:readPractice()});
      if (get().kind === "room") {
        // Coming back from a room: reset to a fresh solo table
        sendToRoom = null;
        set({ kind: "solo", heroId: HERO_ID, coachOn: true, room: null, game: null, seats: makeSeats(), stats: {}, history: [], decisions: [], handNumber: 0, advice: null, skipped:undefined });
      }
      if (get().kind==="solo" && !get().game) {
        beginTraining();
        get().startHand();
      }
    },

    startHand() {
      usedAuto=false;
      coachRequests.cancel();
      turns.cancel();
      const { seats, game, button, handNumber } = get();
      const stacks = new Map(game?.players.map((p) => [p.id, p.stack]) ?? []);
      // Cash game: anyone who busted auto-rebuys to 100 big blinds
      const seatInfo = seats.map((s) => ({
        id: s.id,
        name: s.name,
        isHuman: s.isHuman,
        stack: (stacks.get(s.id) ?? START_STACK) > 0 ? (stacks.get(s.id) ?? START_STACK) : START_STACK,
      }));
      const nextButton = game ? (button + 1) % seats.length : Math.floor(Math.random() * seats.length);
      const g = newHand(seatInfo, nextButton, { handNumber: handNumber + 1 });
      observeHand(g.handNumber);
      heroStackAtStart = seatInfo.find((s) => s.id === HERO_ID)!.stack;
      set({ game: g, button: g.button, handNumber: handNumber + 1, decisions: [], advice: null });
      tick();
    },

    fastFold(_game){
      const state=get();
      if(state.kind!=="solo" || state.game!==_game || _game.handOver || get().suspended || state.manualPause ||
        _game.players[_game.toAct]?.id!==HERO_ID || !legalActions(_game).canFold) return;
      state.humanAct({type:"fold"},"fold");
      if(get().game?.handOver){
        if(get().practice.hands!==SERIES_LENGTH) get().startHand();
      }else get().skipFoldedHand();
    },

    skipFoldedHand() {
      const {game,kind,seats}=get();
      if(kind!=="solo" || !game || game.handOver || !game.players.find(player=>player.id===HERO_ID)?.folded) return;
      turns.cancel();
      let next=game;
      while(!next.handOver){
        const actor=next.players[next.toAct];
        const style=seats.find(seat=>seat.id===actor.id)!.personality!;
        next=applyAction(next,botDecision(next,PROFILES[style]));
      }
      set({game:next});
      track("skip");
      finishHand();
      if(get().practice.hands!==SERIES_LENGTH){
        const winners=next.results?.[0]?.winners??[];
        const winner=next.players.find(player=>player.id===winners[0]);
        const summary=(next.results?.length??0)>1 ? "Банки распределены ·" : winners.length===1 ? winner?.name+" забирает банк" : "Делёж банка";
        set({skipped:{hand:next.handNumber+1,summary:"№"+next.handNumber+" · "+summary+" "+pot(next)}});
        get().startHand();
      }
    },

    expireTurn(_hand,_step){
      const {kind,game,manualPause,heroId}=get();
      if(kind!=="solo" || manualPause || get().suspended || !game || game.handOver ||
        game.handNumber!==_hand || game.history.length!==_step || game.players[game.toAct]?.id!==heroId) return;
      coachRequests.cancel();
      set({game:applyTimeout(game),advice:null});
      tick();
    },

    humanAct(_action, _optionId, _automatic=false) {
      if(get().kind==="solo" && (get().manualPause || get().suspended)) return;
      const { game, advice } = get();
      if (!game || game.handOver || game.players[game.toAct]?.id !== get().heroId) return;
      const online=get().kind==="room";
      if(online && pending) return;
      if(!online && !_automatic) {
        campaignMove();
        firstAction();
      }
      coachRequests.cancel();
      const menuOpt = advice?.menu.find((o) => o.id === _optionId);
      const chosen: ActionId =
        _optionId ??
        (_action.type === "allin"
          ? "all_in"
          : _action.amount !== undefined && advice
            ? closestOption(advice.menu, _action.amount, game.players[game.toAct].committed + game.players[game.toAct].stack)
            : (_action.type as ActionId));
      let record:DecisionRecord|undefined;
      if (advice && advice.step === game.history.length) {
        const hero = game.players[game.toAct];
        const last = game.history.filter((h) => h.street === game.street && h.playerId !== hero.id).at(-1);
        record = {
          automatic: _automatic,
          position:advice.facts.position,
          pot:advice.facts.pot,
          reason:advice.strategy?.reason,
          options:advice.menu.map(option=>({id:option.id,label:option.label,ev:advice.strategy?undefined:advice.evs.find(entry=>entry.id===option.id)?.ev})),
          potOdds:advice.facts.potOdds,
          street: game.street,
          board: cardsStr(game.board),
          hole: cardsStr(hero.hole),
          facing: advice.facts.toCall > 0 ? `${advice.facts.toCall} to call into ${advice.facts.pot}` : last ? "checked to you" : "first to act",
          chosen,
          chosenLabel: menuOpt?.label ?? (_action.amount ? (_action.type==="bet"?"Bet ":"Raise to ")+_action.amount : _action.type),
          coachChoice: advice.decision.choice,
          coachLabel: advice.menu.find((o) => o.id === advice.decision.choice)?.label ?? advice.decision.choice,
          probabilities: advice.decision.probabilities,
          equity: advice.equity,
          grade: decisionGrade(advice.strategy?[]:advice.evs,advice.facts.pot,advice.decision.probabilities,advice.decision.choice,chosen),
          source: advice.decision.source,
        };
      }
      if (online) {
        pending={hand:game.handNumber,step:game.history.length,hero:get().heroId,action:_action,record,automatic:_automatic};
        // The room server is authoritative: send the action and wait for the new state
        sendToRoom?.({ type: "act", action: _action, hand: game.handNumber, step: game.history.length, automatic: _automatic });
        set({ advice: null });
        return;
      }
      const next=applyAction(game,_action);
      usedAuto ||= _automatic;
      set({game:next,advice:null,decisions:record?[...get().decisions,record]:get().decisions});
      tick();
    },

    setMode: (m) => set({ mode: m }),
    enterRoom(_send) {
      pending=undefined;
      beginTable();
      coachRequests.cancel();
      turns.cancel();
      sendToRoom = _send;
      finishedHand = -1;
      set({
        kind: "room",
        manualPause:false,
        suspended:false,
        game: null,
        room: null,
        seats: [],
        stats: {},
        history: [],
        decisions: [],
        advice: null,
        coachOn: false,
      });
    },

    cancelRoomAction(){
      if(!pending) return;
      pending=undefined;
      coachRequests.cancel();
      const {room,game,heroId,coachOn}=get();
      if(room && coachOn && game && !game.handOver && game.players[game.toAct]?.id===heroId) void coachRequests.requestAdviceAsync();
    },

    applyRoomView(_view) {
      const prev = get().game;
      const heroId = _view.mySeatId ?? "__spectator__";
      const mySeat = _view.seats.find((s) => s?.seatId === _view.mySeatId);
      const coachOn = !!mySeat?.coached;
      const g = _view.game;
      const newHand = !prev || prev.handNumber !== g?.handNumber || heroId !== get().heroId;
      const heroTurn = g && !g.handOver && g.players[g.toAct]?.id === heroId;
      const keepAdvice = coachOn && heroTurn && !newHand && prev.history.length === g.history.length;
      if (!keepAdvice) coachRequests.cancel();
      const seats: Seat[] = _view.seats
        .filter((s): s is NonNullable<typeof s> => !!s)
        .map((s) => ({ id: s.seatId, name: s.name, isHuman: !s.isBot, personality: s.personality }));
      let decisions = newHand ? [] : get().decisions;
      if(pending){
        const {hand,step,hero,action,record,automatic}=pending;
        if(!g || g.handNumber!==hand || heroId!==hero) pending=undefined;
        else if(g.history.length>step){
          pending=undefined;
          const move=g.history[step];
          const sameType=move.type===action.type || (move.type==="allin" && ["call","raise","bet"].includes(action.type));
          if(move.playerId===hero && !move.timedOut && sameType && (action.amount===undefined || move.to===action.amount)){
            if (_view.quick) {
              count(automatic ? "auto_action" : "manual_action");
              if (move.type === "fold") count("table_fold");
            }
            if(record) decisions = [...decisions, record];
            if(!automatic){
              campaignMove();
              firstAction();
            }
          }
        }
      }
      if (g && newHand) {
        // New hand: reset per-hand coaching state
        const hero = g.players.find((p) => p.id === heroId);
        if(hero?.hole.length===2 && !g.handOver) observeHand(g.handNumber);
        heroStackAtStart = hero ? hero.stack + hero.totalCommitted - (g.results??[]).reduce((sum,result)=>sum+payout(result,hero.id),0) : 0;
      }
      set({
        room: _view, heroId, coachOn, seats, clockSkew: _view.serverNow - Date.now(),
        game: g ?? null, decisions, advice: keepAdvice ? get().advice : null
      });
      if (!g) return;

      if (g.handOver) {
        if (finishedHand !== g.handNumber) {
          if (_view.quick && g.players.some(player => player.id === heroId)) count("table_hand");
          finishedHand = g.handNumber;
          finishHand();
        }
        return;
      }
      if (!pending && coachOn && heroTurn && coachRequests.key !== `${g.handNumber}:${g.history.length}`) void coachRequests.requestAdviceAsync();
    },

    setAutoPlay(_on){sendToRoom?.({type:"auto",on: _on});},
    setCoach(_on) {
      sendToRoom?.({ type: "coach", on: _on });
    },
    react(_face){
      const game=get().game;
      if(game?.handOver) sendToRoom?.({type:"react",hand:game.handNumber,face: _face});
    },
    dealNow(_hand){
      const {room,game}=get();
      if(room?.canDeal && (!game || game.handOver) && (game?.handNumber ?? 0)===_hand) sendToRoom?.({type:"deal",hand:_hand});
    },

    newSession() {
      set({manualPause:false});
      beginTraining();
      turns.cancel();
      set({ seats: makeSeats(), game: null, stats: {}, history: [], decisions: [], handNumber: 0, advice: null, skipped:undefined });
      get().startHand();
    },
  };
});

registerGame(useGame);
