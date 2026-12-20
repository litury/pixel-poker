import sharp from "sharp";

const logo=await sharp("public/pixel/logo.webp").resize({width:610,kernel:"nearest"}).png().toBuffer();
const shade=Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <defs><radialGradient id="shade"><stop stop-color="#13102c" stop-opacity=".58"/><stop offset="1" stop-color="#10142a" stop-opacity=".12"/></radialGradient></defs>
  <rect width="1200" height="630" fill="url(#shade)"/>
</svg>`);
await sharp("public/pixel/lake.webp").resize(1200,630,{kernel:"nearest"})
  .composite([{input:shade},{input:logo,left:295,top:114}])
  .jpeg({quality:89,mozjpeg:true,chromaSubsampling:"4:4:4"}).toFile("public/pixel/preview-v1.jpg");
