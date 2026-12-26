export async function shareLinkAsync(_url:string,_text?:string,_card?:File|null){
  if(import.meta.env.VITE_GAME_PLATFORM==="mobile" && !navigator.share){
    try{
      const {Share}=await import("@capacitor/share");
      await Share.share({title:"Pixel Poker",url:_url,text:_text});
      return true;
    }catch{return false;}
  }
  if(!navigator.share) return false;
  try{
    const data={title:"Pixel Poker",url: _url,text: _text};
    const withCard={...data,files:_card?[_card]:[]};
    await navigator.share(_card && navigator.canShare?.(withCard)?withCard:data);
    return true;
  }catch(error){
    return error instanceof Error && error.name==="AbortError";
  }
}

export async function copyLinkAsync(_url:string){
  await navigator.clipboard.writeText(_url);
}
