import { onCleanup } from "solid-js";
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
   function reconnect() {
     if (!active) return;
     _options.onClose();
     retry = setTimeout(connectAsync, delay);
     delay = Math.min(delay * 2, MAX_RETRY_MS);
   }
   async function connectAsync() {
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
         if (response.status === 401 || response.status === 400) {
           const message = response.status === 401 ? "Не удалось подтвердить вход. Откройте игру заново." : "Неверный код стола";
           _options.onMessage(new MessageEvent("message",{data:JSON.stringify({type:"error",message})}));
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
       socket.onclose = () => {clearTimeout(timeout);reconnect();};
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
