import { untrack, onCleanup } from "solid-js";
interface Props { src: string; onReady: () => void; onError: () => void }
export default function Script(_props: Props) {
  const script = document.createElement("script");
  script.src = untrack(() => _props.src);
  script.onload = () => _props.onReady();
  script.onerror = () => _props.onError();
  document.head.append(script);
  onCleanup(() => { script.onload = script.onerror = null; script.remove(); });
  return null;
}
