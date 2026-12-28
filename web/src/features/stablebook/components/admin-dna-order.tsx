import Link from "next/link";
import { ReasonForm } from "@features/admin-support";
import { fmtDay, ymdIn } from "@/lib/care-dates";
import { adminDna } from "../actions/admin-dna";
import { FIELD } from "../config/limits";
import { RESULTS, STAGE_WORDS, dollars, resultWords, stageOf, type DnaOrder } from "../domain/dna-order";

/** One test, with only the steps that are open for it now. */
export function AdminDnaOrder({ order: o, horse, lab, tz }: { order: DnaOrder; horse: string; lab: string; tz: string }) {
  const stage = stageOf(o);
  const id = (k: string) => `${k}-${o.id}`;
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="admin-dna-order">
      <p className="long-text"><Link href={`/horses/a-${o.animal_id}`} className="font-semibold underline">{horse}</Link></p>
      <p><span className="font-semibold">{STAGE_WORDS[stage]}</span>. <span className="long-text">{lab}, {dollars(o.price_cents)}</span>. Asked on <span>{fmtDay(ymdIn(o.created_at, tz))}</span></p>
      <p className="long-text"><span className="font-semibold">Sire: </span>{o.sire}. <span className="font-semibold">Dam: </span>{o.dam}</p>
      {o.lab_number && <p className="long-text"><span className="font-semibold">Lab number: </span>{o.lab_number}</p>}
      {o.note && <p className="long-text"><span className="font-semibold">Note to the member: </span>{o.note}</p>}
      {o.result && <p>{resultWords(o.result)}</p>}
      {stage === "asked" && (
        <ReasonForm key={id("arranged")} action={adminDna} hidden={{ order: o.id }} buttons={[{ value: "arranged", label: "Ready for the sample", variant: "primary" }]}>
          <div className="field"><label htmlFor={id("number")}>Lab number</label><input id={id("number")} name="lab_number" maxLength={FIELD.labNumber} className="input min-h-12" /></div>
          <div className="field"><label htmlFor={id("note")}>Note to the member</label><textarea id={id("note")} name="note" rows={2} maxLength={FIELD.staffNote} className="input" /></div>
        </ReasonForm>
      )}
      {stage !== "asked" && stage !== "stopped" && (
        <ReasonForm key={id(`result-${o.result}`)} action={adminDna} hidden={{ order: o.id }} buttons={[{ value: "result", label: "Save the result", variant: "primary" }]}>
          <div className="field"><label htmlFor={id("result")}>What the lab found</label>
            <select id={id("result")} name="result" required defaultValue={o.result ?? ""} className="input min-h-12"><option value="" disabled>Pick one</option>{RESULTS.map(([k, w]) => <option key={k} value={k}>{w}</option>)}</select></div>
          <div className="field"><label htmlFor={id("note")}>Note to the member</label><textarea id={id("note")} name="note" rows={2} maxLength={FIELD.staffNote} className="input" /></div>
        </ReasonForm>
      )}
      {stage !== "stopped" && (
        <details><summary className="flex min-h-12 cursor-pointer items-center font-semibold underline">Stop this test</summary>
          <ReasonForm key={id("stop")} action={adminDna} hidden={{ order: o.id }} buttons={[{ value: "stop", label: "Stop the test", variant: "secondary", confirm: "Tap again to stop it" }]} /></details>
      )}
    </li>
  );
}
