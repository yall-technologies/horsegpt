import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { SureForm } from "@core/ui/sure-form";
import { markRun } from "../actions/mark-run";
import { startRun } from "../actions/start-run";
import { PAID_HOW } from "../config/limits";
import type { Run } from "../services/rows";
import { Options } from "./bits";
import { TapForm } from "./tap-form";

export function StartForm({ barnId, from, today }: { barnId: string | null; from: string; today: string }) {
  return (
    <ActionForm action={startRun} submit="Work out the pay" hidden={barnId ? { barn_id: barnId } : {}} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day" htmlFor="run-from"><TextInput id="run-from" type="date" name="from_on" required defaultValue={from} /></Field>
        <Field label="Last day" htmlFor="run-through"><TextInput id="run-through" type="date" name="through_on" required defaultValue={today} /></Field>
      </div>
      <p className="text-[15px] text-muted">Unpaid work from before the first day is added too, so nothing gets missed.</p>
    </ActionForm>
  );
}
/** What can be done with an open pay run at the step it is at. */
export function RunSteps({ run, today }: { run: Run; today: string }) {
  if (run.status === "draft") return (
    <div className="flex flex-wrap items-start gap-3">
      <TapForm action={markRun} hidden={{ id: run.id, to: "approved" }} label="Approve this pay run" variant="primary" />
      <TapForm action={markRun} hidden={{ id: run.id, to: "refresh" }} label="Work it out again" />
      <SureForm action={markRun} hidden={{ id: run.id, to: "delete" }} label="Delete this pay run" sure="Tap again to delete it" />
    </div>
  );
  return (
    <div className="grid gap-4">
      <ActionForm action={markRun} submit="Mark it paid" hidden={{ id: run.id, to: "paid" }} className="gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day you paid" htmlFor="run-paid"><TextInput id="run-paid" type="date" name="paid_on" required defaultValue={today} /></Field>
          <Field label="How you paid" htmlFor="run-how"><Select id="run-how" name="paid_how" defaultValue="check"><Options list={PAID_HOW} /></Select></Field>
        </div>
      </ActionForm>
      <TapForm action={markRun} hidden={{ id: run.id, to: "draft" }} label="Open it again to change it" />
    </div>
  );
}
