import sharp from "sharp";
import {readdir} from "node:fs/promises";

const icon=await sharp("public/pixel/avatars.webp").extract({left:0,top:0,width:128,height:128}).png().toBuffer();
const android="android/app/src/main/res";
const ios="ios/App/App/Assets.xcassets";
for(const folder of [android,ios]){
  for(const path of await readdir(folder,{recursive:true})){
    if(!/(?:^|\/)(?:ic_launcher[^/]*|AppIcon[^/]*|splash[^/]*)\.png$/.test(path)) continue;
    const target=folder+"/"+path;
    const {width,height}=await sharp(target).metadata();
    const foreground=path.includes("foreground");
    const size=Math.round(Math.min(width,height)*(path.includes("splash")?0.18:foreground?0.56:0.74));
    const input=await sharp(icon).resize(size,size,{kernel:"nearest"}).png().toBuffer();
    const image=sharp({create:{width,height,channels:4,background:foreground?"transparent":"#151632"}})
      .composite([{input,gravity:"centre"}]);
    const buffer=await image.png().toBuffer();
    await (foreground?sharp(buffer):sharp(buffer).removeAlpha()).png().toFile(target);
  }
}
