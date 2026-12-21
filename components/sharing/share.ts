export async function shareLink(url:string,text?:string,card?:File|null){
  if(!navigator.share) return false;
  try{
    const data={title:"Pixel Poker",url,text};
    const withCard={...data,files:card?[card]:[]};
    await navigator.share(card && navigator.canShare?.(withCard)?withCard:data);
    return true;
  }catch(error){
    return error instanceof Error && error.name==="AbortError";
  }
}

export async function copyLink(url:string){
  await navigator.clipboard.writeText(url);
}
