"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { proposeChange, type ChangeState } from "@/lib/data/people";
import { findBuyers } from "@/lib/data/find-owners";
import { pct } from "@/lib/people";
import { Badge, Button, ButtonLink, Card } from "@core/ui";
import { PartyMark } from "./party-mark";
import { PersonPicker } from "./person-picker";

// Sell or hand over (R10, R12, R27, R31, R32): every selling owner and the buyer say yes; nothing changes before.
// The sale ends the sellers' owner lines. A seller who was never on the people list has no line to end.
const UNLISTED_SELLER = "After the sale, HorseGPT keeps the sale and its date. You aren't on this horse's people list, so no \u201cowned until\u201d line is added for you. The buyer reviews who stays on: trainer, rider, barn.";

export function SellForm({ owners, what, page, back, sharesHref, today, leaseOpen, lien }: {
  owners: { id: string; name: string; kind: "person" | "business"; share: number | null }[];
  what: string; page: string; back: string; sharesHref: string; today: string; leaseOpen: boolean; lien: boolean;
}) {
  const [s, action, pending] = useActionState<ChangeState, FormData>(proposeChange, {});
  const [buyer, setBuyer] = useState("");
  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="page_kind" value="animal" />
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="kind" value="sale" />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}

      <fieldset className="grid gap-2">
        <legend className="label mb-1">1. Buyer</legend>
        <PersonPicker idPrefix="buyer" fieldName="buyer" label="Who is buying" find={findBuyers} onPick={(p) => setBuyer(p?.name ?? "")}
          hint="Type a name, or # and a member number, then tap the person. To sell to a business, pick its owner: they can move the shares to the business after." />
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="label mb-1">2. What&rsquo;s sold</legend>
        <p>All of {what} (100%). To sell part of {what}, <Link href={sharesHref}>change the owner shares</Link> instead.</p>
        <p className="notice" data-testid="records-pass">The buyer will see all of this horse&rsquo;s health records, with the ones you kept to yourself and what they said before you changed them.</p>
        <input type="hidden" name="sold" value="100" />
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
              <PartyMark name={buyer || "?"} kind="person" />
              <span className="grid min-w-0 flex-1"><span className="font-semibold long-text">{buyer || "The buyer"}</span>
                <span className="text-[14px] text-muted">Buyer accepts</span></span>
              <Badge tone="warn">Accepts</Badge>
            </li>
          </ul>
        </Card>
      </fieldset>

      <div className="grid gap-2 text-[15px]">
        {owners.some((o) => o.id === "me")
          ? <p>{UNLISTED_SELLER}</p>
          : <p>After the sale, the sellers keep a dated &ldquo;owned until&rdquo; line. The buyer reviews who stays on: trainer, rider, barn.</p>}
        {leaseOpen && <p className="notice">{what} has a lease running. It can only be sold to the lessee until the lease ends.</p>}
        {lien && <p className="notice">A barn lien is on file for {what}. The buyer sees it before they accept.</p>}
      </div>
      <div className="grid gap-2 sm:flex">
        <Button type="submit" variant="primary" disabled={pending || !buyer} className="w-full sm:w-auto">{pending ? "Sending…" : "Send to everyone"}</Button>
        <ButtonLink href={back} className="w-full sm:w-auto">Cancel</ButtonLink>
      </div>
    </form>
  );
}
