"use client";
import { useState } from "react";
import { DeskForm } from "@core/desk/desk-form";
import { LongField, TextField, TickField } from "@core/desk/fields";
import { saveOffer } from "../actions/save-offer";
import type { Offer } from "../data/offers";
import { OFFER_KINDS } from "../domain/offer";

const CENTS = 100;

export function OfferForm({ page, offer }: { page: string; offer?: Offer }) {
  const [kind, setKind] = useState<string>(offer?.kind ?? OFFER_KINDS[0].code);
  return (
    <DeskForm action={saveOffer} submit={offer ? "Save changes" : "Start this offer"} hidden={{ page, offer: offer?.id, kind }} keep={Boolean(offer)} onSaved={offer ? undefined : () => setKind(OFFER_KINDS[0].code)}>
      <TextField name="title" label="What it is" max={80} required value={offer?.title} placeholder="Ten percent off a trim" />
      <fieldset className="grid gap-1"><legend className="label">Kind of offer</legend><div className="flex flex-wrap gap-x-5">{OFFER_KINDS.map((k) => <label key={k.code} className="inline-flex min-h-12 cursor-pointer items-center gap-2"><input type="radio" name="pick" checked={kind === k.code} onChange={() => setKind(k.code)} className="h-6 w-6 accent-[var(--color-teal)]" />{k.name}</label>)}</div></fieldset>
      {kind === "percent" && <TextField name="percent_off" label="Percent off" numbers required value={offer?.percent_off} />}
      {kind === "amount" && <TextField name="amount" label="Dollars off" money required value={offer?.amount_cents ? offer.amount_cents / CENTS : null} />}
      <TextField name="code" label="Code" hint="4 to 16 letters or numbers. It prints on your kits." max={16} required value={offer?.code} placeholder="TRIM10" />
      <LongField name="details" label="The small print" hint="What it covers and what it doesn't." max={500} value={offer?.details} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField name="starts_on" label="First day" type="date" value={offer?.starts_on} /><TextField name="ends_on" label="Last day" type="date" value={offer?.ends_on} />
        <TextField name="max_uses" label="How many in all" hint="Leave empty for no limit." numbers value={offer?.max_uses} /><TextField name="per_person" label="How many each person can have" numbers value={offer?.per_person ?? 1} />
      </div>
      <TickField name="followers_only" label="Only for people who follow my page" on={offer?.followers_only} />
    </DeskForm>
  );
}
