"use client";
import { useActionState } from "react";
import { contactJob, type ContactState } from "@/app/(app)/jobs/actions";
import { Button } from "@/components/ui";

// Answer a post by HorseGPT message. Opens the message thread with the poster afterwards.
export function JobContactForm({ jobId, poster }: { jobId: string; poster: string }) {
  const [s, run, pending] = useActionState<ContactState, FormData>(contactJob, {});
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="job" value={jobId} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="jc-body">Message to {poster}</label>
        <textarea id="jc-body" name="body" className="input" rows={4} required minLength={2} maxLength={3000}
          placeholder="Say who you are, your riding experience, and when you could start." />
      </div>
      <Button type="submit" variant="primary" icon="send" disabled={pending} className="sm:justify-self-start">{pending ? "Sending…" : "Send message"}</Button>
      <p className="text-[14.5px] text-muted">Your message goes to their HorseGPT inbox. Never send money, passwords or ID documents to get a job.</p>
    </form>
  );
}
