import type { Grade } from "../../coach/analysis";
import { avatarCosts, badges, progress } from "./profile";
import { SERIES_LENGTH, updatePractice, type Practice } from "./series";
import { readProfile, savePractice, saveProfile } from "./storage";

export interface TrainingHand {
  net: number;
  category: number;
  decisions: { street: string; grade: Grade; automatic?:boolean }[];
}

export function scoreHand(_previous:Practice, _before:ReturnType<typeof readProfile>, _hand:TrainingHand, _day?:string) {
  const practice = updatePractice(_previous, _hand.net);
  const seriesWon = practice.hands === SERIES_LENGTH && practice.net > 0;
  const after = progress(_before, _hand.net, _hand.category, seriesWon, _hand.decisions, _day);
  const gain = after.xp - _before.xp;
  practice.xp+=gain;
  practice.decisions+=_hand.decisions.length;
  practice.accurate+=_hand.decisions.filter(move=>move.grade==="Best" || move.grade==="Good").length;
  return {practice,after,gain};
}

export function recordTrainingHand(_previous: Practice, _hand: TrainingHand) {
  if(_hand.decisions.some(decision=>decision.automatic)) return {practice:_previous,reward:""};
  const before=readProfile();
  const {practice,after,gain}=scoreHand(_previous,before,_hand);
  saveProfile(after);
  savePractice(practice);
  if(typeof window!=="undefined"){
    const event={id:crypto.randomUUID(),day:after.day,net:_hand.net,category:_hand.category,
      decisions:_hand.decisions.map(({street,grade})=>({street,grade}))};
    window.dispatchEvent(new CustomEvent("pixel-training-hand",{detail:{event,before,previous:_previous,complete:practice.hands===SERIES_LENGTH}}));
  }
  const newAvatar = avatarCosts.some(cost => cost > before.xp && cost <= after.xp);
  const badge = after.earned.slice(before.earned.length).at(-1);
  const title = newAvatar ? "Новый аватар" : badge !== undefined ? badges[badge] : gain >= 25 ? "Задание дня" : "";
  return { practice, reward: title ? title + " · +" + gain + " XP" : "" };
}
