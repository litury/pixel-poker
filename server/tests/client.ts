import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import type { LeagueView } from "../../lib/room/league";
import type { ServerMessage } from "../../lib/room/protocol";

type Packet = ServerMessage | LeagueView;

export async function connectAsync(_port: number, _room: string, _proof:string = randomUUID(), provider:"web"|"vk"|"telegram"="web", _cookie="", _clientOrigin?:string) {
  const origin = "http://127.0.0.1:" + _port;
  const response = await fetch(origin + "/api/ticket", {
    method: "POST",
    headers: {origin:_clientOrigin??origin, "content-type":"application/json",cookie:_cookie},
    body: JSON.stringify({room:_room, proof:_proof, provider}),
  });
  if (!response.ok) throw new Error("Ticket: " + response.status);
  const {ticket} = await response.json();
  const socket = new WebSocket(origin.replace("http:", "ws:") + "/ws/" + _room + "?ticket=" + ticket, {origin:_clientOrigin??origin});
  const messages: Packet[] = [];
  socket.on("message", data => messages.push(JSON.parse(data.toString())));
  socket.on("error", () => socket.terminate());
  async function waitAsync(_accept: (_packet: Packet) => boolean) {
    const until = Date.now() + 7000;
    while (Date.now() < until && socket.readyState !== WebSocket.CLOSED) {
      const message = messages.shift();
      if (message && _accept(message)) return message;
      if (!message) await new Promise(resolve => setTimeout(resolve, 10));
    }
    socket.terminate();
    throw new Error("Не получен ответ стола " + _room);
  }
  return {
    socket, waitAsync,
    send(_data: object) { socket.send(JSON.stringify(_data)); },
  };
}
