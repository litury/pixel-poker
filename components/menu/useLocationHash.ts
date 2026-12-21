import { observe } from "@/client/reactivity";
function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}
export function useLocationHash() {
  return observe(subscribe, () => location.hash.slice(1));
}
