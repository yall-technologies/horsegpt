import { Badge, Icon } from "@core/ui";
import { factsAction } from "../actions/facts-action";
import { factLine, sourceWords } from "../domain/fact-words";
import { factsFor } from "../services/facts-reads";

const DONE: Record<string, string> = { pick: "Saved.", fix: "Fix request sent. Staff will check it.", link: "Linked.", unclaimed: "Page made and linked.", claim: "Claim sent. Staff will check your proof." };

// Horse page facts panel (W8, spec 6.6 and 6.7): suggestions with their source, locked fields with Ask for a fix,
// typed parents with possible matches or an unclaimed page, and Claim on an unclaimed page.
export async function HorseFacts({ animalId, canEdit, back, note }: { animalId: string; canEdit: boolean; back: string; note: { done?: string; error?: string } }) {
  const f = await factsFor(animalId, canEdit);
  const hid = <><input type="hidden" name="horse" value={animalId} /><input type="hidden" name="back" value={back} /></>;
  const open = f.waiting.length > 0 || f.locks.length > 0 || f.parents.some((p) => !p.linked) || f.unclaimed;
  if (!open && !note.done && !note.error) return null;
  return (
    <section id="facts" aria-label="Facts and sources" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 className="text-[18px]">Facts and sources</h2>
      {note.done && DONE[note.done] && <p role="status" className="notice">{DONE[note.done]}</p>}
      {note.error && <p role="alert" className="error-box">{note.error.slice(0, 200)}</p>}
      {f.unclaimed && (
        <form action={factsAction} className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3">
          {hid}<input type="hidden" name="tool" value="claim" />
          <p className="font-semibold">Nobody owns this page yet. Is this your horse?</p>
          <div className="grid gap-1"><label htmlFor="claim-proof">Papers or a photo that shows it&rsquo;s yours</label>
            <input id="claim-proof" name="proof" type="file" required accept="image/*,application/pdf" className="input min-h-12" /></div>
          <button type="submit" className="btn btn-primary min-h-12 justify-self-start">Claim this horse</button>
        </form>
      )}
      {f.waiting.length > 0 && (
        <ul aria-label="Waiting for you" className="grid gap-2">
          {f.waiting.map((w) => (
            <li key={w.id} className="grid gap-2 rounded-[12px] border border-line px-3 py-2">
              <span><span className="font-semibold">{f.labels[w.field] ?? w.field}:</span> {factLine(w.source, w.value, f.current(w.field), w.state)}</span>
              {canEdit && (
                <span className="flex flex-wrap gap-2">
                  {[["1", "Use this"], ["0", "Not this"]].map(([v, label]) => (
                    <form key={v} action={factsAction}>{hid}<input type="hidden" name="tool" value="pick" /><input type="hidden" name="fact" value={w.id} />
                      <input type="hidden" name="use" value={v} /><button type="submit" className={`btn min-h-11 ${v === "1" ? "btn-primary" : "btn-secondary"}`}>{label}</button></form>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {f.locks.map((l) => (
        <details key={l.field} className="rounded-[12px] border border-line px-3 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2"><Icon name="lock" size={16} /><span className="font-semibold">{f.labels[l.field] ?? l.field}</span>
            <Badge tone="teal">Locked</Badge><span className="text-[14px] text-muted">from {sourceWords(l.source).toLowerCase()}</span></summary>
          <form action={factsAction} className="grid gap-2 pb-2">
            {hid}<input type="hidden" name="tool" value="fix" /><input type="hidden" name="field" value={l.field} />
            <div className="grid gap-1"><label htmlFor={`fix-${l.field}`}>What it should be</label><input id={`fix-${l.field}`} name="value" required className="input min-h-12" /></div>
            <div className="grid gap-1"><label htmlFor={`fixn-${l.field}`}>Why (and what proves it)</label><textarea id={`fixn-${l.field}`} name="note" rows={2} required className="input" /></div>
            <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Ask for a fix</button>
          </form>
        </details>
      ))}
      {f.parents.filter((p) => !p.linked).map((p) => (
        <div key={p.side} className="grid gap-2 rounded-[12px] border border-line px-3 py-2">
          <p><span className="font-semibold capitalize">{p.side}:</span> {p.name} <span className="text-[14px] text-muted">(typed, not linked yet)</span></p>
          {canEdit && p.candidates.map((c) => (
            <form key={c.id} action={factsAction} className="flex flex-wrap items-center gap-2">
              {hid}<input type="hidden" name="tool" value="link" /><input type="hidden" name="side" value={p.side} /><input type="hidden" name="parent" value={c.id} />
              <span className="min-w-0 flex-1">Is this the {p.side}? <span className="font-semibold">{c.name}</span>{c.foal_year ? `, ${c.foal_year}` : ""}{c.unclaimed ? " (no owner yet)" : ""}</span>
              <button type="submit" className="btn btn-primary min-h-11">Yes, link</button>
            </form>
          ))}
          {canEdit && f.pagesOn && (
            <form action={factsAction}>{hid}<input type="hidden" name="tool" value="unclaimed" /><input type="hidden" name="side" value={p.side} />
              <button type="submit" className="btn btn-secondary min-h-11">{p.candidates.length ? "None of these: make a page" : "Make a page"} for {p.name}</button></form>
          )}
        </div>
      ))}
    </section>
  );
}
