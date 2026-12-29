import { watch } from "@/client/reactivity";
import type { JSX } from "@solidjs/web";
import { Icon } from "../arcade";
import { useText } from "../locale";
export function MenuDock(_props: {
  children?: JSX.Element;
}) {
  const textState = useText();
  watch(() => [], () => {
    const notify = () => {
      window.dispatchEvent(new Event("pixel-navigation"));
    };
    notify();
    return notify;
  });
  return <nav class="menu-dock" aria-label={textState.t("Лобби")}>
    {_props.children}
    <a href="/" data-replace="yes" class="key"><Icon name="back" />{textState.t("Лобби")}</a>
  </nav>;
}
