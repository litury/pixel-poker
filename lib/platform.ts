export function mobilePlatform(_origin:string){
  if(_origin==="https://app.pixelpoker.localhost") return "android";
  if(_origin==="capacitor://app.pixelpoker.localhost") return "ios";
}

export function gamePlatform(){
  const platform=import.meta.env.VITE_GAME_PLATFORM;
  if(platform==="mobile" && typeof location!=="undefined"){
    return mobilePlatform(location.protocol+"//"+location.host) ?? "web";
  }
  return platform==="telegram" || platform==="vk" || platform==="yandex"?platform:"web";
}

export function archivePlatform(){
  const platform=gamePlatform();
  return platform==="telegram" || platform==="vk"?platform:"web";
}

export function apiUrl(_path:string){
  return import.meta.env.VITE_GAME_PLATFORM==="mobile" && _path.startsWith("/api/")
    ? "https://pixelpoker.online"+_path : _path;
}

export function publicOrigin(){
  return import.meta.env.VITE_GAME_PLATFORM==="mobile"?"https://pixelpoker.online":location.origin;
}
