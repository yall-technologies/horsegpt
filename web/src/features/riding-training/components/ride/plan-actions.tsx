"use client";
import { planCalendarAction } from "../../actions/plan-calendar";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { useRideAction } from "../plans/use-ride-action";

export function PlanCalendarButton({ planId, already }: { planId: string; already: number }) {
  const [result, action, pending] = useRideAction(planCalendarAction);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={planId} />
      {already > 0 && !result && <p className="text-[15px] text-muted">{already} weekly {already === 1 ? "session is" : "sessions are"} already on your calendar.</p>}
      <div><Button type="submit" variant={already ? "secondary" : "primary"} icon="calendar" disabled={pending || Boolean(result?.ok)}>{pending ? "Adding…" : already ? "Add to calendar again" : "Put on my calendar"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
