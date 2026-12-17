"use client";
import { useActionState } from "react";
import { setFollow, type FollowState } from "@/lib/data/follow";
import { Button } from "@/components/ui";

export function FollowButton({ profileId, following, label }: { profileId: string; following: boolean; label: string }) {
  const [s, action, pending] = useActionState<FollowState, FormData>(setFollow, { following });
  const on = s.following ?? following;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="profile" value={profileId} />
      <input type="hidden" name="follow" value={on ? "0" : "1"} />
      <Button type="submit" variant={on ? "secondary" : "primary"} icon={on ? "check" : "plus"} disabled={pending} aria-pressed={on}
        className="w-full sm:w-auto">
        {on ? "Following" : `Follow ${label}`}
      </Button>
      <p role="status" className="text-[14.5px] text-muted empty:hidden">
        {s.notOpen ? "Following opens soon. Nothing changed yet." : s.error ?? ""}
      </p>
    </form>
  );
}
