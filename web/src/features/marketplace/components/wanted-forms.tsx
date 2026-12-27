"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { US_STATES } from "@core/config/states";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { SECTION_LABEL, SECTIONS, SEXES, type Filters } from "@/lib/market/core";
import { wantAnswerAction } from "../actions/want-answer";
import { wantCloseAction } from "../actions/want-close";
import { wantSaveAction } from "../actions/want-save";
import type { PickLists } from "../data/browse-options";
import { linkClass } from "./section";

export type WantDraft = { id: string; title: string; body: string; filters: Filters };

const withPicked = (list: string[], picked: string) => (picked && !list.includes(picked) ? [picked, ...list] : list);

// Post a wanted ad, or change one.
export function WantForm({ draft, breeds, disciplines }: { draft?: WantDraft } & PickLists) {
  const [r, run, pending] = useActionState(wantSaveAction, null);
  const f = draft?.filters;
  const key = draft?.id ?? "new";
  const id = (k: string) => `want-${key}-${k}`;
  const number = (name: string, label: string, value: number | null | undefined) => (
    <Field label={label} htmlFor={id(name)}><TextInput id={id(name)} name={name} inputMode="numeric" defaultValue={value ?? ""} /></Field>
  );
  return (
    <form action={run} className="grid gap-3">
      {draft && <input type="hidden" name="id" value={draft.id} />}
      <Field label="What you're looking for" htmlFor={id("title")}>
        <TextInput id={id("title")} name="title" required minLength={3} maxLength={120} defaultValue={draft?.title} placeholder="Gentle gelding for my daughter" />
      </Field>
      <Field label="More about it" htmlFor={id("body")}><TextArea id={id("body")} name="body" maxLength={2000} defaultValue={draft?.body} /></Field>
      <p className="text-[15px] text-muted">Fill in what matters. We tell you when a new ad fits.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Section" htmlFor={id("kind")}>
          <Select id={id("kind")} name="kind" defaultValue={f?.kind ?? ""}><option value="">Any section</option>{SECTIONS.map((k) => <option key={k} value={k}>{SECTION_LABEL[k]}</option>)}</Select>
        </Field>
        <Field label="State" htmlFor={id("state")}>
          <Select id={id("state")} name="state" defaultValue={f?.state ?? ""}><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
        </Field>
        <Field label="Breed" htmlFor={id("breed")}>
          <Select id={id("breed")} name="breed" defaultValue={f?.breed ?? ""}><option value="">Any breed</option>{withPicked(breeds, f?.breed ?? "").map((b) => <option key={b} value={b}>{b}</option>)}</Select>
        </Field>
        <Field label="Sex" htmlFor={id("sex")}>
          <Select id={id("sex")} name="sex" defaultValue={f?.sex ?? ""}><option value="">Any</option>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
        </Field>
        <Field label="Discipline" htmlFor={id("discipline")}>
          <Select id={id("discipline")} name="discipline" defaultValue={f?.discipline ?? ""}><option value="">Any</option>{withPicked(disciplines, f?.discipline ?? "").map((d) => <option key={d} value={d}>{d}</option>)}</Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {number("min", "Price from, in dollars", f?.minPrice)}
        {number("max", "Price up to, in dollars", f?.maxPrice)}
        {number("min_age", "Age from", f?.minAge)}
        {number("max_age", "Age up to", f?.maxAge)}
      </div>
      <Button type="submit" variant="primary" disabled={pending}>{draft ? "Save changes" : "Post wanted ad"}</Button>
      <FormNote result={r} />
    </form>
  );
}

export function WantClose({ id, title }: { id: string; title: string }) {
  const [r, run, pending] = useActionState(wantCloseAction, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap gap-2">
        <ConfirmButton label="I found it" confirmLabel="Yes, I found it" name="found" value="yes" aria={`I found it: ${title}`} disabled={pending} className={buttonClass("secondary", "sm")} />
        <ConfirmButton label="Close it" confirmLabel="Yes, close it" name="found" value="no" aria={`Close it: ${title}`} disabled={pending} className={buttonClass("ghost", "sm")} />
      </div>
      <FormNote result={r} />
    </form>
  );
}

export function WantAnswer({ want, ads }: { want: string; ads: { id: string; title: string }[] }) {
  const [r, run, pending] = useActionState(wantAnswerAction, null);
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Send one of your ads</summary>
      {!ads.length ? <p>You have no ads up. <Link href="/market/new" className={linkClass}>Post an ad</Link></p> : (
        <form action={run} className="grid gap-3">
          <input type="hidden" name="want" value={want} />
          <Field label="Your ad" htmlFor={`ad-${want}`}>
            <Select id={`ad-${want}`} name="listing" required defaultValue=""><option value="">Pick one</option>{ads.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</Select>
          </Field>
          <Field label="A line to go with it" htmlFor={`msg-${want}`}><TextArea id={`msg-${want}`} name="body" maxLength={1000} /></Field>
          <Button type="submit" variant="primary" disabled={pending}>Send my ad</Button>
          <div aria-live="polite" className="grid gap-1">
            {r && <FormNote result={r} />}
            {r?.thread && <Link href={`/messages/${r.thread}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Open the conversation</Link>}
          </div>
        </form>
      )}
    </details>
  );
}
