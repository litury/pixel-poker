import { Portal } from "solid-js/web";
import { createSignal, lazy } from "solid-js";
import { Icon } from "@/components/arcade";
import { useText } from "@/components/locale";
export const Archive = lazy(() => import("../table/review").then(module => ({
  default: module.Archive
})));
export function HistoryButton() {
  const [open, show] = createSignal(false);
  const textState = useText();
  return <>
    <button class="history-link" onClick={() => show(true)}><Icon name="history" />{textState.t("История")}</button>
    {open() && <Portal>{<Archive close={() => show(false)} />}</Portal>}
  </>;
}
