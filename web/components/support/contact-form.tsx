"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { sendTicket, type SendState } from "@/app/(app)/support/actions";
import { Button, ButtonLink, Icon } from "@/components/ui";
import { cx } from "@/components/ui/cx";

const DRAFT = "horsegpt-support-draft";

// Contact support: what it's about, the message, send. What's typed is kept on this phone until it's sent,
// so a dropped signal or a closed tab loses nothing.
export function ContactForm({ topics, page, startTopic }: { topics: readonly (readonly [string, string])[]; page: string | null; startTopic?: string }) {
  const [s, run, pending] = useActionState<SendState, FormData>(sendTicket, {});
  const [topic, setTopic] = useState(startTopic ?? "");
  const [message, setMessage] = useState("");
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null") as { topic?: string; message?: string } | null;
      // Reading the saved draft once after the page opens (localStorage is only on the phone).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (d?.message) { setMessage(d.message); if (d.topic && !startTopic) setTopic(d.topic); setRestored(true); }
    } catch { /* no saved draft */ }
  }, [startTopic]);
  useEffect(() => {
    try { if (message) localStorage.setItem(DRAFT, JSON.stringify({ topic, message })); } catch { /* storage full or off */ }
  }, [topic, message]);
  useEffect(() => { if (s.sentId !== undefined) try { localStorage.removeItem(DRAFT); } catch { /* ignore */ } }, [s.sentId]);

  if (s.sentId !== undefined) {
    return (
      <div role="status" className="grid gap-3 rounded-[16px] border border-[#B9D8BF] bg-ok-soft p-5">
        <p className="flex items-center gap-2 text-[17px] font-semibold text-ok"><Icon name="check" />Sent. We&rsquo;ll answer within 2 business days.</p>
        <p>You&rsquo;ll see our reply here in the app and by email.</p>
        <div className="flex flex-wrap gap-2">
          {s.sentId && <ButtonLink href={`/support/${s.sentId}`} variant="primary">Open your message</ButtonLink>}
          <ButtonLink href="/support" variant="secondary">Back to help and support</ButtonLink>
        </div>
      </div>
    );
  }

  const mail = `mailto:support@horsegpt.com?subject=${encodeURIComponent(`HorseGPT: ${topics.find(([v]) => v === topic)?.[1] ?? "Help"}`)}&body=${encodeURIComponent(message + (page ? `\n\n(Sent from ${page})` : ""))}`;
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData();
      fd.set("topic", topic); fd.set("message", message); if (page) fd.set("page", page);
      startTransition(() => run(fd));
    }}>
      {restored && <p className="notice text-[15px]">We kept what you were writing last time.</p>}
      {s.error && (
        <div role="alert" className="error-box grid gap-2">
          <p>{s.error}</p>
          {s.missing && <a href={mail} className="font-semibold">Email it to support@horsegpt.com instead</a>}
        </div>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">What is it about?</legend>
        <div className="flex flex-wrap gap-2">
          {topics.map(([v, l]) => (
            <label key={v} className={cx("inline-flex min-h-14 cursor-pointer items-center rounded-[14px] border-[1.5px] px-4 text-[16px] font-semibold md:min-h-12",
              "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal",
              topic === v ? "border-teal bg-teal text-white" : "border-line bg-card text-ink hover:bg-soft")}>
              <input type="radio" name="topic" value={v} checked={topic === v} onChange={() => setTopic(v)} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="message">Your message</label>
        <textarea id="message" className="input min-h-40 text-[17px] md:text-base" rows={7} maxLength={5000} value={message}
          onChange={(e) => setMessage(e.target.value)} aria-describedby="message-hint" />
        <span id="message-hint" className="hint">What you were doing, what you expected, and what happened. Don&rsquo;t include passwords or card numbers.</span>
      </div>
      {page && <p className="text-[15px] text-muted">We&rsquo;ll include the page you came from: <span className="long-text">{page}</span></p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="send" disabled={pending || !topic || message.trim().length < 5} className="w-full sm:w-auto">
          {pending ? "Sending…" : "Send to support"}
        </Button>
        <p className="text-[15px] text-muted">We answer within 2 business days. <Link href="/help">Help articles</Link> may answer it sooner.</p>
      </div>
    </form>
  );
}
