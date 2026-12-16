"use client";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { contactAction } from "@/app/(app)/market/actions";
import { Button, Icon, buttonClass, cx } from "@/components/ui";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { INQUIRY_KINDS, NO_PAYMENT_NOTE, type InquiryKind } from "@/lib/market/core";

const STARTERS: Record<InquiryKind, (t: string) => string> = {
  question: (t) => `Hi, is ${t} still available? `,
  trial: (t) => `Hi, I'd like to come try ${t}. These days work for me: `,
  offer: (t) => `Hi, I'd like to make an offer on ${t}. `,
  visit: (t) => `Hi, could I come see ${t}? `,
};

// Ask a question, request a trial ride, make an offer. Sends a message to the seller and opens a lead for them.
export function ContactPanel({ listingId, title, horse, threadId }: { listingId: string; title: string; horse: boolean; threadId: string | null }) {
  const [kind, setKind] = useState<InquiryKind | null>(null);
  const [r, run, pending] = useActionState(contactAction, null);
  const box = useRef<HTMLTextAreaElement>(null);
  const kinds = INQUIRY_KINDS.filter(([k]) => (horse ? k !== "visit" : k !== "trial"));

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
        {kinds.map(([k, label], i) => (
          <button key={k} type="button" aria-expanded={kind === k} aria-controls="contact-form"
            onClick={() => { setKind(k); setTimeout(() => { const b = box.current; if (b) { b.value = STARTERS[k](title); b.focus(); b.setSelectionRange(b.value.length, b.value.length); } }, 0); }}
            className={buttonClass(i === 0 ? "primary" : "secondary", "md", cx("w-full", kind === k && i !== 0 && "border-teal"))}>
            <Icon name={k === "offer" ? "ribbon" : k === "trial" || k === "visit" ? "calendar" : "chat"} />{label}
          </button>
        ))}
      </div>
      {kind && (
        <form id="contact-form" action={run} className="grid gap-3 rounded-[16px] border border-line bg-side p-3.5">
          <input type="hidden" name="listing" value={listingId} />
          <input type="hidden" name="kind" value={kind} />
          {kind === "offer" && (
            <Field label="Your offer in dollars" htmlFor="c-offer" hint={NO_PAYMENT_NOTE}>
              <TextInput id="c-offer" name="offer" inputMode="decimal" autoComplete="off" placeholder="15000" required aria-describedby="c-offer-hint" />
            </Field>
          )}
          <Field label="Message to the seller" htmlFor="c-body" hint="Your name stays private until you share it. The seller sees your member page name.">
            <TextArea id="c-body" name="body" ref={box} rows={4} maxLength={2000} required aria-describedby="c-body-hint" />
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
