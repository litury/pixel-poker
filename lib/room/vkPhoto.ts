export function vkPhoto(value:unknown){
  if(typeof value!=="string" || value.length>2048) return;
  try{
    const url=new URL(value);
    if(url.protocol!=="https:" || url.port || url.username || url.password) return;
    if(!/(^|\.)(vkuserphoto\.ru|userapi\.com|vk\.com|vk\.ru|vk-cdn\.net)$/i.test(url.hostname)) return;
    if(/\/camera(?:_\d+)?\.(png|jpe?g)$/i.test(url.pathname)) return;
    return url.href;
  }catch{return;}
}
