"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { contactAction } from "@/app/(app)/market/actions";
import { Button, Icon, buttonClass, cx } from "@core/ui";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { INQUIRY_KINDS, NO_PAYMENT_NOTE, type InquiryKind } from "@/lib/market/core";

const STARTERS: Record<InquiryKind, (t: string) => string> = {
  question: (t) => `Hi, is ${t} still available? `,
  trial: (t) => `Hi, I'd like to come try ${t}. These days work for me: `,
  offer: (t) => `Hi, I'd like to make an offer on ${t}. `,
  visit: (t) => `Hi, could I come see ${t}? `,
};

// Ask a question, and when offers are switched off also request a trial ride or make an offer. Sends a message to the seller and opens a lead for them.
export function ContactPanel({ listingId, title, horse, threadId, draft, autoAsk, offers }: {
  listingId: string; title: string; horse: boolean; threadId: string | null; draft: string; autoAsk?: boolean; offers?: boolean;
}) {
  const [kind, setKind] = useState<InquiryKind | null>(autoAsk ? "question" : null);
  const [r, run, pending] = useActionState(contactAction, null);
  const box = useRef<HTMLTextAreaElement>(null);
  // With offers on, an offer, visit or trial has its own buttons under this panel, so here it is just a message.
  const kinds = offers ? [] : INQUIRY_KINDS.filter(([k]) => k !== "question" && (horse ? k !== "visit" : k !== "trial"));
  const form = useRef<HTMLFormElement>(null);
  // Opens the form with the whole message already written, and puts the cursor on Send.
  const fill = (k: InquiryKind) => {
    setKind(k);
    setTimeout(() => {
      const b = box.current;
      if (b) b.value = k === "question" ? draft : STARTERS[k](title);
      if (k === "question") form.current?.querySelector<HTMLButtonElement>("button[type=submit]")?.focus();
      else if (b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
    }, 0);
  };
  // Arriving from "Ask seller" (?ask=1): the form is already open with the message in it; just put the cursor on Send.
  useEffect(() => {
    if (autoAsk) form.current?.querySelector<HTMLButtonElement>("button[type=submit]")?.focus();
  }, [autoAsk]);

  if (r?.ok) {
    return (
      <div role="status" aria-live="polite" className="grid gap-3 rounded-[16px] border border-[#B9D8BF] bg-ok-soft p-4">
        <p className="flex items-start gap-2 font-semibold"><Icon name="check" className="mt-0.5 shrink-0 text-ok" />{r.message}</p>
        <p className="text-[15px]">Replies come to your Messages. {NO_PAYMENT_NOTE}</p>
        {r.threadId
          ? <Link href={`/messages/${r.threadId}`} className={buttonClass("primary", "md", "justify-self-start")}><Icon name="envelope" />Open the conversation</Link>
          : <Link href="/messages" className={buttonClass("primary", "md", "justify-self-start")}><Icon name="envelope" />Go to Messages</Link>}
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {threadId && (
        <p className="text-[15px]">You&rsquo;ve already written to this seller. <Link href={`/messages/${threadId}`} className="underline">Open the conversation</Link></p>
      )}
      <div className="grid gap-2" role="group" aria-label="Contact the seller">
        <button type="button" aria-expanded={kind === "question"} aria-controls="contact-form" onClick={() => fill("question")}
          className={buttonClass("primary", "md", "min-h-12 w-full")}><Icon name="chat" />Ask seller</button>
        {kinds.map(([k, label]) => (
          <button key={k} type="button" aria-expanded={kind === k} aria-controls="contact-form" onClick={() => fill(k)}
            className={buttonClass("secondary", "md", cx("min-h-12 w-full", kind === k && "border-teal"))}>
            <Icon name={k === "offer" ? "ribbon" : "calendar"} />{label}
          </button>
        ))}
      </div>
      {kind && (
        <form id="contact-form" ref={form} action={run} className="grid gap-3 rounded-[16px] border border-line bg-side p-3.5">
          <input type="hidden" name="listing" value={listingId} />
          <input type="hidden" name="kind" value={kind} />
          {kind === "offer" && (
            <Field label="Your offer in dollars" htmlFor="c-offer" hint={NO_PAYMENT_NOTE}>
              <TextInput id="c-offer" name="offer" inputMode="decimal" autoComplete="off" placeholder="15000" required aria-describedby="c-offer-hint" />
            </Field>
          )}
          <Field label="Message to the seller" htmlFor="c-body" hint="Your name stays private until you share it. The seller sees your member page name.">
            <TextArea id="c-body" name="body" ref={box} rows={9} defaultValue={kind === "question" ? draft : undefined} maxLength={2000} required aria-describedby="c-body-hint" />
          </Field>
          {r && !r.ok && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{r.message}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={pending} icon="send">{pending ? "Sending…" : "Send"}</Button>
            <Button variant="ghost" onClick={() => setKind(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
