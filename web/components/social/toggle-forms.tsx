import { muteAction } from "@/lib/data/social-actions";
import type { MuteKind } from "@features/trust-safety";
import { Icon, buttonClass } from "@core/ui";

export { FollowMemberButton } from "./follow-member-button";

// Mute / Unmute a member, page, group or chat: it goes quiet for you; they aren't told; nothing else changes.
export function MuteButton({ kind, id, muted, back, label }: { kind: MuteKind; id: string; muted: boolean; back: string; label?: string }) {
  return (
    <form action={muteAction}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="on" value={muted ? "0" : "1"} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" className={buttonClass("secondary", "sm")}>
        <Icon name={muted ? "eye" : "eyeOff"} size={18} />{label ?? (muted ? "Unmute" : "Mute")}
      </button>
    </form>
  );
}
