import {MyAvatar,PlayerAvatar} from "@/components/platform/MyAvatar";
import type {TableProfile} from "@/lib/room/protocol";

const platforms={web:"Web",telegram:"Telegram",vk:"VK"};

export function SeatAvatar({slot,crew,profile,mine}:{slot:number;crew:boolean;profile?:TableProfile;mine:boolean}){
  if(mine && !profile) return <MyAvatar/>;
  if(crew || !profile) return <PlayerAvatar slot={slot} crew={crew}/>;
  const {platform,photo}=profile;
  return <span className="avatar seat-portrait" role="img" aria-label={platforms[platform]} title={platforms[platform]}
    style={{backgroundPosition:(slot%3)*50+"% "+Math.floor(slot/3)*100+"%"}}>
    {mine?<MyAvatar/>:<PlayerAvatar slot={slot} photo={photo} name={photo || profile.monogram?profile.displayName:undefined}/>}
    <svg aria-hidden className={"host-mark "+platform} viewBox="0 0 16 16" fill="white">
      {platform==="telegram"?<path d="M1 7 15 1 12 15 7 11 12 5 5 10 1 8Z"/>:
        platform==="vk"?<path d="M1 4h3q0 5 3 6V4h2v4q2-1 3-4h3l-3 5 3 4h-3l-3-3v3Q1 13 1 4"/>:
        <g fill="none" stroke="white" strokeWidth="1.5"><circle cx="8" cy="8" r="6.4"/><ellipse cx="8" cy="8" rx="2.6" ry="6.4"/><path d="M2 8H14"/></g>}
    </svg>
  </span>;
}
