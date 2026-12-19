import sharp from "sharp";

const size = 96;
const gold = 0xffc752ff, cream = 0xfff5ccff, mint = 0x73ffe0ff;
const orange = 0xf37449ff;

async function icon(index, width) {
  const left = index%2*128+14, top = Math.floor(index/2)*128+14;
  const pixels = await sharp("scripts/effect-icons.webp").extract({left,top,width:100,height:100})
    .resize(width,width).ensureAlpha().raw().toBuffer();
  return (dot, center, middle, height=width)=>{
    for (let row=0; row<height; row++)
      for (let column=0; column<width; column++) {
        const source = Math.floor((row+.5)*width/height);
        const color = pixels.readUInt32BE(4*(source*width+column));
        if ((color&255)>90) dot(center+column-width/2,middle+row-height/2,color);
      }
  };
}
const smile = await icon(0,58), jewel = await icon(1,28);
const chip = await icon(2,13), bolt = await icon(3,19);

async function strip(name, frames, draw) {
  if(process.argv.length>2 && !process.argv.slice(2).includes(name)) return;
  const width = frames * size;
  const pixels = Buffer.alloc(width * size * 4);
  for (let frame = 0; frame < frames; frame++) {
    function dot(left, top, color) {
      const column = Math.round(left), row = Math.round(top);
      if (column >= 0 && column < size && row >= 0 && row < size)
        pixels.writeUInt32BE(color, 4 * (row * width + frame * size + column));
    }
    function star(left, top, radius, color) {
      for (let step = -radius; step <= radius; step++) {
        const thickness = Math.floor((radius - Math.abs(step)) ** 2 / (radius * 3));
        for (let offset = -thickness; offset <= thickness; offset++) {
          dot(left + step, top + offset, color);
          dot(left + offset, top + step, color);
        }
      }
      dot(left, top, cream);
    }
    draw(frame / (frames - 1), dot, star);
  }
  const output = await sharp(pixels,{raw:{width,height:size,channels:4}})
    .webp({lossless:true}).toFile("public/pixel/" + name + ".webp");
  console.log(name, output.size);
}

for(const name of ["victory","promotion","tie"]){
  await strip(name,12,(time,dot,star)=>{
    const rise=Math.round(10*Math.sin(time*Math.PI));
    if(name==="tie"){
      const gap=9+Math.round(19*(1-time)**3);
      chip(dot,48-gap,48-rise/2);
      chip(dot,48+gap,48-rise/2);
    }else if(name==="promotion"){
      jewel(dot,48,48-rise,Math.max(3,Math.round(28*Math.abs(Math.cos(time*Math.PI)))));
    }else{
      for(let row=0;row<19;row++) for(let column=-16;column<=16;column++){
        const distance=Math.abs(column);
        if(row<13 && (distance>13+row/3 || row<Math.min(distance*1.5,4+(15-distance)*.8))) continue;
        if(row===14 || (row>14 && distance>14)) continue;
        dot(48+column,38+row-rise,row>16 || row===13?orange:row<7 || row===15?cream:gold);
      }
      star(48,48-rise,3,mint);
    }
    for(let index=0;index<8;index++){
      const angle=index*Math.PI/4;
      const radius=22+time*19;
      const size=Math.round((index%2?3:5)*Math.sin(time*Math.PI));
      if(size) star(48+radius*Math.cos(angle),48+radius*Math.sin(angle),size,index%2?mint:gold);
    }
  });
}

await strip("fold",6,(time,dot,star)=>{
  for (const side of [-1,1]) {
    for (let line=0; line<4; line++) {
      const length = Math.round((1-time)*(15-line*3));
      for (let step=0; step<length; step++)
        dot(48+side*(17+line*6-step*.24),12+line*5+time*24+step,line%2?mint:cream);
    }
    star(48+side*35,34+time*9,Math.ceil(4*(1-time)) || 1,mint);
  }
});

await strip("glint",8,(time,dot,star)=>{
  for (let row=0; row<size; row++) {
    const edge = time*162-row*.6;
    for (let step=0; step<11; step++)
      if (step!==7 && step!==8) dot(edge-step,row,step<2?0xffffef99:0xffffef48);
  }
  star(16+time*67,78-time*63,1+Math.round(Math.sin(time*Math.PI)*8),cream);
});

await strip("payout",12,(time,dot,star)=>{
  for (let index=0; index<8; index++) {
    const side = index%2?1:-1;
    const left = 48+side*(9+(24+index%4*2)*time);
    const top = 43-(92+index*5)*time*(1-time)+time*time*(index*7-6);
    const height = Math.round(1+4*Math.abs(Math.cos(time*7+index)));
    chip(dot,left,top,2*height+1);
    star(left-side*6,top+7,2,gold);
  }
});

await strip("impact",6,(time,dot)=>{
  for (const side of [-1,1])
    for (let ray=0; ray<5; ray++)
      for (let step=0; step<10*(1-time)+1; step++) {
        const distance = 25+time*17+step;
        dot(48+side*distance,48+(ray-2)*(distance-17)*.32,ray%2?gold:cream);
      }
});

await strip("sparks",12,(time,dot,star)=>{
  for (let index=0; index<22; index++) {
    const angle = index*2.4;
    const phase = (time+index*.17)%1;
    const distance = 27+phase*18;
    const left = 48+Math.cos(angle)*distance, top = 48+Math.sin(angle)*distance*.55;
    for (let step=0; step<6*(1-phase); step++)
      dot(left-step*Math.cos(angle),top-step*Math.sin(angle)*.55,orange);
    star(left,top,phase<.5?2:1,index%3?gold:cream);
  }
  bolt(dot,14,40+time*12);
  bolt(dot,82,56-time*12);
});

await strip("reaction",8,(time,dot,star)=>{
  const top = Math.round(56-20*Math.sin(time*Math.PI));
  smile(dot,48,top);
  star(78,top-10,6,mint);
  star(16,top+12,4,cream);
});

await strip("royal",16,(time,dot,star)=>{
  jewel(dot,48,20-5*Math.sin(time*Math.PI));
  for (let index=0; index<24; index++) {
    const angle = Math.PI*index/12+time*.36;
    const distance = 14+(index%2?24:29)*(1-(1-time)**3);
    const left = 48+Math.cos(angle)*distance, top = 48+Math.sin(angle)*distance;
    const color = [gold,mint,cream,orange][index%4];
    for (let step=0; step<11*(1-time); step++)
      dot(left-step*Math.cos(angle),top-step*Math.sin(angle),color);
    star(left,top,1+Math.round(4*Math.sin(Math.PI*time)**2),color);
  }
});
