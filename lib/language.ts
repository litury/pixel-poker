export const choices=["auto","ru","en"] as const;
type Choice=typeof choices[number];
const key="pixel-language";
let sessionChoice:Choice|undefined;
let hostLanguage:string|undefined;

export function resolveLanguage(choice:Choice,host:string|undefined,browser:readonly string[]){
  if(choice!=="auto") return choice;
  for(const tag of [host,...browser]){
    const language=tag?.toLowerCase().split(/[-_]/)[0];
    if(language==="ru" || language==="en") return language;
  }
  return "en";
}

export function languageChoice():Choice{
  if(sessionChoice) return sessionChoice;
  try{
    const saved=localStorage.getItem(key);
    if(saved==="ru" || saved==="en") return saved;
  }catch{return "auto";}
  return "auto";
}

export function currentLanguage(){
  return resolveLanguage(languageChoice(),hostLanguage,navigator.languages?.length?navigator.languages:[navigator.language]);
}

export function setHostLanguage(language?:string){
  if(!language || typeof window==="undefined") return;
  hostLanguage=language;
  window.dispatchEvent(new Event(key));
}

export function changeLanguage(choice:Choice){
  try{
    if(choice==="auto") localStorage.removeItem(key);
    else localStorage.setItem(key,choice);
    sessionChoice=undefined;
  }catch{sessionChoice=choice;}
  window.dispatchEvent(new Event(key));
}
