export function gamePlatform(){
  const platform=process.env.NEXT_PUBLIC_GAME_PLATFORM;
  return platform==="telegram" || platform==="vk" || platform==="yandex"?platform:"web";
}

export function archivePlatform(){
  const platform=gamePlatform();
  return platform==="yandex"?"web":platform;
}
