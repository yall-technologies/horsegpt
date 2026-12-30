"use client";
import { startTransition, useActionState } from "react";
import { saveCogginsAction } from "@/app/(app)/health/coggins/actions";
import type { CogginsForm } from "@features/uploads-documents";
import { Button } from "@core/ui";
import { cx } from "@core/ui/cx";
import { SaidLines } from "@/components/care/said-lines";

// The member checks one Coggins paper and saves it. One of these is made for each paper (see coggins-scan.tsx).
// Once saved, the same paper can't be saved again unless something on it is changed, and what was saved stays on
// screen: a positive keeps its red warning.
/** positive: shown as a warning, for a positive or for a negative that another paper disagrees with. */
type Kept = { sent: string; horse: string; message: string; lines?: string[]; positive: boolean };
type State = { kept: Kept | null; error: string | null };
const FIELDS = ["horse", "filePath", "testDate", "expiresOn", "result", "accessionNo", "vetName", "lab"] as const;
const asSent = (v: (k: (typeof FIELDS)[number]) => string) => JSON.stringify(FIELDS.map(v));

async function saveOnce(before: State, data: FormData): Promise<State> {
  const r = await saveCogginsAction(null, data);
  if (!r?.ok) return { kept: before.kept, error: r?.message ?? null };
  const v = (k: (typeof FIELDS)[number]) => String(data.get(k) ?? "");
  return { kept: { sent: asSent(v), horse: v("horse"), message: r.message, lines: r.lines, positive: r.warn === true }, error: null };
}

export function CogginsCheck({ horse, filePath, form, onChange, onSaved }: {
  horse: string; filePath: string; form: CogginsForm; onChange: (f: CogginsForm) => void; onSaved: () => void;
}) {
  const [{ kept, error }, save, saving] = useActionState(async (before: State, data: FormData) => {
    const after = await saveOnce(before, data);
    if (!after.error) onSaved();
    return after;
  }, { kept: null, error: null });
  const set = (k: keyof CogginsForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...form, [k]: e.target.value });
  // A paper saved for one horse is never saved for another: that horse needs its own paper.
  const otherHorse = kept !== null && kept.horse !== horse;
  const unchanged = kept !== null && kept.sent === asSent((k) => (k === "horse" ? horse : k === "filePath" ? filePath : form[k]));
  const done = unchanged || otherHorse;

  // Sent from onSubmit, not the form's action: React empties a form after its action, which put the Result box
  // back to "Not shown" while the rest stayed filled in.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || done) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => save(data));
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label="Check the Coggins and save">
      <input type="hidden" name="horse" value={horse} />
      <input type="hidden" name="filePath" value={filePath} />
      {form.horseName && <p className="text-[15px] text-muted">Name on the paper: <b>{form.horseName}</b></p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor="cg-test">Test date (blood drawn)</label><input id="cg-test" name="testDate" type="date" className="input min-h-12" value={form.testDate} onChange={set("testDate")} required /></div>
        <div className="field"><label htmlFor="cg-exp">Good until</label><input id="cg-exp" name="expiresOn" type="date" className="input min-h-12" value={form.expiresOn} onChange={set("expiresOn")} />
          <p className="hint">Left empty, it is 12 months after the test.</p></div>
        <div className="field"><label htmlFor="cg-res">Result</label>
          <select id="cg-res" name="result" className="input min-h-12" value={form.result} onChange={set("result")}>
            <option value="">Not shown</option><option value="negative">Negative</option><option value="positive">Positive</option>
          </select></div>
        <div className="field"><label htmlFor="cg-acc">Accession or form number</label><input id="cg-acc" name="accessionNo" className="input min-h-12" value={form.accessionNo} onChange={set("accessionNo")} /></div>
        <div className="field"><label htmlFor="cg-vet">Vet</label><input id="cg-vet" name="vetName" className="input min-h-12" value={form.vetName} onChange={set("vetName")} /></div>
        <div className="field"><label htmlFor="cg-lab">Lab</label><input id="cg-lab" name="lab" className="input min-h-12" value={form.lab} onChange={set("lab")} /></div>
      </div>
      <Button type="submit" variant="primary" icon={done && !saving ? "check" : undefined} disabled={saving || done} aria-busy={saving}>
        {saving ? "Saving…" : done ? "Saved" : kept ? "Save again" : "Save Coggins"}</Button>
      {otherHorse && <p className="hint">This paper was saved for another horse. Scan or type this horse&apos;s own paper.</p>}
      {kept && !done && <p className="hint">Your change isn&apos;t saved yet. Saving again adds a second record; the first stays in the horse&apos;s history.</p>}
      {error && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-3 text-[16px] font-semibold">{error}</p>}
      {kept && <p role="status" className={cx("rounded-[12px] border px-3 py-3 text-[16px] font-semibold", kept.positive ? "border-[#E7B8B1] bg-error-soft" : "border-[#B9D8BF] bg-ok-soft")}><SaidLines said={kept} /></p>}
    </form>
  );
}
