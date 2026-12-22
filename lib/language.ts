export const choices=["auto","ru","en"] as const;
type Choice=typeof choices[number];
const key="pixel-language";
let sessionChoice:Choice|undefined;
let hostLanguage:string|undefined;

export function resolveLanguage(_choice:Choice,_host:string|undefined,_browser:readonly string[]){
  if(_choice!=="auto") return _choice;
  for(const tag of [_host,..._browser]){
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

export function setHostLanguage(_language?:string){
  if(!_language || typeof window==="undefined") return;
  hostLanguage=_language;
  window.dispatchEvent(new Event(key));
}

export function changeLanguage(_choice:Choice){
  try{
    if(_choice==="auto") localStorage.removeItem(key);
    else localStorage.setItem(key,_choice);
    sessionChoice=undefined;
  }catch{sessionChoice=_choice;}
  window.dispatchEvent(new Event(key));
}
