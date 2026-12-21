import { observe } from "./reactivity";

export function subscribe(_notify: () => void) {
  window.addEventListener("popstate", _notify);
  window.addEventListener("pixel-route", _notify);
  return () => {
    window.removeEventListener("popstate", _notify);
    window.removeEventListener("pixel-route", _notify);
  };
}

function navigate(_href: string, _replace = false) {
  const url = new URL(_href, location.href);
  if (url.origin !== location.origin) return;
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/$/, "");
  if (url.pathname === "/duel") url.pathname = "/league";
  const hash = location.hash;
  if (_replace || history.state?.pixelPanel) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
  window.dispatchEvent(new Event("pixel-route"));
  if (url.hash !== hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo(0, 0);
}

export const router = {
  push: (_href: string) => navigate(_href),
  replace: (_href: string) => navigate(_href, true)
};
export const useRouter = () => router;
export const usePathname = () => observe(subscribe, () => location.pathname);
