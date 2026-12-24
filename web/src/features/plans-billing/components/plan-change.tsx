"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { sendPlanChange } from "../services/send-plan-change";
import type { PlanAction, PlanChange as Change } from "../domain/plan-change";
import { BreakForm } from "./break-form";
import { CancelForm } from "./cancel-form";

const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "the end of the time you paid for");

/** Take a break, cancel with a reason, or undo either. The person who pays sees it above the plan list. */
export function PlanChange({ now }: { now: Change }) {
  const router = useRouter();
  const [open, setOpen] = useState<"break" | "cancel" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const send = (a: PlanAction) => start(async () => {
    const e = await sendPlanChange(a).catch(() => "Your plan was not changed. Check your signal and try again.");
    setErr(e);
    if (!e) { setOpen(null); router.refresh(); }
  });

  return (
    <section aria-labelledby="plan-change-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="plan-change-h" className="text-[19px]">{now.cancelling ? `${now.plan_name} ends ${day(now.ends_at)}` : now.on_break ? `${now.plan_name} is on a break` : now.pause_until ? `Your break starts ${day(now.pause_from)}` : "Need a break?"}</h2>
      {err && <p role="alert" className="error-box">{err}</p>}
      {now.cancelling ? (
        <>
          <p>You keep {now.plan_name} until then and won&rsquo;t be charged again. After that you&rsquo;re on Free, with everything you saved.</p>
          <Button variant="primary" disabled={busy} onClick={() => send({ action: "keep" })} className="sm:justify-self-start">Keep my plan</Button>
        </>
      ) : now.pause_until ? (
        <>
          <p>{now.on_break ? "You're on Free and nothing is being charged." : `You keep ${now.plan_name} until then. Nothing is charged during the break.`} {now.plan_name} and its normal bill come back {day(now.pause_until)}.</p>
          <Button variant="primary" disabled={busy} onClick={() => send({ action: "end_break" })} className="sm:justify-self-start">{now.on_break ? "Come back at the next billing date" : "Call off the break"}</Button>
        </>
      ) : (
        <>
          <p>{now.break_months.length > 0 ? `Pause ${now.plan_name} and pay nothing for a while, or cancel it. Your horses and records stay either way.` : `You can cancel ${now.plan_name} any time. Your horses and records stay.`}</p>
          {open === null && (
            <div className="flex flex-wrap gap-2">
              {now.break_months.length > 0 && <Button variant="secondary" onClick={() => setOpen("break")}>Take a break</Button>}
              <Button variant="secondary" onClick={() => setOpen("cancel")}>Cancel plan</Button>
            </div>
          )}
          {open === "break" && <BreakForm now={now} starts={day(now.ends_at)} busy={busy} onSend={send} onClose={() => setOpen(null)} />}
          {open === "cancel" && <CancelForm now={now} ends={day(now.ends_at)} busy={busy} onSend={send} onClose={() => setOpen(null)} />}
        </>
      )}
    </section>
  );
}
