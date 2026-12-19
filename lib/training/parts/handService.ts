import type { Grade } from "../../coach/analysis";
import { avatarCosts, badges, progress } from "./profile";
import { SERIES_LENGTH, updatePractice, type Practice } from "./series";
import { readProfile, savePractice, saveProfile } from "./storage";

interface TrainingHand {
  net: number;
  category: number;
  decisions: { street: string; grade: Grade; automatic?:boolean }[];
}

export function recordTrainingHand(_previous: Practice, _hand: TrainingHand) {
  if(_hand.decisions.some(decision=>decision.automatic)) return {practice:_previous,reward:""};
  const practice = updatePractice(_previous, _hand.net);
  const seriesWon = practice.hands === SERIES_LENGTH && practice.net > 0;
  const before = readProfile();
  const after = progress(before, _hand.net, _hand.category, seriesWon, _hand.decisions);
  saveProfile(after);
  savePractice(practice);

  const gain = after.xp - before.xp;
  const newAvatar = avatarCosts.some(cost => cost > before.xp && cost <= after.xp);
  const badge = after.earned.slice(before.earned.length).at(-1);
  const title = newAvatar ? "Новый аватар" : badge !== undefined ? badges[badge] : gain >= 25 ? "Задание дня" : "";
  return { practice, reward: title ? title + " · +" + gain + " XP" : "" };
}
