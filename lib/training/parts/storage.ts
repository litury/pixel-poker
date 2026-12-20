import { avatarCosts, daily, newProfile, type Profile } from "./profile";
import { emptyPractice, SERIES_LENGTH, type Practice } from "./series";

const PROFILE_KEY = "pixel-profile-v1";
const SERIES_KEY = "pixel-practice";

export function readProfile():Profile {
  try {
    const data=JSON.parse(localStorage.getItem(PROFILE_KEY)??"null");
    if(data) delete data.theme;
    if(data && [data.hands,data.wins,data.net,data.xp,data.today,data.todayWins].every(Number.isSafeInteger)
      && Array.isArray(data.earned) && data.reviews)
      return daily({...data,avatar:avatarCosts[data.avatar]<=data.xp?data.avatar:0});
  } catch {}
  return newProfile();
}

export function saveProfile(_profile:Profile){
  try {localStorage.setItem(PROFILE_KEY,JSON.stringify(_profile));} catch {}
}

export function readPractice():Practice {
  try {
    const data=JSON.parse(localStorage.getItem(SERIES_KEY)??"null");
    if(data && [data.hands,data.net,data.completed,data.best??0].every(Number.isSafeInteger) &&
      data.hands>=0 && data.hands<=SERIES_LENGTH) {
      const count=(value:number)=>Number.isSafeInteger(value) && value>=0?value:0;
      return {...data,xp:count(data.xp),accurate:count(data.accurate),decisions:count(data.decisions)};
    }
  } catch {}
  return emptyPractice;
}

export function savePractice(_practice: Practice) {
  try {
    localStorage.setItem(SERIES_KEY, JSON.stringify(_practice));
  } catch {}
}
