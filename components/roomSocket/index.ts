import { onCleanup } from "solid-js";
import { setConnectionError } from "./ConnectionIssue";
import { count } from "@/lib/analytics";
import { publishPortrait } from "../platform/sdkPortrait";
import { loginProof } from "../platform/host";
import {archivePlatform,apiUrl,publicOrigin} from "@/lib/platform";
import {gameVersion,protocolVersion} from "@/lib/version";
export {ConnectionIssue} from "./ConnectionIssue";

const CONNECT_TIMEOUT_MS=8000;
const INITIAL_RETRY_MS=500;
const MAX_RETRY_MS=10000;

interface SocketOptions {
  skip?: string;
  room: string;
  token: string;
  onOpen(): void;
  onClose(): void;
  onMessage(_event: MessageEvent<string>): void;
}

export function openRoomSocket(_options: SocketOptions) {
  setConnectionError("");
  const { room, token } = _options;
  const params = new URLSearchParams(location.search);
  let socketRef: WebSocket | null = null;
   let active = true;
   let retry: ReturnType<typeof setTimeout>;
   let delay = INITIAL_RETRY_MS;
   let controller:AbortController|undefined;
   let blockedUntil = 0;
   let probe: ReturnType<typeof setTimeout> | undefined;
   let received = false;
   let lostAt = 0;
   let background = document.hidden;
   function pause() {
     background = true;
     clearTimeout(probe);
     probe = undefined;
   }
   function visibility() {
     if (document.hidden) return pause();
     if (!background) return;
     background = false;
     if (!active || !navigator.onLine || Date.now() < blockedUntil || controller) return;
     if (!socketRef) return resume();
     if (socketRef.readyState !== WebSocket.OPEN || probe) return;
     const current = socketRef;
     current.send("resume-probe");
     probe = setTimeout(() => {
       if (socketRef !== current || !active) return;
       socketRef = null;
       current.close();
       reconnect();
     }, 2500);
   }
   document.addEventListener("visibilitychange", visibility);
   window.addEventListener("pixel-pause", pause);
   window.addEventListener("pixel-resume", visibility);
   function resume() {
     clearTimeout(retry);
     window.removeEventListener("online", resume);
     if (!active || socketRef || controller) return;
     const remaining = blockedUntil - Date.now();
     if (remaining > 0) retry = setTimeout(resume, remaining);
     else void connectAsync();
   }
   function reconnect(_minimum = 0) {
     if (!active) return;
     if (received && !lostAt) {
       lostAt = Date.now();
       console.info("Pixel Poker: link lost", navigator.onLine, document.hidden);
       count("link_lost");
     }
     blockedUntil = Date.now() + _minimum;
     _options.onClose();
     if (!navigator.onLine) {
       window.addEventListener("online", resume, { once: true });
       return;
     }
     retry = setTimeout(resume, _minimum + delay * (0.75 + Math.random() * 0.5));
     delay = Math.min(delay * 2, MAX_RETRY_MS);
   }
   async function connectAsync() {
     if (!active) return;
     if (!navigator.onLine) return reconnect();
     controller=new AbortController();
     const requestTimeout=setTimeout(()=>controller?.abort(),CONNECT_TIMEOUT_MS);
     try {
       const login=loginProof(token);
       const response = await fetch(apiUrl("/api/ticket"), {
         method:"POST", headers:{"Content-Type":"application/json"},
         body:JSON.stringify({room,...login,version:gameVersion,protocol:protocolVersion}), signal:controller.signal,
       });
       if (!response.ok) {
         if (!active) return;
         if ([400, 401, 403, 409].includes(response.status)) {
           active = false;
           _options.onClose();
           if (response.status === 409) return setConnectionError("incompatible_client");
           setConnectionError(response.status === 400 ? "Неверный код стола" :
             response.status === 401 ? "Не удалось подтвердить вход" : "Доступ к столу ограничен");
           return;
         }
         if (response.status === 429) {
           const header = response.headers.get("retry-after") ?? "30";
           const wait = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
           return reconnect(Number.isFinite(wait) ? Math.min(2147400000, Math.max(0, wait)) : 30000);
         }
         return reconnect();
       }
       const {ticket,archiveOwner,alias} = await response.json();
       if (!active) return;
       if(alias) publishPortrait(archiveOwner,"Pixel",alias);
       try{
         const storage=archivePlatform()==="web"?localStorage:sessionStorage;
         if(archiveOwner) storage.setItem("pixel-archive-owner",archiveOwner);
       }catch{}
       const url = new URL("/ws/" + room, publicOrigin());
       url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
       url.searchParams.set("ticket", ticket);
       if (room.startsWith("QUICK-")) {
         const join = params.get("join");
         if (_options.skip) url.searchParams.set("skip", _options.skip);
         else if (join && /^[a-f0-9]{16}$/.test(join)) url.searchParams.set("join", join);
       }
       const socket = new WebSocket(url);
       const timeout=setTimeout(()=>socket.close(),CONNECT_TIMEOUT_MS);
       socketRef = socket;
       socket.onopen = () => {
         clearTimeout(timeout);
         if (!active) return socket.close();
         delay = INITIAL_RETRY_MS;
         _options.onOpen();
       };
       socket.onmessage = event => {
         if (!active || socketRef !== socket) return;
         clearTimeout(probe);
         probe = undefined;
         if (event.data === "resume-ok") return;
         _options.onMessage(event);
         if (!active || (received && !lostAt)) return;
         const {type} = JSON.parse(event.data);
         if (type !== "state" && type !== "league") return;
         if (lostAt) {
           console.info("Pixel Poker: link restored (ms)", Date.now() - lostAt);
           count("link_restored");
           lostAt = 0;
         }
         received = true;
       };
       socket.onclose = event => {
         clearTimeout(timeout);
         if (socketRef !== socket) return;
         socketRef = null;
         clearTimeout(probe);
         probe = undefined;
         if (active) console.info("Pixel Poker: socket closed", event.code);
         if(active && (event.code===4001 || event.code===4004)){
           active = false;
           _options.onClose();
           setConnectionError(event.code === 4004 ? "Стол закрыт или нет свободных мест" : "Сессия завершена. Откройте игру заново.");
           return;
         }
         reconnect();
       };
     } catch {
       reconnect();
     } finally {
       clearTimeout(requestTimeout);
       controller = undefined;
     }
   }
   void connectAsync();
   function close() {
     document.removeEventListener("visibilitychange", visibility);
     window.removeEventListener("pixel-pause", pause);
     window.removeEventListener("pixel-resume", visibility);
     clearTimeout(probe);
     window.removeEventListener("online", resume);
     setConnectionError("");
     active = false;
     controller?.abort();
     clearTimeout(retry);
     socketRef?.close();
     socketRef = null;
   };
  return {
    close,
    send(_message: string) {
      if (socketRef?.readyState === WebSocket.OPEN) socketRef.send(_message);
    }
  };
}

export function useRoomSocket(_options: SocketOptions) {
  const socket = openRoomSocket(_options);
  onCleanup(socket.close);
  return socket.send;
}
