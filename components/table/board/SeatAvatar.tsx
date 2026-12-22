import { MyAvatar, PlayerAvatar } from "@/components/platform/MyAvatar";
import type { TableProfile } from "@/lib/room/protocol";
import { rivals, type Personality } from "@/lib/game/crew";
const platforms = {
  web: "Web",
  telegram: "Telegram",
  vk: "VK"
};
export function SeatAvatar(_props: {
  slot: number;
  crew?: boolean;
  personality?: Personality;
  profile?: TableProfile;
  mine: boolean;
}) {
  const portrait = () => _props.personality ? rivals[_props.personality].portrait : _props.profile?.avatar ?? _props.slot;
  const contentView = () => {
    if (_props.mine && !_props.profile) return <MyAvatar />;
    if (_props.personality || _props.crew || !_props.profile) return <PlayerAvatar slot={portrait()} crew={!!(_props.personality || _props.crew)} />;
    const identity = _props.profile;
    return <span class="avatar seat-portrait" role="img" aria-label={platforms[identity.platform]} title={platforms[identity.platform]} style={{
      "background-position": portrait() % 3 * 50 + "% " + Math.floor(portrait() / 3) * 100 + "%"
    }}>
    {_props.mine ? <MyAvatar /> : <PlayerAvatar slot={portrait()} photo={identity.photo} name={identity.photo || _props.profile.monogram ? _props.profile.displayName : undefined} />}
    <svg aria-hidden class={"host-mark " + identity.platform} viewBox="0 0 16 16" fill="white">
      {identity.platform === "telegram" ? <path d="M1 7 15 1 12 15 7 11 12 5 5 10 1 8Z" /> : identity.platform === "vk" ? <path d="M1 4h3q0 5 3 6V4h2v4q2-1 3-4h3l-3 5 3 4h-3l-3-3v3Q1 13 1 4" /> : <g fill="none" stroke="white" stroke-width="1.5"><circle cx="8" cy="8" r="6.4" /><ellipse cx="8" cy="8" rx="2.6" ry="6.4" /><path d="M2 8H14" /></g>}
    </svg>
  </span>;
  };
  return <>{contentView()}</>;
}
