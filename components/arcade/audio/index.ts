import {score,type Scene} from "./music";
import {currentLanguage} from "@/lib/language";

export const initialMix={music:32,effects:75,speech:80,mode:"all" as "off"|"important"|"all"};
export type Mix=typeof initialMix;

const motifs={
  series:[392,494,587,784,988],
  allIn:[147,110,73],raise:[165,220],river:[523,392],
  tap:[247],open:[392,523],close:[523,392],on:[659,880],off:[523,349],avatar:[523,784,988],
  turn:[659,988],warning:[880,660,880],match:[392,523,784,1047],
  timeout:[294,147],
  win:[523,659,784,1047],big:[392,523,659,784,1047,1319],rare:[523,784,1047,1319,1568,2093],
  loss:[330,247],split:[392,523],reward:[988,1319,1568],record:[659,784,1047,1319,1568],
  duelWin:[392,523,659,784,659,1047,1319],promotion:[523,659,784,988,1047,1319,1568,2093],
};
type Cue=keyof typeof motifs;

function createMixer(){
  const context=new AudioContext();
  const master=context.createGain();
  const effects=context.createGain();
  const music=context.createGain();
  const speech=context.createGain();
  const compressor=context.createDynamicsCompressor();
  master.gain.value=0;
  for(const bus of [effects,music,speech]) bus.connect(master);
  master.connect(compressor).connect(context.destination);
  const schedule=score(context,music);
  const noise=context.createBuffer(1,Math.ceil(context.sampleRate*.24),context.sampleRate);
  const data=noise.getChannelData(0);
  for(let index=0;index<data.length;index++) data[index]=2*Math.random()-1;
  return {context,master,effects,music,speech,schedule,noise};
}

let mixer:ReturnType<typeof createMixer>|undefined;
let enabled=true;
let paused=false;
let scene:Scene="menu";
let mix=initialMix;
let interval:ReturnType<typeof setInterval>|undefined;
let talking:AudioBufferSourceNode|undefined;
const voiceListeners=new Set<(level:number)=>void>();
let voiceClock:ReturnType<typeof setInterval>|undefined;

export function watchVoice(_listener:(level:number)=>void){
  voiceListeners.add(_listener);
  return ()=>{voiceListeners.delete(_listener);};
}

function resetMouth(){
  clearInterval(voiceClock);
  voiceListeners.forEach(listener=>listener(0));
}

function followVoice(_buffer:AudioBuffer,_context:AudioContext,_started:number){
  const samples=_buffer.getChannelData(0);
  voiceClock=setInterval(()=>{
    const offset=Math.floor((_context.currentTime-_started)*_buffer.sampleRate);
    const end=Math.min(samples.length,offset+Math.round(_buffer.sampleRate*.05));
    let energy=0;
    for(let index=offset;index<end;index+=4) energy+=samples[index]**2;
    const volume=Math.sqrt(energy*4/Math.max(1,end-offset));
    const level=volume<.008?0:volume<.045?1:volume<.10?2:3;
    voiceListeners.forEach(listener=>listener(level));
  },65);
}
let request=0;
let quietUntil=0;
let tension=false;
export function setTension(_value:boolean){tension=_value;}

const samples=new Map<string,AudioBuffer>();
async function loadSampleAsync(_context:AudioContext,_name:string){
  try{
    const response=await fetch("/pixel/"+_name+".mp3?v="+import.meta.env.AUDIO_VERSION,{cache:"force-cache"});
    if(response.ok) samples.set(_name,await _context.decodeAudioData(await response.arrayBuffer()));
  }catch{return;}
}

function tick(){
  if(!mixer || paused || !enabled || mixer.context.state!=="running" || !mix.music) return;
  const now=mixer.context.currentTime;
  const volume=mix.music/100*(talking || now<quietUntil ? .22 : scene==="practice" ? .62 : 1);
  mixer.music.gain.setTargetAtTime(volume,now,.08);
  mixer.schedule(scene,tension);
}

function sync(){
  if(interval) clearInterval(interval);
  if(!mixer) return;
  const {context,master,music,speech,effects}=mixer;
  const active=enabled && !paused;
  master.gain.setTargetAtTime(active?1:0,context.currentTime,.006);
  effects.gain.setTargetAtTime(mix.effects/100,context.currentTime,.01);
  speech.gain.setTargetAtTime(mix.speech/100,context.currentTime,.01);
  if(!active || !mix.music) music.gain.setTargetAtTime(0,context.currentTime,.01);
  if(!active || !mix.speech || mix.mode==="off") stopVoice();
  if(active && mix.music){
    tick();
    interval=setInterval(tick,90);
  }
}

export function configureAudio(_sound:boolean,_settings:Mix){
  enabled=_sound;
  mix=_settings;
  sync();
}

export function setScene(_value:Scene){scene=_value;}
export function pauseAudio(_value:boolean){
  paused=_value;
  sync();
  if(!mixer) return;
  if(_value) void mixer.context.suspend().catch(()=>{});
  else if(enabled) void mixer.context.resume().catch(()=>{});
}

export function whenAudioReady(_start:()=>void){
  if(mixer) _start();
  else window.addEventListener("pixel-audio-ready",_start,{once:true});
  return ()=>window.removeEventListener("pixel-audio-ready",_start);
}

export function unlockAudio(){
  if(!window.AudioContext || paused || !enabled) return;
  try {
    if(!mixer){
      mixer=createMixer();
      const {context,master,effects}=mixer;
      master.gain.value=1;
      effects.gain.value=mix.effects/100;
      setTimeout(()=>{
        sync();
        window.dispatchEvent(new Event("pixel-audio-ready"));
        for(const name of ["cardPlace1","cardSlide1","chipsCollide1","chipsCollide2"]) void loadSampleAsync(context,name);
      },0);
    }
    if(mixer.context.state!=="running") void mixer.context.resume().catch(()=>{});
  } catch {}
}

function activeMixer(){
  return enabled && !paused && mixer && mix.effects>0?mixer:undefined;
}

function tone(_frequency:number,_delay:number,_duration:number,_level:number,_fall=1){
  const audio=activeMixer();
  if(!audio) return;
  const {context,effects}=audio;
  const start=context.currentTime+_delay;
  const oscillator=context.createOscillator();
  oscillator.type=_fall===1?"triangle":"sine";
  oscillator.frequency.setValueAtTime(_frequency,start);
  if(_fall!==1) oscillator.frequency.exponentialRampToValueAtTime(_frequency*_fall,start+_duration);
  const gain=context.createGain();
  gain.gain.setValueAtTime(0,start);
  gain.gain.linearRampToValueAtTime(_level,start+.003);
  gain.gain.exponentialRampToValueAtTime(.0001,start+_duration);
  oscillator.connect(gain).connect(effects);
  oscillator.start(start);
  oscillator.stop(start+_duration);
}

export function cue(_name:Cue,_delay=0){
  const audio=activeMixer();
  if(!audio) return;
  const notes=motifs[_name];
  const flourish=notes.length>=4;
  if(flourish) quietUntil=audio.context.currentTime+_delay+1.1;
  notes.forEach((note,index)=>{
    const time=_delay+index*(flourish?.085:.063);
    tone(note,time,_name==="tap"?.07:flourish?.43:.19,_name==="tap"?.05:.087);
    if(flourish) tone(note/2,time,.5,.056);
  });
}

export function accent(_level:number){
  const pitch=[0,440,494,523,587,659,784,880,988,1047][_level];
  if(!pitch) return;
  tone(pitch,.25,.24,.051);
  if(_level>=4) tone(pitch*1.5,.34,.28,.044);
  if(_level>=7) tone(pitch*2,.43,.32,.035);
}

export function foley(_kind:"deal"|"flip"|"fold"|"check"|"chips"|"collect"|"fuse",_amount=1,_delay=0){
  const audio=activeMixer();
  if(!audio) return;
  const {context,effects,noise}=audio;
  function sample(_name:string,_time:number,_volume:number,_speed:number){
    const buffer=samples.get(_name);
    if(!buffer) return false;
    const source=context.createBufferSource();
    const gain=context.createGain();
    source.buffer=buffer;
    source.playbackRate.value=_speed*(.96+Math.random()*.08);
    gain.gain.value=_volume;
    source.connect(gain).connect(effects);
    source.start(context.currentTime+_time);
    return true;
  }
  if(_kind==="chips" || _kind==="collect"){
    const collect=_kind==="collect";
    if(collect) quietUntil=context.currentTime+.94;
    const count=Math.min(collect?7:5,Math.ceil(Math.log2(_amount+1)));
    if(sample("chipsCollide1",_delay,.38,_amount>=20?.86:1.12)){
      if(count>=3) sample("chipsCollide2",_delay+.075,.31,1);
      if(collect || count>=5) sample("chipsCollide1",_delay+(collect?.3:.21),.34,.93);
      return;
    }
    for(let index=0;index<count;index++){
      const time=_delay+index*.036;
      const pitch=1550+Math.random()*490;
      tone(pitch,time,.07,.07,.76);
      tone(pitch*1.52,time+.002,.047,.032,.88);
      tone(410+Math.random()*70,time,.055,.05,.6);
    }
    return;
  }
  if(_kind==="check"){
    for(const time of [.16,.49]) tone(250+Math.random()*22,time,.085,.14,.48);
    return;
  }
  const fuse=_kind==="fuse";
  const count=_kind==="deal"?6:_kind==="flip"?_amount:1;
  for(let index=0;index<count;index++){
    if(!fuse && sample(_kind==="flip"?"cardPlace1":"cardSlide1",index*.055,_kind==="deal"?.13:.36,_kind==="fold"?.93:1.26)) continue;
    const start=context.currentTime+index*.055;
    const length=_kind==="fold"?.2:.095;
    const source=context.createBufferSource();
    source.buffer=noise;
    const filter=context.createBiquadFilter();
    filter.type="bandpass";
    filter.frequency.setValueAtTime((_kind==="fold"?1700:4400)+Math.random()*500,start);
    filter.frequency.exponentialRampToValueAtTime(_kind==="flip"?1300:540,start+length);
    const gain=context.createGain();
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(fuse?.042:_kind==="deal"?.11:.19,start+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length);
    source.connect(filter).connect(gain).connect(effects);
    source.start(start,Math.random()*.025,length);
    if(fuse) tone(1150,0,.043,.027,.58);
    else tone(340+Math.random()*90,index*.055+.048,.055,.047,.52);
  }
}

let previewing=false;

export function endPreview(){
  if(previewing) stopVoice();
}

export function stopVoice(){
  resetMouth();
  previewing=false;
  request++;
  talking?.stop();
  talking=undefined;
}

export async function playVoiceAsync(_file:string,_preview=false){
  stopVoice();
  if(!mixer || !enabled || paused || !mix.speech || (!_preview && mix.mode==="off")) return;
  previewing=_preview;
  const token=request;
  const {context,speech}=mixer;
  try {
    const folder=currentLanguage()==="en"?"/voice/en/":"/voice/";
    const response=await fetch(folder+_file+".mp3?v="+import.meta.env.AUDIO_VERSION,{cache:"force-cache"});
    if(!response.ok || token!==request) return;
    const buffer=await context.decodeAudioData(await response.arrayBuffer());
    if(token!==request) return;
    const source=context.createBufferSource();
    source.buffer=buffer;
    source.connect(speech);
    talking=source;
    source.onended=()=>{
      if(talking!==source) return;
      talking=undefined;
      resetMouth();
    };
    const started=context.currentTime;
    source.start(started);
    if(!_preview && voiceListeners.size) followVoice(buffer,context,started);
  } catch {return;}
}
