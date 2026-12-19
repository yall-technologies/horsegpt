"use client";
import { useActionState, useState } from "react";
import { proposeChange, type ChangeState } from "@features/social-feed";
import { pct } from "@features/social-feed";
import { Button, ButtonLink, Card } from "@core/ui";

export type OwnerNow = { id: string; name: string; share: number };

// Owner change card (R5, R6, R31): the before and after shares in one table. Shares move only when the new owner
// says yes, and every owner whose share changes approves. Used from chat (prefilled) and from the People tab.
export function OwnerChangeForm({ owners, what, pageKind, page, back, preset, today }: {
  owners: OwnerNow[]; what: string; pageKind: "animal" | "profile"; page: string; back: string; today: string;
  preset?: { newWho: string; newPct: number; fromId: string | null };
}) {
  const [s, action, pending] = useActionState<ChangeState, FormData>(proposeChange, {});
  const [editing, setEditing] = useState(!preset);
  const [after, setAfter] = useState<Record<string, string>>(() => Object.fromEntries(owners.map((o) => [
    o.id, String(preset && preset.fromId === o.id ? Math.max(0, o.share - preset.newPct) : o.share),
  ])));
  const [newWho, setNewWho] = useState(preset?.newWho ?? "");
  const [newPct, setNewPct] = useState(preset ? String(preset.newPct) : "");
  const n = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
  const totalNow = owners.reduce((t, o) => t + o.share, 0);
  const totalAfter = owners.reduce((t, o) => t + n(after[o.id] ?? "0"), 0) + (newWho.trim() ? n(newPct) : 0);
  const ok = Math.abs(totalAfter - 100) < 0.001;
  const buyer = newWho.trim() || "the new owner";

  return (
    <Card className="grid gap-4">
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="page_kind" value={pageKind} />
        <input type="hidden" name="page" value={page} />
        <input type="hidden" name="back" value={back} />
        <input type="hidden" name="kind" value="share_sale" />
        {owners.map((o) => <input key={o.id} type="hidden" name="line" value={o.id} />)}
        <h2 className="text-[18px]">Owner change for {what}</h2>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[15px]">
            <caption className="sr-only">Owner shares now and after the change</caption>
            <thead>
              <tr className="border-b border-line text-left text-[13px] text-muted">
                <th scope="col" className="py-2 pr-2 font-semibold">Owner</th>
                <th scope="col" className="py-2 px-2 text-right font-semibold">Now</th>
                <th scope="col" className="py-2 pl-2 text-right font-semibold">After</th>
              </tr>
            </thead>
            <tbody>
              {owners.map((o) => (
                <tr key={o.id} className="border-b border-line">
                  <th scope="row" className="py-2 pr-2 text-left font-normal long-text">{o.name}</th>
                  <td className="px-2 text-right tabular-nums">{pct(o.share)}</td>
                  <td className="pl-2 text-right tabular-nums">
                    {editing ? (
                      <input name={`after_${o.id}`} value={after[o.id]} onChange={(e) => setAfter({ ...after, [o.id]: e.target.value })}
                        inputMode="decimal" aria-label={`${o.name} after, percent`} className="input min-h-12 w-24 text-right tabular-nums" />
                    ) : (
                      <><input type="hidden" name={`after_${o.id}`} value={after[o.id]} />{pct(n((after[o.id] ?? "")))}</>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="border-b border-line">
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  {editing ? (
                    <input name="new_who" value={newWho} onChange={(e) => setNewWho(e.target.value)} maxLength={120}
                      aria-label="New owner: name or email" placeholder="New owner: name or email" className="input min-h-12" />
                  ) : (
                    <><input type="hidden" name="new_who" value={newWho} /><span className="long-text">{newWho}</span> <span className="text-muted">(new)</span></>
                  )}
                </th>
                <td className="px-2 text-right tabular-nums">0%</td>
                <td className="pl-2 text-right tabular-nums">
                  {editing ? (
                    <input name="new_pct" value={newPct} onChange={(e) => setNewPct(e.target.value)} inputMode="decimal"
                      aria-label="New owner after, percent" className="input min-h-12 w-24 text-right tabular-nums" />
                  ) : (
                    <><input type="hidden" name="new_pct" value={newPct} />{pct(n(newPct))}</>
                  )}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <th scope="row" className="py-2 pr-2 text-left">Total</th>
                <td className="px-2 text-right tabular-nums">{pct(totalNow)}</td>
                <td className={`pl-2 text-right tabular-nums ${ok ? "" : "text-error"}`}>{pct(Math.round(totalAfter * 100) / 100)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {!ok && <p role="status" className="text-[15px] text-error">The shares after the change add up to {pct(Math.round(totalAfter * 100) / 100)}. They need to add up to 100%.</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field">
            <label htmlFor="date_of_sale">Date of sale</label>
            <input id="date_of_sale" name="date_of_sale" type="date" defaultValue={today} className="input min-h-14 md:min-h-12" />
          </div>
          <div className="field">
            <label htmlFor="proof">Bill of sale <span className="font-normal text-muted">optional photo or PDF</span></label>
            <input id="proof" name="proof" type="file" accept="image/*,application/pdf" className="input min-h-14 py-3 md:min-h-12" />
          </div>
        </div>

        <p className="text-[15px] text-muted">Every owner whose share changes approves, and {buyer} accepts. Shares move only when {buyer} says yes. Open owner invites are cancelled when this goes through.</p>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {!editing && <Button onClick={() => setEditing(true)} className="w-full sm:w-auto">Change it</Button>}
          {editing && <ButtonLink href={back} className="w-full sm:w-auto">Cancel</ButtonLink>}
          <Button type="submit" variant="primary" disabled={pending || !ok} className="w-full sm:w-auto">{pending ? "Sending…" : "Send for approval"}</Button>
        </div>
      </form>
    </Card>
  );
}
