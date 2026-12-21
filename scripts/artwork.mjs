import {writeFile} from "node:fs/promises";
import sharp from "sharp";

for(const name of ["lake","portrait","logo"]){
  await sharp("public/pixel/"+name+".webp")
    .avif({quality:name==="logo"?66:55,effort:6,chromaSubsampling:"4:4:4"})
    .toFile("public/pixel/"+name+".avif");
}

const icon=await sharp("public/pixel/chip.webp").resize(32,32,{kernel:"nearest"}).png().toBuffer();
const header=Buffer.alloc(22);
header.writeUInt16LE(1,2);
header.writeUInt16LE(1,4);
header[6]=header[7]=32;
header.writeUInt16LE(1,10);
header.writeUInt16LE(32,12);
header.writeUInt32LE(icon.length,14);
header.writeUInt32LE(header.length,18);
await writeFile("public/favicon.ico",Buffer.concat([header,icon]));
