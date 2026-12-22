export function messageLimit(_capacity=10000){
  const entries=new Map<string,{until:number;count:number}>();
  let sweep=0;
  return (key:string,now:number)=>{
    if(now>=sweep){
      for(const [id,entry] of entries) if(entry.until<=now) entries.delete(id);
      sweep=now+1000;
    }
    const entry=entries.get(key);
    if(entry && entry.until>now) return ++entry.count>12;
    if(!entry && entries.size>=_capacity) return true;
    entries.set(key,{until:now+2000,count:1});
    return false;
  };
}
