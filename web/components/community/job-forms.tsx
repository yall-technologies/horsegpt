"use client";
import { useOptimistic, useState, useTransition } from "react";
import { applyAction, createJobAction, saveJobAction, updateJobAction } from "@/app/(app)/community/actions";
import { DISCIPLINES, JOB_KINDS } from "@/lib/community";
import { buttonClass, Icon } from "@/components/ui";
import { ActionForm, Check, Select, StateSelect, Submit, TextArea, TextInput } from "./bits";

type Page = { id: string; name: string };
type Existing = {
  id: string; kind: string; role: string; discipline: string | null; city: string | null; state: string | null; pay_text: string | null;
  housing: boolean; start_on: string | null; details: string | null; profile_id: string | null;
};

export function JobForm({ pages, existing }: { pages: Page[]; existing?: Existing }) {
  return (
    <ActionForm action={existing ? updateJobAction : createJobAction} className="max-w-2xl" label={existing ? "Edit post" : "New post"}>
      {existing && <input type="hidden" name="id" value={existing.id} />}
      <Select name="kind" label="What kind of post?" options={JOB_KINDS} defaultValue={existing?.kind ?? "job"} />
      <TextInput name="role" label="Role" required maxLength={120} defaultValue={existing?.role} placeholder="Barn manager, groom, working student…" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select name="discipline" label="Discipline" options={DISCIPLINES.map((d) => [d, d] as const)} any="Any or not sure" defaultValue={existing?.discipline} />
        <TextInput name="pay_text" label="Pay" maxLength={120} defaultValue={existing?.pay_text ?? ""} placeholder="$15 an hour, or lessons and board" />
        <TextInput name="city" label="Town or city" maxLength={80} defaultValue={existing?.city ?? ""} />
        <StateSelect defaultValue={existing?.state} />
        <TextInput name="start_on" label="Start date (optional)" type="date" defaultValue={existing?.start_on ?? ""} />
        {pages.length > 0 && <Select name="page" label="Post as (optional)" options={pages.map((p) => [p.id, p.name] as const)} any="Just me" defaultValue={existing?.profile_id} />}
      </div>
      <Check name="housing" label="Housing is included" defaultChecked={existing?.housing} />
      <TextArea name="details" label="Details" hint="Hours, duties, how many horses, what experience you want." defaultValue={existing?.details ?? ""} maxLength={3000} rows={5} />
      <Submit pendingText={existing ? "Saving…" : "Posting…"}>{existing ? "Save changes" : "Post it"}</Submit>
    </ActionForm>
  );
}

/** Save / Saved toggle. Changes at once; goes back if the save fails. */
export function SaveJobButton({ id, saved, compact }: { id: string; saved: boolean; compact?: boolean }) {
  const [on, setOn] = useOptimistic(saved);
  const [, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-grid gap-1">
      <button type="button" aria-pressed={on} className={buttonClass(on ? "primary" : "secondary", "sm", compact ? "px-3" : undefined)}
        onClick={() => start(async () => {
          setErr(null);
          setOn(!on);
          const r = await saveJobAction(id, !on);
          if (!r.ok) setErr(r.error);
        })}>
        <Icon name="heart" size={18} />{on ? "Saved" : "Save"}
      </button>
      {err && <span role="alert" className="text-[14px] font-semibold text-error">{err}</span>}
    </span>
  );
}

export function ApplyForm({ id, sent }: { id: string; sent: string | null }) {
  return (
    <ActionForm action={applyAction} label="Reply to this post">
      <input type="hidden" name="id" value={id} />
      {sent && <p className="rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]"><span className="font-semibold">You replied:</span> {sent}</p>}
      <TextArea name="note" label={sent ? "Change your note" : "Your note to the poster"} hint="Your experience, when you can start, and anything they asked for." maxLength={1500} rows={4} required defaultValue={sent ?? ""} />
      <Submit pendingText="Sending…">{sent ? "Send again" : "Send reply"}</Submit>
    </ActionForm>
  );
}
