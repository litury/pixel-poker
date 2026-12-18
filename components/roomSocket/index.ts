"use client";
import { useCallback, useEffect, useRef } from "react";
import { loginProof } from "../platform";
export {ConnectionIssue} from "./ConnectionIssue";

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
    let delay = 500;
    let controller:AbortController|undefined;
    function reconnect() {
      if (!active) return;
      callbacks.current.onClose();
      retry = setTimeout(connectAsync, delay);
      delay = Math.min(delay * 2, 10000);
    }
    async function connectAsync() {
      controller=new AbortController();
      const requestTimeout=setTimeout(()=>controller?.abort(),8000);
      try {
        const response = await fetch("/api/ticket", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({room, ...loginProof(token)}), signal:controller.signal,
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 400) {
            const message = response.status === 401 ? "Не удалось подтвердить вход. Откройте игру заново." : "Неверный код стола";
            callbacks.current.onMessage(new MessageEvent("message",{data:JSON.stringify({type:"error",message})}));
          }
          return reconnect();
        }
        const {ticket} = await response.json();
        if (!active) return;
        const url = new URL("/ws/" + room, location.origin);
        url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
        if (process.env.NODE_ENV === "development") url.port = "8790";
        url.searchParams.set("ticket", ticket);
        const socket = new WebSocket(url);
        const timeout=setTimeout(()=>socket.close(),8000);
        current.current = socket;
        socket.onopen = () => {
          clearTimeout(timeout);
          if (!active) return socket.close();
          delay = 500;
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
    return () => {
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
