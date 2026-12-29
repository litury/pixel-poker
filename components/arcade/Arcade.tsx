import { untrack, For, createContext, useContext, createSignal, createMemo, createUniqueId } from "solid-js";
import type { JSX } from "@solidjs/web";
import { watch, reference } from "@/client/reactivity";
import { Portal } from "@solidjs/web";
import { icons } from "./icons";
import { VersionDetails } from "./Version";
import { gameVersion } from "@/lib/version";
import { gamePlatform } from "@/lib/platform";
import { readProfile } from "@/lib/training";
import { impact } from "@/components/platform/host";
import { count, track } from "@/lib/analytics";
import { configureAudio, cue, endPreview, initialMix, pauseAudio, playVoiceAsync, setScene, stopVoice, unlockAudio, type Mix } from "./audio";
import { usePathname } from "@/client/navigation";
import { useLanguageChoice, useText } from "@/components";
import { changeLanguage, choices } from "@/lib/language";
export const LivePanel = createContext<() => JSX.Element>(() => null);
type IconName = keyof typeof icons;
export function Icon(_props: {
  name: IconName;
}) {
  return <svg aria-hidden="true" class={"pixel-icon icon-" + _props.name} width="16" height="16" viewBox="0 0 16 16" fill="currentColor" fill-rule="evenodd"><path d={icons[_props.name]} /></svg>;
}
const defaults = {
  sound: true,
  motion: true,
  colors: false,
  crt: true,
  haptics: true,
  mix: initialMix
};
type Setting = Exclude<keyof typeof defaults, "mix">;
const labels = {
  sound: "Звук",
  motion: "Анимации",
  colors: "Четыре цвета мастей",
  crt: "Эффект ЭЛТ",
  haptics: "Вибрация"
};
const symbols: Record<keyof typeof labels, IconName> = {
  sound: "sound",
  motion: "motion",
  colors: "cards",
  crt: "display",
  haptics: "vibration"
};
const Context = createContext({
  options: defaults,
  toggle: (key: Setting) => {
    void key;
  },
  adjust: (mix: Partial<Mix>, enableSound?: boolean) => {
    void mix;
    void enableSound;
  }
});
export const useArcade = () => useContext(Context);
export function Arcade(_props: {
  children: JSX.Element;
}) {
  const textState = useText();
  watch(() => [textState.en], () => {
    document.documentElement.lang = textState.en ? "en" : "ru";
    return stopVoice;
  });
  const [options, setOptions] = createSignal(defaults);
  const path = usePathname();
  watch(() => [path()], () => {
    setScene(path() === "/solo" || path().startsWith("/room/") ? "practice" : "menu");
  });
  watch(() => [], () => {
    function restore() {
      try {
        const light = Number(localStorage.getItem("pixel-light"));
        document.documentElement.dataset.light = String([1, 2].includes(light) && readProfile().earned.length >= light ? light : 0);
        const saved = JSON.parse(localStorage.getItem("pixel-settings") || "null");
        if (saved) {
          const mix = {
            ...initialMix,
            mode: saved.voice === false ? "off" : initialMix.mode,
            ...saved.mix
          };
          for (const channel of ["music", "effects", "speech"] as const) {
            if (!Number.isFinite(mix[channel]) || mix[channel] < 0 || mix[channel] > 100) mix[channel] = initialMix[channel];
          }
          if (!["off", "important", "all"].includes(mix.mode)) mix.mode = initialMix.mode;
          delete saved.voice;
          setOptions({
            ...defaults,
            ...saved,
            mix
          });
        }
        track("visit");
      } catch {}
    }
    restore();
    window.addEventListener("storage", restore);
    let suspended = false;
    const visibility = () => pauseAudio(suspended || document.hidden);
    const pause = () => {
      suspended = true;
      visibility();
    };
    const resume = () => {
      suspended = false;
      visibility();
    };
    visibility();
    window.addEventListener("pixel-pause", pause);
    window.addEventListener("pixel-resume", resume);
    document.addEventListener("visibilitychange", visibility);
    function activate(_event: PointerEvent | KeyboardEvent) {
      if (_event instanceof KeyboardEvent && (_event.repeat || !["Enter", " "].includes(_event.key))) return;
      unlockAudio();
      if (!(_event.target instanceof Element) || !_event.target.closest("button:enabled,a,summary,input[type=range]")) return;
      if (document.documentElement.dataset.haptics === "on") impact(!!_event.target.closest(".actions"));
      const key = _event.target.closest(".actions.choosing>.key:enabled");
      if (key && motionEnabled()) {
        const bounds = key.getBoundingClientRect();
        const flash = document.createElement("i");
        flash.className = "key-flash";
        flash.setAttribute("aria-hidden", "true");
        flash.style.left = bounds.left + bounds.width / 2 + "px";
        flash.style.top = bounds.top + bounds.height / 2 + "px";
        flash.style.width = Math.min(bounds.width, bounds.height * 1.8) + "px";
        document.body.append(flash);
        flash.addEventListener("animationend", () => flash.remove(), { once: true });
        flash.addEventListener("animationcancel", () => flash.remove(), { once: true });
        if (!flash.getAnimations().length) flash.remove();
      }
      if (_event.target.closest(".setting,.actions,input,.profile-id button,.skins") || location.pathname === "/playground") return;
      cue(_event.target.closest("[aria-label='Закрыть'],.fold-trigger[aria-expanded=true]") ? "close" : _event.target.closest("[aria-label='Настройки'],.fold-trigger,.menu-links button,.lobby-menu>button") ? "open" : "tap");
    }
    document.addEventListener("pointerdown", activate);
    document.addEventListener("keydown", activate);
    return () => {
      window.removeEventListener("pixel-pause", pause);
      window.removeEventListener("pixel-resume", resume);
      document.removeEventListener("visibilitychange", visibility);
      pauseAudio(true);
      window.removeEventListener("storage", restore);
      document.removeEventListener("pointerdown", activate);
      document.removeEventListener("keydown", activate);
    };
  });
  watch(() => [options()], () => {
    for (const [key, value] of Object.entries(options())) if (key !== "mix") document.documentElement.dataset[key] = value ? "on" : "off";
    configureAudio(options().sound, options().mix);
  });
  function save(_next: typeof defaults) {
    const enableAudio = _next.sound && !options().sound;
    setOptions(_next);
    configureAudio(_next.sound, _next.mix);
    if (enableAudio) unlockAudio();
    try {
      localStorage.setItem("pixel-settings", JSON.stringify(_next));
    } catch {}
  }
  function toggle(_key: Setting) {
    const next = {
      ...options(),
      [_key]: !options()[_key]
    };
    save(next);
    cue(next[_key] ? "on" : "off");
  }
  function adjust(_change: Partial<Mix>, _enableSound = false) {
    if (options().mix.mode === "off" && _change.mode && _change.mode !== "off") count("voice_on");
    save({
      ...options(),
      sound: _enableSound || options().sound,
      mix: {
        ...options().mix,
        ..._change
      }
    });
  }
  return <Context value={{
    get options() {
      return options();
    },
    toggle,
    adjust
  }}>{_props.children}</Context>;
}
export function Popup(_props: {
  title: string;
  close: () => void;
  children: JSX.Element;
  menu?: boolean;
  back?: () => void;
}) {
  const textState = useText();
  const dialog = reference<HTMLDialogElement>(null);
  const timer = createMemo(useContext(LivePanel));
  const live = () => !!timer();
  const [leaving, leave] = createSignal(false);
  const marker = createUniqueId();
  watch(() => [_props.menu ?? false, live(), marker], () => {
    if (!(_props.menu ?? false) || live()) return;
    const element = dialog.current!;
    const url = location.href;
    const token = marker + ":" + performance.now();
    const frame = requestAnimationFrame(() => history.pushState({
      pixelPanel: token
    }, "", url));
    const pop = () => {
      if (location.href === url && history.state?.pixelPanel !== token) element.dispatchEvent(new Event("cancel", {
        cancelable: true
      }));
    };
    window.addEventListener("popstate", pop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", pop);
      if (location.href === url && history.state?.pixelPanel === token) history.back();
    };
  });
  const dismiss = () => {
    if (!(_props.menu ?? false) || live() || !motionEnabled()) return _props.close();
    leave(true);
  };
  watch(() => [leaving(), _props.close], () => {
    if (!leaving()) return;
    const timeout = setTimeout(_props.close, 140);
    return () => clearTimeout(timeout);
  });
  watch(() => [live()], () => {
    const element = dialog.current!;
    if (live()) {
      for (const other of document.querySelectorAll<HTMLDialogElement>("dialog.live-panel[open]")) {
        if (other !== element) other.dispatchEvent(new Event("cancel"));
      }
      element.show();
      element.querySelector("button")?.focus();
    } else element.showModal();
    window.dispatchEvent(new Event("pixel-navigation"));
    return () => {
      element.close();
      window.dispatchEvent(new Event("pixel-navigation"));
    };
  });
  const panel = <dialog ref={_element => {
    dialog.current = _element;
  }} aria-label={_props.title} class={"frame popup" + (live() ? " live-panel" : _props.menu ?? false ? " menu-popup" : "") + (leaving() ? " leaving" : "")} onCancel={event => {
    event.preventDefault();
    dismiss();
  }} onKeyDown={event => {
    if (live() && event.key === "Escape") _props.close();
  }} onClick={event => {
    if (event.target === dialog.current) dismiss();
  }}>
    <div class="popup-body">
      <header>{_props.back && <button class="square panel-back" aria-label={textState.t("Назад")} onClick={_props.back}><Icon name="back" /></button>}<h2>{_props.title}</h2>{timer()}<button class="square" aria-label={textState.t("Закрыть")} onClick={dismiss}><Icon name="close" /></button></header>
      {_props.children}
      {(_props.menu ?? false) && !live() && <div class="popup-return">
        <button class="key" onClick={() => (_props.back ?? dismiss)()}><Icon name={_props.back ? "back" : "close"} />{textState.t(_props.back ? "Назад" : "Закрыть")}</button>
      </div>}
    </div>
  </dialog>;
  const contentView = () => {
    return live() ? <Portal>{panel}</Portal> : panel;
  };
  return <>{contentView()}</>;
}
function motionEnabled() {
  return document.documentElement.dataset.motion !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function Disclosure(_props: {
  label: string;
  icon: IconName;
  count?: string;
  children: JSX.Element;
  open?: boolean;
  onToggle?: () => void;
  initial?: boolean;
}) {
  const [expanded, expand] = createSignal(_props.initial ?? false);
  const open = () => _props.open ?? expanded();
  const id = createUniqueId();
  const box = reference<HTMLDivElement>(null);
  const previous = reference(untrack(open));
  watch(() => [open()], () => {
    const opened = open() && !previous.current;
    previous.current = open();
    if (!opened) return;
    const timeout = setTimeout(() => {
      const element = box.current;
      if (!element) return;
      const dialog = element.closest("dialog");
      if (dialog) {
        const header = dialog.querySelector("header")?.offsetHeight ?? 0;
        const offset = element.getBoundingClientRect().top - dialog.getBoundingClientRect().top - header;
        if (offset < 0 || offset + header + element.offsetHeight > dialog.clientHeight) {
          dialog.scrollBy({
            top: offset - 6,
            behavior: motionEnabled() ? "smooth" : "instant"
          });
        }
        return;
      }
      const rect = element.getBoundingClientRect();
      if (rect.bottom > innerHeight || rect.top < 0) element.scrollIntoView({
        block: rect.height > innerHeight ? "start" : "nearest",
        behavior: motionEnabled() ? "smooth" : "instant"
      });
    }, motionEnabled() ? 210 : 0);
    return () => clearTimeout(timeout);
  });
  return <div ref={_element => {
    box.current = _element;
  }} class="foldout">
    <button type="button" class="fold-trigger" aria-expanded={open() ? "true" : "false"} aria-controls={id} onClick={() => {
      if (!open() && matchMedia("(max-width:760px), (max-height:600px)").matches) {
        const group = box.current?.parentElement;
        if (group?.querySelector(":scope > .tempo-options,:scope > .foldout .mixer")) {
          group.querySelectorAll<HTMLButtonElement>(':scope > .foldout > .fold-trigger[aria-expanded="true"]').forEach(button => button.click());
        }
      }
      if (_props.onToggle) _props.onToggle();else expand(!expanded());
    }}>
      <Icon name={_props.icon} /><span>{_props.label}</span>{_props.count && <small>{_props.count}</small>}<Icon name="arrow" />
    </button>
    <div id={id} class="fold-track" inert={!open()}><div><div class="fold-content">{_props.children}</div></div></div>
  </div>;
}
export function Segments(_props: {
  labels: string[];
  index: number;
  select: (index: number) => void;
  label: string;
}) {
  return <div class="segments" role="group" aria-label={_props.label}>
    {_props.index >= 0 && <span aria-hidden="true" style={{
      "width": 100 / _props.labels.length + "%",
      "transform": "translateX(" + _props.index * 100 + "%)"
    }} />}
    {<For each={_props.labels}>{(title, position) => <button type="button" aria-pressed={_props.index === position() ? "true" : "false"} onClick={() => _props.select(position())}>{title}</button>}</For>}
  </div>;
}
export function Controls(_props: {
  children?: JSX.Element;
}) {
  const arcadeState = useArcade();
  const textState = useText();
  const language = useLanguageChoice();
  const modes = () => [{
    key: "off",
    label: textState.en ? "Text" : "Текст",
    hint: textState.en ? "Tips appear without voice." : "Подсказки без озвучки."
  }, {
    key: "important",
    label: textState.en ? "Key" : "Важное",
    hint: textState.en ? "Voice for close calls and big bets." : "Голос при сложном выборе и крупных ставках."
  }, {
    key: "all",
    label: textState.en ? "Always" : "Всегда",
    hint: textState.en ? "Voice on every turn." : "Тренер говорит на каждом ходу."
  }] as const;
  const hint = () => modes().find(mode => mode.key === arcadeState.options.mix.mode)?.hint;
  const channels = () => ({
    music: "Музыка",
    effects: "Эффекты",
    speech: "Голос"
  });
  const [open, setOpen] = createSignal(false);
  watch(() => [open()], () => {
    if (open()) return endPreview;
  });
  return <>
    <button class="square" aria-label={textState.t("Звук")} aria-pressed={arcadeState.options.sound ? "true" : "false"} onClick={() => arcadeState.toggle("sound")}><Icon name={arcadeState.options.sound ? "sound" : "mute"} /></button>
    <button class="square" aria-label={textState.t("Настройки")} onClick={() => setOpen(true)}><Icon name="gear" /></button>
    {open() && <Popup menu title={textState.t("Настройки")} close={() => setOpen(false)}>
      <Segments label={textState.t("Язык")} labels={[textState.t("Авто"), "Русский", "English"]} index={choices.indexOf(language())} select={index => changeLanguage(choices[index])} />
      {_props.children}
      <div>{<For each={(Object.keys(labels) as (keyof typeof labels)[]).filter(key => key !== "haptics" || "vibrate" in navigator || ["telegram","android","ios"].includes(gamePlatform()))}>{key => <button class="setting" aria-pressed={arcadeState.options[key] ? "true" : "false"} onClick={() => arcadeState.toggle(key)}>
        <Icon name={symbols[key]} />{textState.t(labels[key])}<span class="lever" aria-hidden="true" />
      </button>}</For>}</div>
      <Disclosure label={textState.t("Звук и голос")} icon="voice">
        <div class="mixer">
          {<For each={Object.keys(channels()) as (keyof typeof channels)[]}>{channel => <label>
            {textState.t(channels()[channel])}<input type="range" min="0" max="100" step="1" aria-label={textState.t(channels()[channel])} aria-valuetext={arcadeState.options.mix[channel] + "%"} value={arcadeState.options.mix[channel]} onInput={event => arcadeState.adjust({
                [channel]: Number(event.target.value)
              })} onPointerUp={() => {
                if (channel === "effects") cue("turn");
              }} />
            <output>{arcadeState.options.mix[channel]}%</output>
          </label>}</For>}
          <div class="voice-settings">
            <strong>{textState.t("Озвучка тренера")}</strong>
            <div class="voice-modes" role="group" aria-label={textState.t("Озвучка тренера")}>
              {<For each={modes()}>{mode => <button type="button" aria-pressed={arcadeState.options.mix.mode === mode.key ? "true" : "false"} onClick={() => arcadeState.adjust({
                  mode: mode.key
                })}>{mode.label}</button>}</For>}
            </div>
            <small role="status">{!arcadeState.options.sound ? textState.t("Включите «Звук», чтобы услышать тренера.") : !arcadeState.options.mix.speech ? textState.t("Увеличьте громкость голоса.") : hint()}</small>
          </div>
          <button type="button" class="key" disabled={!arcadeState.options.sound || !arcadeState.options.mix.speech} onClick={() => void playVoiceAsync("preview-0", true)}><Icon name="play" />{textState.t("Пример голоса")}</button>
        </div>
      </Disclosure>
      <Disclosure label={textState.en ? "About" : "Об игре"} icon="info" count={gameVersion}>
        <VersionDetails en={textState.en}/>
      </Disclosure>
    </Popup>}
  </>;
}
