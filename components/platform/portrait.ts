import { observe } from "@/client/reactivity";
import { PORTRAIT_CHANGED as changed, readSdkPortrait } from "./sdkPortrait";
export const currentPortrait = readSdkPortrait;
export function usePortrait() {
  return observe(_refresh => {
    window.addEventListener(changed, _refresh);
    return () => window.removeEventListener(changed, _refresh);
  }, currentPortrait);
}
