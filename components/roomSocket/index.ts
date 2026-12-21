"use client";
import { useCallback, useEffect, useRef } from "react";
import { loginProof } from "../platform";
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

export function useRoomSocket(_options: SocketOptions) {
  const { room, token } = _options;
  const callbacks = useRef(_options);
  const current = useRef<WebSocket | null>(null);
  useEffect(() => { callbacks.current = _options; });
  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout>;
    let delay = INITIAL_RETRY_MS;
    let controller:AbortController|undefined;
    let lastIdentity="";
    function identity(){
      return {...telegramSharing(loginProof(token).proof),avatar:portraitSlot()};
    }
    function updateIdentity(){
      const socket=current.current;
      if(!active || socket?.readyState!==WebSocket.OPEN) return;
      const next=JSON.stringify({type:"portrait",...identity()});
      if(lastIdentity===next) return;
      socket.send(next);
      lastIdentity=next;
    }
    function reconnect() {
      if (!active) return;
      callbacks.current.onClose();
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
            callbacks.current.onMessage(new MessageEvent("message",{data:JSON.stringify({type:"error",message})}));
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
        if (process.env.NODE_ENV === "development") url.port = "8790";
        url.searchParams.set("ticket", ticket);
        const socket = new WebSocket(url);
        const timeout=setTimeout(()=>socket.close(),CONNECT_TIMEOUT_MS);
        current.current = socket;
        socket.onopen = () => {
          clearTimeout(timeout);
          if (!active) return socket.close();
          delay = INITIAL_RETRY_MS;
          updateIdentity();
          callbacks.current.onOpen();
        };
        socket.onmessage = event => { if (active) callbacks.current.onMessage(event); };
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
    return () => {
      window.removeEventListener("pixel-table-identity",updateIdentity);
      window.removeEventListener("storage",updateIdentity);
      active = false;
      controller?.abort();
      clearTimeout(retry);
      current.current?.close();
      current.current = null;
    };
  }, [room, token]);
  return useCallback((_message: string) => {
    if (current.current?.readyState === WebSocket.OPEN) current.current.send(_message);
  }, []);
}
