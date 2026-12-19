import { Badge, EmptyState, buttonClass } from "@core/ui";
import { ownershipAction } from "../actions/ownership-action";
import type { Shares } from "../domain/ownership-types";

const pct = (n: number | null) => (n == null ? "Joint" : `${Number(n).toFixed(Number(n) % 1 ? 2 : 0)}%`);

// Shares screen S10 on the one ownership table (behind the switch): today's owners, real shares through companies,
// the waiting change with Yes and No for each person who signs, and a change form whose rows must add up to 100%.
export function OwnershipView({ horse, short, back, s, note }: { horse: string; short: string; back: string; s: Shares; note: { sent?: string; error?: string } }) {
  const iOwn = s.owners.some((o) => o.mine);
  const hid = <><input type="hidden" name="horse" value={horse} /><input type="hidden" name="back" value={back} /></>;
  return (
    <div className="grid gap-4">
      {note.sent && <p role="status" className="notice">Sent. Shares change when everyone named says yes.</p>}
      {note.error && <p role="alert" className="error-box">{note.error.slice(0, 200)}</p>}
      <section aria-label="Owners" className="grid gap-2">
        <h2 className="text-[18px]">Owners of {short}</h2>
        {s.owners.length === 0 ? <EmptyState icon="profiles" title="No owners on file" body="Add the owners below." /> : (
          <ul className="grid divide-y divide-line rounded-[16px] border border-line bg-card">
            {s.owners.map((o, i) => (
              <li key={`${o.id ?? o.name}-${i}`} className="flex min-h-14 items-center gap-3 px-4">
                <span className="min-w-0 flex-1 truncate font-semibold">{o.name ?? "Private owner"}{o.kind !== "member" && <span className="ml-2 text-[13.5px] font-normal text-muted">{o.kind === "page" ? "Company or page" : o.kind === "group" ? "Group" : "Not on HorseGPT"}</span>}</span>
                {o.managing && <Badge tone="teal">Managing</Badge>}
                <span className="num font-semibold">{pct(o.percent)}</span>
              </li>
            ))}
          </ul>
        )}
        {s.real.some((r) => r.through) && (
          <details className="rounded-[14px] border border-line bg-card px-4 py-2">
            <summary className="min-h-11 cursor-pointer content-center font-semibold">Real shares through companies</summary>
            <ul className="grid gap-1 pb-2">{s.real.map((r, i) => <li key={i} className="flex justify-between gap-3"><span>{r.name ?? "Private owner"}</span><span className="num">{pct(r.percent)}</span></li>)}</ul>
          </details>
        )}
      </section>
      {s.waiting && (
        <section aria-label="Waiting change" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 className="text-[18px]">Waiting for answers</h2>
          {s.waiting.note && <p>{s.waiting.note}</p>}
          <ul className="grid gap-1">{s.waiting.lines.map((l, i) => <li key={i}>{l.name ?? "Owner"} · <span className="num">{pct(l.joint ? null : l.percent ?? null)}</span></li>)}</ul>
          <p className="text-[14.5px]"><span className="num">{s.waiting.signed}</span> of <span className="num">{s.waiting.signers}</span> said yes.</p>
          {!s.waiting.i_signed && (
            <div className="flex flex-wrap gap-2">
              {(["1", "0"] as const).map((y) => (
                <form key={y} action={ownershipAction}>{hid}<input type="hidden" name="tool" value="sign" /><input type="hidden" name="change" value={s.waiting!.id} />
                  <input type="hidden" name="yes" value={y} />
                  <button type="submit" className={buttonClass(y === "1" ? "primary" : "secondary", "md")}>{y === "1" ? "Yes, change shares" : "No"}</button>
                </form>
              ))}
            </div>
          )}
        </section>
      )}
      {iOwn && !s.waiting && (
        <form action={ownershipAction} aria-label="Change shares" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          {hid}<input type="hidden" name="tool" value="request" />
          <h2 className="text-[18px]">Change shares</h2>
          {s.owners.map((o, i) => (
            <div key={i} className="flex items-end gap-2">
              <input type="hidden" name="kind" value={o.kind} /><input type="hidden" name="id" value={o.id ?? ""} /><input type="hidden" name="name" value={o.kind === "person" ? o.name ?? "" : ""} />
              <label className="grid flex-1 gap-1 font-semibold">{o.name ?? "Owner"}
                <input name="percent" inputMode="decimal" defaultValue={o.percent ?? ""} aria-label={`${o.name ?? "Owner"} percent`} className="input min-h-12 font-normal" />
              </label>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem]">
            <label className="grid gap-1 font-semibold">Add an owner<input name="add_who" placeholder="@handle, page web name, or a person's name" className="input min-h-12 font-normal" /></label>
            <label className="grid gap-1 font-semibold">Percent<input name="add_percent" inputMode="decimal" className="input min-h-12 font-normal" /></label>
          </div>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="joint" className="h-6 w-6" />Joint owners, no split</label>
          <label className="grid gap-1 font-semibold">Note (optional)<input name="note" maxLength={500} className="input min-h-12 font-normal" /></label>
          <p className="text-[14.5px] text-muted">Shares add up to 100%. Everyone named says yes before anything changes.</p>
          <button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Send change</button>
        </form>
      )}
    </div>
  );
}
