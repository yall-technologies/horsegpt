"use client";
import { useActionState } from "react";
import { followMemberAction } from "@/lib/data/social-actions";
import type { FollowSaid } from "@/lib/social-core";
import { Icon, buttonClass } from "@core/ui";

// Follow / Unfollow a member or an event (works without script). Says why when a follow is refused.
export function FollowMemberButton({ userId, following, name, back, kind = "member" }: { userId: string; following: boolean; name: string; back: string; kind?: "member" | "event" }) {
  const [state, act, busy] = useActionState<FollowSaid, FormData>(followMemberAction, {});
  return (
    <form action={act} className="grid gap-2">
      <input type="hidden" name="user" value={userId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="on" value={following ? "0" : "1"} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" disabled={busy} aria-pressed={following} aria-label={following ? `Following ${name}. Tap to unfollow` : `Follow ${name}`}
        className={buttonClass(following ? "secondary" : "primary", "md", "w-full sm:w-auto")}>
        <Icon name={following ? "check" : "plus"} size={20} />{following ? "Following" : "Follow"}
      </button>
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
    </form>
  );
}
