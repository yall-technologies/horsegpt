"use client";
import { useActionState, useState } from "react";
import { proposeChange, type ChangeState } from "@/lib/data/people";
import { pct } from "@/lib/people";
import { Badge, Button, ButtonLink, Card } from "@/components/ui";
import { PartyMark } from "./party-mark";

// Sell or hand over (R10, R12, R27, R31, R32): every selling owner and the buyer say yes; nothing changes before.
export function SellForm({ owners, what, page, back, today, leaseOpen, lien }: {
  owners: { id: string; name: string; kind: "person" | "business"; share: number | null }[];
  what: string; page: string; back: string; today: string; leaseOpen: boolean; lien: boolean;
}) {
  const [s, action, pending] = useActionState<ChangeState, FormData>(proposeChange, {});
  const [buyer, setBuyer] = useState("");
  const [all, setAll] = useState(true);
  const [kind, setKind] = useState<"person" | "business">("person");
  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="page_kind" value="animal" />
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value="sale" />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}

      <fieldset className="grid gap-2">
        <legend className="label mb-1">1. Buyer</legend>
        <label htmlFor="buyer_who" className="text-[15px] text-muted">Their name on HorseGPT, their business, or their email</label>
        <input id="buyer_who" name="buyer_who" value={buyer} onChange={(e) => setBuyer(e.target.value)} maxLength={120} className="input min-h-14 md:min-h-12" />
        <div className="flex flex-wrap gap-x-5">
          <label className="inline-flex min-h-12 items-center gap-2"><input type="radio" name="party_kind" value="person" checked={kind === "person"} onChange={() => setKind("person")} className="h-5 w-5 accent-[#0B6E66]" />A person</label>
          <label className="inline-flex min-h-12 items-center gap-2"><input type="radio" name="party_kind" value="business" checked={kind === "business"} onChange={() => setKind("business")} className="h-5 w-5 accent-[#0B6E66]" />A business</label>
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="label mb-1">2. What&rsquo;s sold</legend>
        <label className="flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] border-line px-3.5 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
          <input type="radio" name="what" checked={all} onChange={() => setAll(true)} className="h-5 w-5 accent-[#0B6E66]" />All of {what} (100%)
        </label>
        <label className="flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] border-line px-3.5 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
          <input type="radio" name="what" checked={!all} onChange={() => setAll(false)} className="h-5 w-5 accent-[#0B6E66]" />Part of {what}
        </label>
        {all ? <input type="hidden" name="sold" value="100" /> : (
          <div className="field max-w-xs">
            <label htmlFor="sold">Share sold, percent</label>
            <input id="sold" name="sold" inputMode="decimal" className="input min-h-14 tabular-nums md:min-h-12" />
          </div>
        )}
        <div className="field max-w-xs">
          <label htmlFor="date_of_sale">Date the buyer took {what}</label>
          <input id="date_of_sale" name="date_of_sale" type="date" defaultValue={today} className="input min-h-14 md:min-h-12" />
        </div>
        <div className="field">
          <label htmlFor="proof">Bill of sale <span className="font-normal text-muted">optional photo or PDF; some states need written proof</span></label>
          <input id="proof" name="proof" type="file" accept="image/*,application/pdf" className="input min-h-14 py-3 md:min-h-12" />
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="label mb-1">3. Who has to say yes</legend>
        <Card>
          <ul className="grid">
            {owners.map((o) => (
              <li key={o.id} className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-b-0">
                <PartyMark name={o.name} kind={o.kind} />
                <span className="grid min-w-0 flex-1"><span className="font-semibold long-text">{o.name}</span>
                  <span className="text-[14px] text-muted tabular-nums">Seller{o.share != null ? ` · ${pct(o.share)}` : ""}</span></span>
                <Badge tone="warn">Signs</Badge>
              </li>
            ))}
            <li className="flex min-h-14 items-center gap-3 py-2">
              <PartyMark name={buyer || "?"} kind={kind} />
              <span className="grid min-w-0 flex-1"><span className="font-semibold long-text">{buyer || "The buyer"}</span>
                <span className="text-[14px] text-muted">Buyer accepts</span></span>
              <Badge tone="warn">Accepts</Badge>
            </li>
          </ul>
        </Card>
      </fieldset>

      <div className="grid gap-2 text-[15px]">
        <p>After the sale, the sellers keep a dated &ldquo;owned until&rdquo; line and can still see {what}&rsquo;s history up to that day. The buyer reviews who stays on: trainer, rider, barn.</p>
        {leaseOpen && <p className="notice">{what} has a lease running. It can only be sold to the lessee until the lease ends.</p>}
        {lien && <p className="notice">A barn lien is on file for {what}. The buyer sees it before they accept.</p>}
      </div>
      <div className="grid gap-2 sm:flex">
        <Button type="submit" variant="primary" disabled={pending || !buyer.trim()} className="w-full sm:w-auto">{pending ? "Sending…" : "Send to everyone"}</Button>
        <ButtonLink href={back} className="w-full sm:w-auto">Cancel</ButtonLink>
      </div>
    </form>
  );
}
