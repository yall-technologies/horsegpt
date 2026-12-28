import { Field, TextArea, TextInput } from "@/components/care/fields";
import type { SourceRow } from "../../data/admin-video";
import { saveSourceAction } from "../../actions/admin-source-save";
import { ReasonForm } from "./reason-form";
import { Check } from "./parts";

const CENTS = 100;
const USES_SETTING = "Leave empty to use the app's setting.";

/** Adds an event's video, or changes one. */
export function SourceForm({ source: s }: { source?: SourceRow }) {
  const id = s?.id ?? "new-source";
  return (
    <ReasonForm action={saveSourceAction} hidden={s ? { id: s.id } : undefined} done="The event video is saved." buttons={[{ label: s ? "Save" : "Add the event video" }]}>
      <Field label="Event name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="event_name" defaultValue={s?.event_name} required maxLength={160} /></Field>
      <Field label="Video address" htmlFor={`${id}-url`} hint="Starts with https://."><TextInput id={`${id}-url`} name="stream_url" type="url" defaultValue={s?.stream_url} required maxLength={1000} /></Field>
      <Field label="Association (optional)" htmlFor={`${id}-assoc`}><TextInput id={`${id}-assoc`} name="association" defaultValue={s?.association ?? ""} maxLength={80} /></Field>
      <Field label="Filming rule (optional)" htmlFor={`${id}-rule`}><TextArea id={`${id}-rule`} name="filming_rule" defaultValue={s?.filming_rule ?? ""} maxLength={1000} /></Field>
      <Field label="Proof of the event's permission" htmlFor={`${id}-proof`} hint="Needed before it can be turned on. Who said yes, when, and where it is kept.">
        <TextArea id={`${id}-proof`} name="permission_proof" defaultValue={s?.permission_proof ?? ""} maxLength={2000} />
      </Field>
      <Field label="Fee to claim a clip, in dollars" htmlFor={`${id}-fee`} hint={`${USES_SETTING} Money is off: a clip with a fee can't be claimed yet.`}>
        <TextInput id={`${id}-fee`} name="claim_fee" type="number" min={0} step={0.01} defaultValue={s?.claim_fee_cents == null ? undefined : s.claim_fee_cents / CENTS} />
      </Field>
      <Field label="Our part of ads, percent" htmlFor={`${id}-ad`} hint={`${USES_SETTING} Money is off: no ad money moves yet.`}>
        <TextInput id={`${id}-ad`} name="ad_fee_percent" type="number" min={6} max={10} defaultValue={s?.ad_fee_percent ?? undefined} />
      </Field>
      <Field label="The rider's part of the rest, percent" htmlFor={`${id}-share`} hint={`${USES_SETTING} Money is off: no ad money moves yet.`}>
        <TextInput id={`${id}-share`} name="ad_member_percent" type="number" min={0} max={100} defaultValue={s?.ad_member_percent ?? undefined} />
      </Field>
      <Check label="Turned on" name="enabled" defaultChecked={s?.enabled} />
    </ReasonForm>
  );
}
