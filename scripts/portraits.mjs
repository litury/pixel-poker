import sharp from "sharp";

const ink="#17142f", white="#fffbd6", gold="#ffca47";
const spade="M14 3h4v2h2v2h2v2h2v2h2v2h2v2h2v7h-2v2h-3v1h-5v-2h-2v3h2v2h3v2H9v-2h3v-2h2v-3h-2v2H7v-1H4v-2H2v-7h2v-2h2v-2h2V9h2V7h2V5h2Z";
const heart="M6 5h7v2h2v2h2V7h2V5h7v2h2v2h2v9h-2v2h-2v2h-2v2h-2v2h-2v2h-2v2h-4v-2h-2v-2h-2v-2H8v-2H6v-2H4v-2H2V9h2V7h2Z";
const diamond="M15 2h2v2h2v2h2v2h2v2h2v2h2v2h2v2h1v2h-2v2h-2v2h-2v2h-2v2h-2v2h-2v2h-4v-2h-2v-2h-2v-2H8v-2H6v-2H4v-2H2v-2h1v-2h2v-2h2v-2h2V8h2V6h2V4h2Z";
const club="M12 3h8v2h2v2h1v4h-1v1h5v2h2v2h1v6h-2v2h-2v1h-6v-2h-2v3h2v2h3v2H9v-2h3v-2h2v-3h-2v2H6v-1H4v-2H2v-6h1v-2h2v-2h5v-1H9V7h1V5h2Z";
const suits=[
  [spade,"fff4b1","ffbf40","ff5862"],
  [diamond,"caffff","55d7ff","5768f2"],
  [club,"d0ffad","56e5a5","1a9495"],
  [heart,"ffc293","ff636b","c12360"],
  [heart,"ffe6ff","ff94dc","ac52ce"],
  [spade,"efdbff","b6a1ff","7154e2"],
];

function portrait(slot,mood){
  const [shape,light,base,shade]=suits[slot];
  const royal=slot>=4;
  const glasses=slot===0;
  const path=(outline,color,stroke="none",width=0)=>
    `<path d="${outline}" fill="${color}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
  const box=(left,top,width,height,color=ink)=>path(`M${left} ${top}h${width}v${height}h-${width}Z`,color);
  const star=(left,top)=>box(left-2,top,5,1,white)+box(left,top-2,1,5,white);
  let art=`<defs><linearGradient id="tone${slot}" x2="0" y2="1">
    <stop stop-color="#${light}"/><stop offset=".52" stop-color="#${base}"/>
    <stop offset="1" stop-color="#${shade}"/></linearGradient></defs>`;
  art+=path(shape,ink,ink,2)+path(shape,`url(#tone${slot})`);
  if(royal){
    art+=path("M6 3h2v2h3v2h2V5h2V2h2v3h2v2h2V5h3V3h2v5h-2v4H8V8H6Z",gold,ink,2);
    art+=box(10,9,12,2,"#f5893a")+box(15,8,2,3,slot===4?"#f04263":"#4526b7")+box(8,5,2,2,white);
  }else if(slot===2){
    art+=box(12,6,3,2,white)+box(10,8,2,2,white)+box(15,26,2,2,gold);
  }else if(slot===3){
    art+=box(6,9,2,4,white)+box(8,8,4,2,white);
  }else{
    art+=box(13,7,3,2,white)+box(11,9,2,2,white)+box(9,11,2,2,white);
  }
  const eyeTop=slot===3||slot===4?13:14;
  if(glasses) art+=box(3,14,26,2);
  for(const left of [8,20]){
    const shift=mood==="look"?2:0;
    if(glasses){
      art+=box(left-2,15,9,4)+box(left,19,5,1);
      art+=box(left+shift,16,2,2,"#8effed")+box(left+2+shift,18,2,1,"#369dca");
    }else if(mood==="blink"||mood==="smile"){
      art+=box(left-1,eyeTop+2,6,2);
      if(mood==="smile")art+=box(left+1,eyeTop,2,2)+box(left+1,eyeTop+2,2,2,"#"+base);
    }else{
      const top=eyeTop+(mood==="deal"?2:0);
      art+=box(left,top,4,5)+box(left+shift,top,2,2,white);
      if(mood==="focus"||slot===5)art+=box(left+(left<16?-2:2),top-2,4,2);
    }
    if(mood==="blink"&&glasses)art+=star(left+2,16);
  }
  if(mood==="sad")art+=box(13,21,6,2)+box(11,22,2,2)+box(19,22,2,2);
  else if(mood==="smile"||slot===3)art+=box(13,20,6,3)+box(14,20,4,1,white);
  else art+=box(14,21,5,2)+box(18,20,2,2);
  if(slot===1||slot===0||mood==="smile")art+=star(26,7);
  return `<g transform="translate(${slot%3*32} ${Math.floor(slot/3)*32})">${art}</g>`;
}

for(const mood of ["idle","blink","look","deal","smile","sad","focus"]){
  const image=`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="256" viewBox="0 0 96 64" shape-rendering="crispEdges">
    ${suits.map((_,slot)=>portrait(slot,mood)).join("")}</svg>`;
  const name=mood==="idle"?"avatars":"face-"+mood;
  await sharp(Buffer.from(image)).webp({lossless:true}).toFile("public/pixel/"+name+".webp");
}
