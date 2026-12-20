import {execFileSync,spawn} from "node:child_process";

const port=Number(process.env.PORT??3392);
if(!Number.isInteger(port) || port<1024 || port>65535 || port===8790) throw new Error("Invalid local port");
const origins=["127.0.0.1","localhost"].map(host=>"http://"+host+":"+port);
const env={...process.env,API_HOST:"127.0.0.1",API_PORT:"8790",APP_ORIGINS:origins.join(",")};
if(!env.DATABASE_URL){
  const docker=(...args)=>execFileSync("docker",args,{encoding:"utf8"}).trim();
  const container="pixel-poker-local-db";
  const mapping=docker("port",container,"5432/tcp").match(/^127\.0\.0\.1:(\d+)$/);
  if(!mapping) throw new Error("Set DATABASE_URL or start the local PostgreSQL container on loopback");
  const password=docker("exec",container,"printenv","POSTGRES_PASSWORD");
  env.DATABASE_URL="postgres://poker:"+encodeURIComponent(password)+"@127.0.0.1:"+mapping[1]+"/poker";
}
if(!["127.0.0.1","localhost","[::1]"].includes(new URL(env.DATABASE_URL).hostname)){
  throw new Error("dev:local requires local PostgreSQL");
}
const api=spawn(process.execPath,["--import","tsx","server/src/index.ts"],{env,stdio:["inherit","pipe","inherit"]});
let web;
let closing=false;
function stop(code){
  if(closing) return;
  closing=true;
  process.exitCode=code;
  web?.kill();
  api.kill();
}
api.stdout.pipe(process.stdout);
api.stdout.on("data",chunk=>{
  if(web || closing || !chunk.toString().includes("Pixel Poker API")) return;
  web=spawn(process.execPath,["node_modules/next/dist/bin/next","dev","--hostname","127.0.0.1","--port",String(port)],{stdio:"inherit"});
  web.once("exit",code=>stop(code??1));
});
api.once("exit",code=>stop(code??1));
for(const signal of ["SIGINT","SIGTERM"]) process.once(signal,()=>stop(0));
