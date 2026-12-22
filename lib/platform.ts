export function gamePlatform(){
  const platform=import.meta.env.VITE_GAME_PLATFORM;
  return platform==="telegram" || platform==="vk" || platform==="yandex"?platform:"web";
}

export function archivePlatform(){
  const platform=gamePlatform();
  return platform==="yandex"?"web":platform;
}
