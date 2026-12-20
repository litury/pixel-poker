import {useSyncExternalStore} from "react";

function subscribe(update:()=>void){
  window.addEventListener("hashchange",update);
  return ()=>window.removeEventListener("hashchange",update);
}

export function useLocationHash(){
  return useSyncExternalStore(subscribe,()=>location.hash.slice(1),()=>"");
}
