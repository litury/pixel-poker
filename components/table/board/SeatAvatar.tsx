import { MyAvatar, PlayerAvatar, PlatformAvatar } from "@/components/platform/MyAvatar";
import type { TableProfile } from "@/lib/room/protocol";
import { rivals, type Personality } from "@/lib/game/crew";
export function SeatAvatar(_props: {
  slot: number;
  crew?: boolean;
  personality?: Personality;
  profile?: TableProfile;
  mine: boolean;
}) {
  return <>{_props.mine ? <MyAvatar profile={_props.profile} /> :
    _props.personality || _props.crew || !_props.profile ?
      <PlayerAvatar slot={_props.personality ? rivals[_props.personality].portrait : _props.slot} crew={!!(_props.personality || _props.crew)} /> :
      <PlatformAvatar platform={_props.profile.platform} name={_props.profile.displayName} photo={_props.profile.photo} />}</>;
}
