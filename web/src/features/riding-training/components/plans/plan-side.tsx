import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { deletePlanAction } from "../../actions/delete-plan";
import { planActiveAction } from "../../actions/plan-active";
import { PlanCalendarButton } from "../ride/plan-actions";
import { SharePlan } from "./share-form";

/** What the owner of a plan can do with it. */
export function PlanSide({ plan, onCalendar }: { plan: { id: string; weeks: number; active: boolean; is_public: boolean; about: string | null }; onCalendar: number }) {
  return (
    <>
      <Card className="grid gap-2">
        <h2>Calendar</h2>
        <p className="text-[15px] text-muted">Adds each exercise as a weekly entry on your calendar for the {plan.weeks} weeks of the plan.</p>
        <PlanCalendarButton planId={plan.id} already={onCalendar} />
      </Card>
      <Card className="grid gap-3">
        <h2>Share</h2>
        <SharePlan planId={plan.id} shared={plan.is_public} about={plan.about} />
      </Card>
      <Card className="grid gap-3">
        <h2>Plan</h2>
        <form action={planActiveAction}>
          <input type="hidden" name="id" value={plan.id} /><input type="hidden" name="active" value={plan.active ? "0" : "1"} />
          <button type="submit" className="btn btn-secondary min-h-12">{plan.active ? "Pause this plan" : "Start this plan again"}</button>
        </form>
        <form action={deletePlanAction}>
          <input type="hidden" name="id" value={plan.id} />
          <ConfirmButton label="Delete plan" confirmLabel="Tap again to delete" className="btn btn-danger min-h-12" />
        </form>
        <p className="text-[14px] text-muted">Deleting the plan keeps the sessions you already logged.</p>
      </Card>
    </>
  );
}
