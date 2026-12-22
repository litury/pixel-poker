export function telegramPreview(_proof:string) {
  try {
    const user=JSON.parse(new URLSearchParams(_proof).get("user")??"null");
    if(!Number.isSafeInteger(user?.id) || user.id<=0 || typeof user.first_name!=="string") return;
    const clean=(_value:string)=>Array.from(_value.replace(/[\p{Cc}\p{Cf}]/gu,"").trim()).slice(0,32).join("");
    const name=clean(user.first_name);
    if(!name) return;
    const surname=typeof user.last_name==="string"?clean(user.last_name):"";
    const fullName=surname?name+" "+surname:name;
    const username=typeof user.username==="string" && /^[a-zA-Z][a-zA-Z0-9_]{3,30}[a-zA-Z0-9]$/.test(user.username)
      ? user.username as string : undefined;
    const photo=typeof user.photo_url==="string" && user.photo_url.length<1024 &&
      /^https:\/\/(?:t\.me|telegram\.org)\/i\/userpic\/[a-zA-Z0-9_./-]+\.(?:jpe?g|svg)(?:\?[^#\s\\]*)?$/i.test(user.photo_url) &&
      !user.photo_url.includes("..") ? user.photo_url as string : undefined;
    return {id:String(user.id),name,fullName,photo,username};
  } catch {return;}
}
