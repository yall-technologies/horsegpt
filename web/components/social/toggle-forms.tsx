import { followMemberAction, muteAction } from "@/lib/data/social-actions";
import type { MuteKind } from "@features/trust-safety";
import { Icon, buttonClass } from "@core/ui";

// Follow / Unfollow a member or an event (server form, works without script).
export function FollowMemberButton({ userId, following, name, back, kind = "member" }: { userId: string; following: boolean; name: string; back: string; kind?: "member" | "event" }) {
  return (
    <form action={followMemberAction}>
      <input type="hidden" name="user" value={userId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="on" value={following ? "0" : "1"} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" aria-pressed={following} aria-label={following ? `Following ${name}. Tap to unfollow` : `Follow ${name}`}
        className={buttonClass(following ? "secondary" : "primary", "md", "w-full sm:w-auto")}>
        <Icon name={following ? "check" : "plus"} size={20} />{following ? "Following" : "Follow"}
      </button>
    </form>
  );
}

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
