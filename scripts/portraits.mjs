import sharp from "sharp";

const source=await sharp("public/pixel/avatars.webp").ensureAlpha().raw().toBuffer();
const eyes=[[40,62],[38,58],[35,52],[41,64],[37,53],[37,59]];
const mouths=[81,77,76,81,75,78];
const size=112;
const width=3*size;

for(const mood of ["ears","look","deal","smile","sad","focus"]){
  const output=Buffer.alloc(source.length);
  for(const [slot,[eyeLeft,eyeTop]] of eyes.entries()){
    const origin=slot%3*size+Math.floor(slot/3)*size*width;
    for(let row=0;row<size;row++){
      for(let column=0;column<size;column++){
        const side=column<56?-1:1;
        const mirror=side<0?column:111-column;
        const distance=Math.hypot(mirror-eyeLeft,row-eyeTop);
        const weight=Math.max(0,1-distance/23);
        let horizontal=0,vertical=0;
        if(mood==="ears" && row<34){
          horizontal=side*4*(1-row/34);
          vertical=5*(1-row/34);
        }
        if(mood==="look") horizontal=5*weight;
        if(mood==="deal") vertical=6*weight;
        if(mood==="focus") vertical=(mirror-eyeLeft)*weight*-.9;
        if(mood==="smile" || mood==="sad"){
          const lip=Math.max(0,1-Math.abs(row-mouths[slot])/14);
          const corner=Math.max(0,1-Math.abs(mirror-43)/12);
          vertical=lip*corner*(mood==="smile"?6:-6);
        }
        if(!Math.round(vertical) && !Math.round(horizontal)) continue;
        const sample=origin+Math.round(row+vertical)*width+Math.round(column+horizontal);
        output.writeUInt32BE(source.readUInt32BE(sample*4),(origin+row*width+column)*4);
      }
    }
  }
  await sharp(output,{raw:{width,height:2*size,channels:4}}).resize(168,112)
    .webp({quality:86}).toFile("public/pixel/face-"+mood+".webp");
}
