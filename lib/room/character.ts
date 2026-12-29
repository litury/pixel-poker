export function characterIndex(_alias:string){
  return Array.from(_alias).reduce((total,letter)=>(Math.imul(total,31)+letter.charCodeAt(0))>>>0,0)%48;
}
