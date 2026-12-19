"use client";
import { useState } from "react";
import { createFundraiserAction, donateAction, updateFundraiserAction } from "./actions";
import { GIFT_AMOUNTS, money } from "../domain/community";
import { ActionForm, Check, PhotoField, Submit, TextArea, TextInput } from "./bits";
import { cx } from "@core/ui";

import { need } from "@core/data/need";
type Page = { id: string; name: string; kind: string };
type Existing = { id: string; title: string; story: string; goal_cents: number; ends_on: string | null; thank_you: string | null };

export function FundraiserForm({ pages, userId, existing, photoUrl, photoMb }: { pages: Page[]; userId: string; existing?: Existing; photoUrl?: string | null; photoMb: number }) {
  return (
    <ActionForm action={existing ? updateFundraiserAction : createFundraiserAction} className="max-w-2xl" label={existing ? "Edit fundraiser" : "New fundraiser"}>
      {existing ? <input type="hidden" name="id" value={existing.id} /> : (
        <div className="field">
          <label htmlFor="fr-page">For which page?</label>
          <select id="fr-page" name="page" className="input" defaultValue={pages.length === 1 ? need(pages[0], "pages[0]").id : ""} required>
            {pages.length !== 1 && <option value="">Pick your farm, rescue or club page</option>}
            {pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
      <TextInput name="title" label="Title" defaultValue={existing?.title} maxLength={120} required placeholder="Hay for the winter" />
      <TextArea name="story" label="The story" hint="What the money is for and why it matters. Members see this first." defaultValue={existing?.story} maxLength={4000} required rows={6} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="goal" label="Goal in dollars" inputMode="decimal" defaultValue={existing ? String(existing.goal_cents / 100) : ""} required placeholder="2500" />
        <TextInput name="ends_on" label="End date (optional)" type="date" defaultValue={existing?.ends_on ?? ""} />
      </div>
      <PhotoField userId={userId} current={photoUrl} maxMb={photoMb} />
      <TextArea name="thank_you" label="Thank-you note (optional)" hint="Donors see this after they give." defaultValue={existing?.thank_you ?? ""} maxLength={1000} rows={3} />
      <Submit pendingText={existing ? "Saving…" : "Starting…"}>{existing ? "Save changes" : "Start fundraiser"}</Submit>
    </ActionForm>
  );
}

export function DonateForm({ id, payments }: { id: string; payments: boolean }) {
  const [amount, setAmount] = useState<string>(String(GIFT_AMOUNTS[1] / 100));
  return (
    <ActionForm action={donateAction} label="Give to this fundraiser">
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 font-semibold">How much?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {[...GIFT_AMOUNTS.map((c) => [String(c / 100), money(c)] as const), ["other", "Other"] as const].map(([v, l]) => (
            <label key={v} className={cx("flex min-h-12 cursor-pointer items-center justify-center rounded-[12px] border-[1.5px] px-3 font-semibold has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-teal has-[:focus-visible]:ring-offset-2",
              amount === v ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>
              <input type="radio" name="amount" value={v} checked={amount === v} onChange={() => setAmount(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      {amount === "other" && <TextInput name="other" label="Amount in dollars" inputMode="decimal" placeholder="40" autoFocus />}
      <TextInput name="message" label="Message (optional)" maxLength={300} placeholder="Good luck this winter!" />
      <Check name="show_name" label="Show my name on the donor list" defaultChecked />
      {payments ? (
        <>
          <Submit pendingText="Opening checkout…">Give now</Submit>
          <p className="text-[14.5px] text-muted">You pay on Stripe&rsquo;s secure page. Test mode: no real money moves.</p>
        </>
      ) : (
        <p role="status" className="notice">Payments aren&rsquo;t switched on yet, so giving is paused. Nothing is charged.</p>
      )}
    </ActionForm>
  );
}
