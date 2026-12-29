"use client";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import {
  featureAction, leadStatusAction, replyAction, reviewAction, saveSearchAction, type Done,
} from "@/app/(app)/market/actions";
import { adStatus } from "@features/marketplace";
import { Button, Icon, buttonClass, cx } from "@core/ui";
import { Field, Select, TextArea } from "@/components/care/fields";
import { LEAD_STATUSES, STATUS_ACTION, type LeadStatus, type ListingStatus } from "@/lib/market/core";

import { need } from "@core/data/need";
function Said({ r }: { r: Done }) {
  return (
    <p role="status" aria-live="polite" className={cx(!r && "sr-only", r && (r.ok
      ? "flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2 text-[15px] font-semibold"
      : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 text-[15px] font-semibold"))}>
      {r?.ok && <Icon name="check" className="mt-0.5 shrink-0 text-ok" />}{r?.message ?? ""}
    </p>
  );
}

// "Tell me about new matches": saves the filters on screen as a saved search.
export function SaveSearch({ query, label }: { query: string; label: string }) {
  const [r, run, pending] = useActionState(saveSearchAction, null);
  if (r?.ok) return <Said r={r} />;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="query" value={query} />
      <Button type="submit" variant="secondary" icon="bell" disabled={pending} className="w-full md:w-auto" aria-describedby="save-search-what">
        {pending ? "Saving…" : "Tell me about new matches"}
      </Button>
      <span id="save-search-what" className="sr-only">Saves this search: {label}</span>
      <Said r={r} />
    </form>
  );
}

// Seller: switch an ad between live, pending, sold and taken down. One that staff took down can't go back up, so it has no such button.
export function StatusButtons({ id, options, taken }: { id: string; options: ListingStatus[]; taken: boolean }) {
  const [r, run, pending] = useActionState(adStatus, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        {options.filter((s) => !(taken && s === "active")).map((s) => (
          <button key={s} type="submit" name="status" value={s} disabled={pending}
            className={buttonClass(s === "active" ? "primary" : s === "withdrawn" ? "ghost" : "secondary", "sm")}>{STATUS_ACTION[s]}</button>
        ))}
      </div>
      <Said r={r} />
    </form>
  );
}

// Seller: where a lead stands (new, contacted, visit, offer, sold, lost).
export function LeadStatusForm({ leadId, status, label }: { leadId: string; status: LeadStatus; label: string }) {
  const [r, run, pending] = useActionState(leadStatusAction, null);
  const id = `lead-${leadId}`;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="lead" value={leadId} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Status" htmlFor={id} className="min-w-0 flex-1">
          <Select id={id} name="status" defaultValue={status} aria-label={`Status with ${label}`}>
            {LEAD_STATUSES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
      <Said r={r} />
    </form>
  );
}

// Seller: feature an ad for 7 or 30 days (Stripe test checkout).
export function FeatureForm({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [r, run, pending] = useActionState(featureAction, null);
  if (!open) return <Button variant="gold" size="sm" onClick={() => setOpen(true)}>Feature this ad<span className="sr-only" data-no-translate>: {title}</span></Button>;
  return (
    <form action={run} className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3">
      <input type="hidden" name="id" value={id} />
      <p className="text-[15px]">Featured ads show first in browse with a small Featured label. Featuring is free for now.</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="days" value="7" disabled={pending} className={buttonClass("primary", "sm")}>Feature for 7 days</button>
        <button type="submit" name="days" value="30" disabled={pending} className={buttonClass("secondary", "sm")}>Feature for 30 days</button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Not now</Button>
      </div>
      {pending && <p role="status" className="text-[15px]">Working…</p>}
      <Said r={r} />
    </form>
  );
}

// Buyer: review a seller after contacting them about an ad.
export function ReviewForm({ sellerId, ads, from }: { sellerId: string; ads: { id: string; title: string }[]; from?: string | null }) {
  const [r, run, pending] = useActionState(reviewAction, null);
  const [stars, setStars] = useState(0);
  if (r?.ok) return <Said r={r} />;
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="seller" value={sellerId} />
      {from && <input type="hidden" name="from" value={from} />}
      {ads.length === 1 ? <input type="hidden" name="listing" value={need(ads[0], "ads[0]").id} /> : (
        <Field label="Which ad" htmlFor="rv-listing">
          <Select id="rv-listing" name="listing" defaultValue={ads[0]?.id}>{ads.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</Select>
        </Field>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">How did it go?</legend>
        <div className="flex flex-wrap gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={cx("inline-flex min-h-12 min-w-12 cursor-pointer items-center justify-center rounded-[12px] border-[1.5px] px-3 font-semibold has-[:focus-visible]:outline has-[:focus-visible]:outline-2",
              stars >= n ? "border-gold bg-gold-soft text-ink" : "border-line bg-card text-ink")}>
              <input type="radio" name="rating" value={n} className="sr-only" onChange={() => setStars(n)} />
              {n} {n === 1 ? "star" : "stars"}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="What should other buyers know? (optional)" htmlFor="rv-body">
        <TextArea id="rv-body" name="body" maxLength={1000} rows={3} />
      </Field>
      <Said r={r} />
      <Button type="submit" variant="primary" disabled={pending || !stars} className="justify-self-start">{pending ? "Posting…" : "Post review"}</Button>
    </form>
  );
}

export function ReplyForm({ id }: { id: string }) {
  const [r, run, pending] = useActionState(replyAction, null);
  if (r?.ok) return <Said r={r} />;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <Field label="Your reply" htmlFor={`reply-${id}`}><TextArea id={`reply-${id}`} name="reply" maxLength={1000} rows={2} /></Field>
      <Said r={r} />
      <Button type="submit" size="sm" variant="secondary" disabled={pending} className="justify-self-start">{pending ? "Posting…" : "Post reply"}</Button>
    </form>
  );
}

export function Collapse({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-[12px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 font-semibold">
        {summary}<Icon name="chevronDown" className="ml-auto transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line p-3">{children}</div>
    </details>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="underline">{children}</Link>;
}
