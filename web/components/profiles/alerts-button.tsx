"use client";
import { useActionState } from "react";
import { setFollowAlerts, type AlertState } from "@/lib/data/follow-alerts";
import { Button } from "@core/ui";

/** For a page the member follows: be told when new results come in. */
export function AlertsButton({ profileId, on: start }: { profileId: string; on: boolean }) {
  const [s, action, pending] = useActionState<AlertState, FormData>(setFollowAlerts, { on: start });
  const on = s.on ?? start;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="profile" value={profileId} />
      <input type="hidden" name="on" value={on ? "0" : "1"} />
      <Button type="submit" variant="secondary" icon={on ? "check" : "bell"} disabled={pending} aria-pressed={on} className="w-full sm:w-auto">
        {on ? "Results alerts on" : "Tell me about new results"}
      </Button>
      <p role="status" className="text-[14.5px] text-muted empty:hidden">{s.error ?? ""}</p>
    </form>
  );
}
