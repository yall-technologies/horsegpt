"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { followHorse, type FollowState } from "../actions/follow-horse";

export function FollowHorseButton({ animalId, name, following }: { animalId: string; name: string; following: boolean }) {
  const [s, action, pending] = useActionState<FollowState, FormData>(followHorse, { following });
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="animal" value={animalId} />
      <input type="hidden" name="follow" value={s.following ? "0" : "1"} />
      <Button type="submit" variant="secondary" icon={s.following ? "check" : "plus"} disabled={pending} aria-pressed={s.following}>{s.following ? "Following" : `Follow ${name}`}</Button>
      {s.error && <p role="alert" className="text-[15px] font-semibold text-error">{s.error}</p>}
    </form>
  );
}
