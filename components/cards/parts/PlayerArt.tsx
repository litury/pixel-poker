export function Avatar({slot,crew=false}:{slot:number;crew?:boolean}) {
  return <span aria-hidden className={crew?"avatar crew":"avatar"} style={{backgroundPosition:(slot%3)*50+"% "+Math.floor(slot/3)*100+"%"}} />;
}

export function Crown() {
  return <svg className="crown" aria-hidden viewBox="0 0 15 11" fill="currentColor">
    <path d="M0 2h2v2h2v1h1V3h1V1h1V0h1v1h1v2h1v2h1V4h2V2h2v4h-1v2H1V6H0zM1 9h13v2H1z"/>
  </svg>;
}
