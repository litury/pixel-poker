export async function shareLinkAsync(_url:string,_text?:string,_card?:File|null){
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
