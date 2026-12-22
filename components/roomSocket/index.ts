import { onCleanup } from "solid-js";
import { setConnectionError } from "./ConnectionIssue";
import { loginProof } from "../platform/host";
import {archivePlatform} from "@/lib/platform";
import {telegramSharing} from "../platform/TableIdentity";
import {portraitSlot} from "../platform/portrait";
export {ConnectionIssue} from "./ConnectionIssue";

const CONNECT_TIMEOUT_MS=8000;
const INITIAL_RETRY_MS=500;
const MAX_RETRY_MS=10000;

interface SocketOptions {
  room: string;
  token: string;
  onOpen(): void;
  onClose(): void;
  onMessage(_event: MessageEvent<string>): void;
}

export function openRoomSocket(_options: SocketOptions) {
  setConnectionError("");
  const { room, token } = _options;
  let socketRef: WebSocket | null = null;
   let active = true;
   let retry: ReturnType<typeof setTimeout>;
   let delay = INITIAL_RETRY_MS;
   let controller:AbortController|undefined;
   let lastIdentity="";
   function identity(){
     return {...telegramSharing(loginProof(token).proof),avatar:portraitSlot()};
   }
   function updateIdentity(){
     const socket=socketRef;
     if(!active || socket?.readyState!==WebSocket.OPEN) return;
     const next=JSON.stringify({type:"portrait",...identity()});
     if(lastIdentity===next) return;
     socket.send(next);
     lastIdentity=next;
   }
   function resume() {
     window.removeEventListener("online", resume);
     if (active) void connectAsync();
   }
   function reconnect(_minimum = 0) {
     if (!active) return;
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
       const options=identity();
       lastIdentity=JSON.stringify({type:"portrait",...options});
       const response = await fetch("/api/ticket", {
         method:"POST", headers:{"Content-Type":"application/json"},
         body:JSON.stringify({room,...login,...options}), signal:controller.signal,
       });
       if (!response.ok) {
         if (!active) return;
         if ([400, 401, 403].includes(response.status)) {
           _options.onClose();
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
       const {ticket,archiveOwner} = await response.json();
       if (!active) return;
       try{
         const storage=archivePlatform()==="web"?localStorage:sessionStorage;
         if(archiveOwner) storage.setItem("pixel-archive-owner",archiveOwner);
       }catch{}
       const url = new URL("/ws/" + room, location.origin);
       url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
       url.searchParams.set("ticket", ticket);
       const socket = new WebSocket(url);
       const timeout=setTimeout(()=>socket.close(),CONNECT_TIMEOUT_MS);
       socketRef = socket;
       socket.onopen = () => {
         clearTimeout(timeout);
         if (!active) return socket.close();
         delay = INITIAL_RETRY_MS;
         updateIdentity();
         _options.onOpen();
       };
       socket.onmessage = event => { if (active) _options.onMessage(event); };
       socket.onclose = event => {
         clearTimeout(timeout);
         if(active && event.code===4001){
           _options.onClose();
           setConnectionError("Сессия завершена. Откройте игру заново.");
           return;
         }
         reconnect();
       };
     } catch {
       reconnect();
     } finally {
       clearTimeout(requestTimeout);
     }
   }
   void connectAsync();
   window.addEventListener("pixel-table-identity",updateIdentity);
   window.addEventListener("storage",updateIdentity);
   function close() {
     window.removeEventListener("online", resume);
     setConnectionError("");
     window.removeEventListener("pixel-table-identity",updateIdentity);
     window.removeEventListener("storage",updateIdentity);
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
