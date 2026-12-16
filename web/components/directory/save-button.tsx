"use client";
import { useActionState } from "react";
import { savePro, type DirState } from "@/app/(app)/directory/actions";
import { Button } from "@/components/ui";

// "Save to my pros": adds the business to the member's own private list (Vets, farriers and other pros).
export function SaveProButton({ profileId, name, saved }: { profileId: string; name: string; saved: boolean }) {
  const [s, run, pending] = useActionState<DirState, FormData>(savePro, {});
  const done = saved || Boolean(s.done);
  return (
    <form action={run} className="contents">
      <input type="hidden" name="profile" value={profileId} />
      <Button type="submit" size="sm" variant="secondary" icon={done ? "check" : "plus"} disabled={pending || done} aria-label={done ? `${name} is saved to your pros` : `Save ${name} to my pros`}>
        {done ? "Saved to my pros" : pending ? "Saving…" : "Save to my pros"}
      </Button>
      {s.error && <span role="alert" className="basis-full text-[14.5px] text-error">{s.error}</span>}
    </form>
  );
}
