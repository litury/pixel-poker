import {readFileSync, writeFileSync} from "node:fs";

const product=JSON.parse(readFileSync("package.json","utf8")).version;
if(!/^\d+\.\d+\.\d+$/.test(product)) throw new Error("Expected a numeric release version");
const project="ios/App/App.xcodeproj/project.pbxproj";
const source=readFileSync(project,"utf8");
const setting=/MARKETING_VERSION = [^;]+;/g;
if(source.match(setting)?.length!==2) throw new Error("Check iOS Debug and Release settings");
const updated=source.replace(setting,`MARKETING_VERSION = ${product};`);
if(source!==updated){
  if(process.argv.includes("--check")) throw new Error("Run npm run mobile:sync");
  writeFileSync(project,updated);
}
