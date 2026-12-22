import { makeRoomCode } from "../../lib/room/protocol";
import { connectAsync } from "./client";

async function runAsync() {
  const port = Number(process.env.LOAD_PORT ?? 8790);
  const started = performance.now();
  const clients: Awaited<ReturnType<typeof connectAsync>>[] = [];
  try {
    const target = Number(process.env.LOAD_CONNECTIONS ?? 40);
    if (![40,100,500,1000].includes(target)) throw new Error("Unsupported load");
    const tables = [];
    for (let offset = 0; offset < target; offset += 100) {
      if (offset) await new Promise(resolve => setTimeout(resolve, 31000));
      const batch = await Promise.all(Array.from({length:Math.min(target-offset,100)/2}, async () => {
      const code = makeRoomCode();
      const pair = await Promise.all(["Ada","Ben"].map(async name => {
        const client = await connectAsync(port,code);
        clients.push(client);
        await client.waitAsync(packet => packet.type === "state");
        client.send({type:"sit",name});
        const packet = await client.waitAsync(value => value.type === "state" && !!value.view.mySeatId);
        if (packet.type !== "state") throw new Error("Seat");
        return {client, host:packet.view.hostSeatId === packet.view.mySeatId};
      }));
        return pair;
      }));
      tables.push(...batch);
      if (clients.some(client => client.socket.readyState !== 1)) throw new Error("Disconnected during ramp");
      console.log("Connected", clients.length);
    }
    const samples = await Promise.all(tables.map(async pair => {
      pair.find(player => player.host)!.client.send({type:"start"});
      const views = await Promise.all(pair.map(player => player.client.waitAsync(packet => packet.type === "state" && !!packet.view.game)));
      const actor = views.findIndex(packet => packet.type === "state" && packet.view.game?.players[packet.view.game.toAct]?.id === packet.view.mySeatId);
      const now = performance.now();
      pair[actor].client.send({type:"act",hand:1,step:2,action:{type:"fold"}});
      await Promise.all(pair.map(player => player.client.waitAsync(packet => packet.type === "state" && !!packet.view.game?.handOver)));
      return performance.now() - now;
    }));
    samples.sort((left,right) => left-right);
    if (clients.some(client => client.socket.readyState !== 1)) throw new Error("Disconnected during play");
    console.log({rooms:samples.length,connections:clients.length,p95ActionMs:Math.round(samples[Math.ceil(samples.length*.95)-1]),totalMs:Math.round(performance.now()-started)});
  } finally {
    for (const client of clients) client.socket.terminate();
  }
}

void runAsync();
