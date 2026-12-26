import { saveVisit } from "../actions/save-visit";
import type { Client, Term, Visit } from "../domain/types";
import { today } from "../domain/words";
import { BizForm } from "./biz-form";
import { AreaField, PhotoField, PickField, TextField, TickField } from "./fields";

const [NAME_MAX, ANSWER_MAX] = [80, 1000];
/** A visit written up with the boxes this kind of work needs. */
export function VisitForm({ page, client, kind, v }: { page: string; client: Client; kind: Term; v?: Visit }) {
  return (
    <BizForm action={saveVisit} submit={v ? "Save changes" : "Save the visit"} hidden={{ page, client: client.id, kind: kind.key, id: v?.id }} after={v ? "keep" : "clear"}>
      <div className="grid gap-3 sm:grid-cols-2">
        {client.named.length > 0 && <PickField label="Horse" name="animal" options={client.named.map((h) => [h.id, h.name] as const)} any="Not on the list" defaultValue={v?.animal_id ?? ""} />}
        <TextField label={client.named.length ? "Or write the name" : "Horse"} name="horse_name" optional={client.named.length > 0} maxLength={NAME_MAX} defaultValue={v && !v.animal_id ? v.horse_name : ""} />
        <TextField label="Day" name="visit_on" type="date" required defaultValue={v?.visit_on ?? today()} /><TextField label="Next visit" optional name="next_on" type="date" defaultValue={v?.next_on ?? ""} />
      </div>
      <p className="text-[15px] text-muted">Fill in what you need and skip the rest.</p>
      <div className="grid grid-cols-2 gap-3">{kind.fields.map((q) => <AreaField key={q} label={q} name={`q_${q}`} rows={2} maxLength={ANSWER_MAX} defaultValue={v?.answers[q] ?? ""} />)}</div>
      {v?.photos.map((p) => <input key={p} type="hidden" name="kept_photos" value={p} />)}
      <PhotoField label={v?.photos.length ? "Add photos" : "Photos"} />
      {client.member && <TickField name="share" label={`Share it with ${client.name}`} hint="They can add it to their horse's own records." defaultChecked={v ? v.shared_at !== null : false} />}
    </BizForm>
  );
}
