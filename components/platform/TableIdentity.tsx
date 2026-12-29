import { observe } from "@/client/reactivity";
import type { JSX } from "@solidjs/web";
import { gamePlatform } from "@/lib/platform";
import { MenuLoading } from "@/components/menu";
import { ConnectionIssue } from "@/components/roomSocket/ConnectionIssue";
import { loginProof } from "./host";
import { PORTRAIT_CHANGED } from "./sdkPortrait";

export function TableIdentity(_props: { children: JSX.Element }) {
  const ready = observe(_refresh => {
    window.addEventListener(PORTRAIT_CHANGED, _refresh);
    return () => window.removeEventListener(PORTRAIT_CHANGED, _refresh);
  }, () => gamePlatform() !== "telegram" || !!loginProof("").proof);
  return <>{ready() ? _props.children : <><MenuLoading label="Telegram" /><ConnectionIssue /></>}</>;
}
