import Link from "next/link";
import { Field as Box, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dueWords, shortDate } from "@/lib/care-dates";
import { facts } from "@core/forms/show";
import { SureForm } from "@core/ui/sure-form";
import { finishJob } from "../actions/finish-job";
import { removeHayRow } from "../actions/remove";
import { JOB_KIND } from "../config/limits";
import type { Job } from "../services/rows";
import { MoreBox } from "@core/ui/more-box";

const kindOf = (j: Job) => JOB_KIND[j.kind as keyof typeof JOB_KIND] ?? "Job";
export function JobList({ jobs, today, mayEdit, fieldNames }: { jobs: Job[]; today: string; mayEdit: (j: Job) => boolean; fieldNames?: Map<string, string> }) {
  return (
    <ul className="grid gap-3">
      {jobs.map((j) => (
        <li key={j.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
          <p className="font-semibold long-text">{j.title === kindOf(j) ? j.title : `${kindOf(j)}: ${j.title}`}</p>
          <p className="text-[15px] text-muted">{j.done_on ? `Done ${shortDate(j.done_on, today)}` : j.planned_on ? `Planned, ${dueWords(j.planned_on, today)}` : "Planned"}
            {fieldNames?.get(j.field_id) && <> · <Link href={`/hay/fields/${j.field_id}`} className="underline">{fieldNames.get(j.field_id)}</Link></>}</p>
          {facts(j.product, j.amount !== null && `${j.amount} ${j.unit ?? ""}`.trim(), j.rate, j.label_number && `Label ${j.label_number}`, j.who_did_it) && (
            <p className="text-[15px] long-text">{facts(j.product, j.amount !== null && `${j.amount} ${j.unit ?? ""}`.trim(), j.rate, j.label_number && `Label ${j.label_number}`, j.who_did_it)}</p>)}
          {j.keep_off_until && <p className="text-[15px]">Keep animals off until {shortDate(j.keep_off_until, today)}.</p>}
          {j.hay_wait_until && <p className="text-[15px]">Don&apos;t cut for hay until {shortDate(j.hay_wait_until, today)}.</p>}
          {j.notes && <p className="text-[15px] long-text">{j.notes}</p>}
          {!j.done_on && mayEdit(j) && (
            <MoreBox title="Mark done">
              <ActionForm action={finishJob} submit="Done" hidden={{ id: j.id }}>
                <Box label="Day" htmlFor={`on-${j.id}`}><TextInput id={`on-${j.id}`} type="date" name="on" defaultValue={today} /></Box>
                <Box label="Keep animals off until" htmlFor={`off-${j.id}`} hint="From the product label, if it has one."><TextInput id={`off-${j.id}`} type="date" name="keep_off_until" defaultValue={j.keep_off_until ?? ""} /></Box>
                <Box label="Don't cut for hay until" htmlFor={`wait-${j.id}`}><TextInput id={`wait-${j.id}`} type="date" name="hay_wait_until" defaultValue={j.hay_wait_until ?? ""} /></Box>
              </ActionForm>
            </MoreBox>
          )}
          {mayEdit(j) && <SureForm action={removeHayRow} hidden={{ id: j.id, what: "job" }} label="Remove" sure="Tap again to remove" />}
        </li>
      ))}
    </ul>
  );
}
