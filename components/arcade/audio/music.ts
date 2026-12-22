export type Scene="menu"|"practice"|"duel";

const bars=[
  [38,53,57,60,64,69,72,76],
  [43,53,59,62,69,74,71,69],
  [36,52,55,59,62,67,71,74],
  [41,52,57,60,67,72,69,64],
  [35,53,57,62,65,69,65,62],
  [40,50,56,60,65,68,72,71],
  [33,52,55,59,60,64,67,71],
  [45,49,55,59,64,67,64,61],
];

export function score(_context:AudioContext,_output:GainNode){
  const beat=60/82;
  let step=0;
  let next=_context.currentTime+.06;
  const brush=_context.createBuffer(1,Math.ceil(_context.sampleRate*.1),_context.sampleRate);
  const samples=brush.getChannelData(0);
  for(let index=0;index<samples.length;index++) samples[index]=Math.random()*2-1;

  function key(_note:number,_time:number,_length:number,_volume:number,_bass=false){
    const tone=_context.createOscillator();
    const gain=_context.createGain();
    const frequency=440*2**((_note-69)/12);
    tone.frequency.value=frequency;
    if(!_bass){
      const bell=_context.createOscillator();
      const depth=_context.createGain();
      bell.frequency.value=frequency*2.002;
      depth.gain.setValueAtTime(frequency*.62,_time);
      depth.gain.exponentialRampToValueAtTime(.01,_time+.35);
      bell.connect(depth).connect(tone.frequency);
      bell.start(_time);
      bell.stop(_time+.36);
    }
    gain.gain.setValueAtTime(0,_time);
    gain.gain.linearRampToValueAtTime(_volume,_time+.014);
    gain.gain.exponentialRampToValueAtTime(.0001,_time+_length);
    tone.connect(gain).connect(_output);
    tone.start(_time);
    tone.stop(_time+_length);
  }

  function rhythm(_time:number,_volume:number){
    const source=_context.createBufferSource();
    const filter=_context.createBiquadFilter();
    const gain=_context.createGain();
    source.buffer=brush;
    filter.type="highpass";
    filter.frequency.value=5100;
    gain.gain.setValueAtTime(_volume,_time);
    gain.gain.exponentialRampToValueAtTime(.0001,_time+.09);
    source.connect(filter).connect(gain).connect(_output);
    source.start(_time);
  }

  return (scene:Scene,tension:boolean)=>{
    if(next<_context.currentTime) next=_context.currentTime+.02;
    while(next<_context.currentTime+.18){
      const bar=bars[Math.floor(step/8)%bars.length];
      const pulse=step%8;
      if(tension){
        key(bar[0]+12,next,.23,pulse%2?.037:.065,true);
        key(bar[0]+19,next+.11,.12,.026,true);
        if(pulse%2) rhythm(next,.032);
      }
      if(!tension && (pulse===0 || pulse===5)){
        bar.slice(1,5).forEach((note,index)=>key(note,next+index*.014,pulse?1.12:2.6,pulse?.022:.039));
      }
      if(pulse===0 || pulse===4) key(bar[0]+(pulse?7:0),next,1.42,.09,true);
      if(!tension && scene!=="practice" && [2,3,7].includes(pulse) && (step%16<8 || pulse===3)){
        key(bar[pulse===2?5:pulse===3?6:7],next,1.35,.043);
      }
      if(scene!=="practice" && pulse%2===0) rhythm(next,pulse%4===2?.042:.017);
      if(scene==="duel"){
        if(pulse%2) rhythm(next,.023);
        if(pulse%4===0) key(34,next,.24,.14,true);
      }
      next+=beat*(pulse%2?.44:.56);
      step++;
    }
  };
}
