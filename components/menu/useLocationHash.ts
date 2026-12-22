import { observe } from "@/client/reactivity";
function subscribe(_update: () => void) {
  window.addEventListener("hashchange", _update);
  return () => window.removeEventListener("hashchange", _update);
}
export function useLocationHash() {
  return observe(subscribe, () => location.hash.slice(1));
}
