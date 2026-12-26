"use client";
import { useActionState } from "react";
import type { FormResult } from "../../data/action-shared";
import { logPlanItemAction } from "../../actions/log-plan-item";
import { planCalendarAction } from "../../actions/plan-calendar";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";

const NO_SIGNAL: FormResult = { ok: false, message: "No signal. Nothing was saved: try again." };

export function PlanCalendarButton({ planId, already }: { planId: string; already: number }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, fd) => { try { return await planCalendarAction(p, fd); } catch { return NO_SIGNAL; } }, null);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={planId} />
      {already > 0 && !result && <p className="text-[15px] text-muted">{already} weekly {already === 1 ? "session is" : "sessions are"} already on your calendar.</p>}
      <div><Button type="submit" variant={already ? "secondary" : "primary"} icon="calendar" disabled={pending || Boolean(result?.ok)}>{pending ? "Adding…" : already ? "Add to calendar again" : "Put on my calendar"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

export function LogPlanItem({ planId, item, date, label }: { planId: string; item: number; date: string; label: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, fd) => { try { return await logPlanItemAction(p, fd); } catch { return NO_SIGNAL; } }, null);
  if (result?.ok) return <p role="status" className="text-[15px] font-semibold text-ok">Logged</p>;
  return (
    <form action={action} className="grid gap-1">
      <input type="hidden" name="id" value={planId} />
      <input type="hidden" name="item" value={item} />
      <input type="hidden" name="date" value={date} />
      <Button type="submit" size="sm" variant="secondary" icon="check" disabled={pending}>{pending ? "Logging…" : <>Log it<span className="sr-only">: {label}</span></>}</Button>
      {result && <FormNote result={result} />}
    </form>
  );
}
