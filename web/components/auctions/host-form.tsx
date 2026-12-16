"use client";
import { useActionState, useState } from "react";
import { hostAuctionAction, type HostState } from "@/app/(app)/auctions/actions";
import type { MyListing } from "@/lib/data/auctions";
import { ANTI_SNIPE_TEXT, NO_PAYMENT_TEXT } from "@/lib/sales/auction";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Field, TextArea, TextInput } from "@/components/care/fields";

const TERMS = "Bids are binding offers. Buyer and seller settle payment and pickup directly within 7 days of the close. Current Coggins and health papers provided. Horses sold as-is; pre-purchase vet checks welcome before the close.";

// Host an online sale: title, when bidding opens and closes, terms, and which of my active listings are lots,
// each with an opening bid, a bid step and an optional private reserve.
export function HostForm({ listings, times, tzLabel }: { listings: MyListing[]; times: { start: string; end: string }; tzLabel: string }) {
  const [state, run, pending] = useActionState<HostState, FormData>(hostAuctionAction, null);
  const [picked, setPicked] = useState<string[]>([]);
  const bad = (f: string) => (state && !state.ok && state.field === f ? true : undefined);

  return (
    <form action={run} className="grid gap-5">
      <section aria-labelledby="h-sale" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 id="h-sale" className="text-[19px]">1. The sale</h2>
        <Field label="Sale name" htmlFor="a-title"><TextInput id="a-title" name="title" required minLength={3} maxLength={120} placeholder="e.g. Cedar Draw Winter Prospect Sale" aria-invalid={bad("title")} /></Field>
        <Field label="Short description (optional)" htmlFor="a-desc"><TextArea id="a-desc" name="description" maxLength={2000} rows={2} placeholder="What's in the sale, where the horses are" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bidding opens" htmlFor="a-start" hint={`Your time (${tzLabel}).`}><TextInput id="a-start" name="starts_at" type="datetime-local" required defaultValue={times.start} aria-invalid={bad("starts_at")} aria-describedby="a-start-hint" /></Field>
          <Field label="Lot 1 closes" htmlFor="a-end" hint="The other lots close one minute apart after it."><TextInput id="a-end" name="ends_at" type="datetime-local" required defaultValue={times.end} aria-invalid={bad("ends_at")} aria-describedby="a-end-hint" /></Field>
        </div>
        <Field label="Sale terms" htmlFor="a-terms" hint="Payment, pickup, health papers, vet checks. Bidders agree to these."><TextArea id="a-terms" name="terms" required minLength={10} maxLength={4000} rows={4} defaultValue={TERMS} aria-invalid={bad("terms")} aria-describedby="a-terms-hint" /></Field>
      </section>

      <section aria-labelledby="h-lots" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 id="h-lots" className="text-[19px]">2. Lots from your listings</h2>
        <p className="text-[15px] text-muted">Pick the active listings to sell. A reserve is the lowest price you&apos;ll take; bidders only see whether it&apos;s met.</p>
        <fieldset className="grid gap-3">
          <legend className="sr-only">Listings to sell</legend>
          {listings.map((l) => {
            const on = picked.includes(l.id);
            const suggested = l.price_cents ? String(Math.round(l.price_cents / 200 / 100) * 100) : "";
            return (
              <div key={l.id} className={cx("grid gap-3 rounded-[14px] border p-3", on ? "border-teal bg-teal-soft/40" : "border-line")}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input type="checkbox" name="listing" value={l.id} checked={on} className="h-6 w-6 shrink-0 accent-teal"
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, l.id] : p.filter((x) => x !== l.id)))} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{l.title}</span>
                    <span className="block text-[14px] text-muted num">{l.price_cents ? `Listed at ${(l.price_cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}` : "No listed price"}</span>
                  </span>
                </label>
                {on && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Opening bid ($)" htmlFor={`o-${l.id}`}><TextInput id={`o-${l.id}`} name={`opening_${l.id}`} inputMode="decimal" required defaultValue={suggested} aria-invalid={bad(`opening_${l.id}`)} /></Field>
                    <Field label="Bid step ($)" htmlFor={`i-${l.id}`}><TextInput id={`i-${l.id}`} name={`increment_${l.id}`} inputMode="decimal" required defaultValue="250" aria-invalid={bad(`increment_${l.id}`)} /></Field>
                    <Field label="Reserve ($, optional)" htmlFor={`r-${l.id}`}><TextInput id={`r-${l.id}`} name={`reserve_${l.id}`} inputMode="decimal" placeholder="No reserve" aria-invalid={bad(`reserve_${l.id}`)} /></Field>
                  </div>
                )}
              </div>
            );
          })}
        </fieldset>
      </section>

      <section aria-labelledby="h-ok" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4 md:p-5">
        <h2 id="h-ok" className="text-[17px]">Before you publish</h2>
        <ul className="grid list-disc gap-1 pl-5 text-[15.5px]">
          <li>Bids are binding offers. {NO_PAYMENT_TEXT}</li>
          <li>{ANTI_SNIPE_TEXT}</li>
          <li>Bidders show to you as Bidder 1, Bidder 2, never by name.</li>
        </ul>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
          <input type="checkbox" name="agree" className="h-6 w-6 shrink-0 accent-teal" aria-invalid={bad("agree")} />
          I&apos;ll honor winning bids at or over my reserve, under my terms.
        </label>
      </section>

      {state && !state.ok && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{state.message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>{pending ? "Publishing…" : `Publish sale${picked.length ? ` with ${picked.length} ${picked.length === 1 ? "lot" : "lots"}` : ""}`}</Button>
      </div>
    </form>
  );
}
