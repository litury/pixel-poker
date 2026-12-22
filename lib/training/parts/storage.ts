import { avatarCosts, daily, newProfile, type Profile } from "./profile";
import { emptyPractice, SERIES_LENGTH, type Practice } from "./series";

const PROFILE_KEY = "pixel-profile-v1";
const SERIES_KEY = "pixel-practice";
let scope="";

export function trainingScope(){return scope;}
export function setTrainingScope(_scope:string){
  scope=_scope?":"+_scope:"";
}

export function readProfile():Profile {
  try {
    const data=JSON.parse(localStorage.getItem(PROFILE_KEY+scope)??"null");
    if(data) delete data.theme;
    if(data && [data.hands,data.wins,data.net,data.xp,data.today,data.todayWins].every(Number.isSafeInteger)
      && Array.isArray(data.earned) && data.reviews)
      return daily({...data,avatar:avatarCosts[data.avatar]<=data.xp?data.avatar:0});
  } catch {}
  return newProfile();
}

export function saveProfile(_profile:Profile){
  try {localStorage.setItem(PROFILE_KEY+scope,JSON.stringify(_profile));} catch {}
}

export function readPractice():Practice {
  try {
    const data=JSON.parse(localStorage.getItem(SERIES_KEY+scope)??"null");
    if(data && [data.hands,data.net,data.completed,data.best??0].every(Number.isSafeInteger) &&
      data.hands>=0 && data.hands<=SERIES_LENGTH) {
      const count=(_value:number)=>Number.isSafeInteger(_value) && _value>=0?_value:0;
      return {...data,xp:count(data.xp),accurate:count(data.accurate),decisions:count(data.decisions)};
    }
  } catch {}
  return emptyPractice;
}

export function savePractice(_practice: Practice) {
  try {
    localStorage.setItem(SERIES_KEY+scope, JSON.stringify(_practice));
  } catch {}
}
