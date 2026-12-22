export function vkName(_user:{first_name?:unknown;last_name?:unknown},_full:boolean){
  const clean=(_value:unknown)=>typeof _value==="string"
    ? Array.from(_value.replace(/[\p{Cc}\p{Cf}]/gu,"").trim()).slice(0,32).join("") : "";
  const first=clean(_user.first_name);
  const last=_full && clean(_user.last_name);
  return first && last ? first+" "+last : first;
}

export function vkPhoto(_value:unknown){
  if(typeof _value!=="string" || _value.length>2048) return;
  try{
    const url=new URL(_value);
    if(url.protocol!=="https:" || url.port || url.username || url.password) return;
    if(!/(^|\.)(vkuserphoto\.ru|userapi\.com|vk\.com|vk\.ru|vk-cdn\.net)$/i.test(url.hostname)) return;
    if(/\/camera(?:_\d+)?\.(png|jpe?g)$/i.test(url.pathname)) return;
    return url.href;
  }catch{return;}
}
