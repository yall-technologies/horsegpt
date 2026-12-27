import { Field, Select } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box } from "@core/forms/show";
import { saveSetup } from "../actions/save-setup";
import { STATES, WEEK_DAY, WORK_KIND } from "../config/limits";
import type { Setup } from "../services/rows";
import { Options } from "./bits";

export function SetupForm({ barnId, setup }: { barnId: string | null; setup?: Setup }) {
  return (
    <ActionForm action={saveSetup} submit="Save" hidden={{ ...(setup ? { id: setup.id } : {}), ...(barnId ? { barn_id: barnId } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="State the work is done in" htmlFor="setup-state"><Select id="setup-state" name="work_state" required defaultValue={box(setup?.work_state)}><option value="">Pick a state</option><Options list={STATES} /></Select></Field>
        <Field label="Work week starts on" htmlFor="setup-week"><Select id="setup-week" name="week_starts" defaultValue={String(setup?.week_starts ?? 0)}><Options list={WEEK_DAY} /></Select></Field>
      </div>
      <Field label="Kind of work" htmlFor="setup-kind" hint="Many states have a different overtime rule for farm work. Boarding, lessons and shows may not count as farm work. If you aren't sure, ask a lawyer or your state's labor office."><Select id="setup-kind" name="work_kind" required defaultValue={box(setup?.work_kind)} aria-describedby="setup-kind-hint"><option value="">Pick one</option><Options list={WORK_KIND} /></Select></Field>
    </ActionForm>
  );
}
