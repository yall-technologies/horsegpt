"use client";
import { useActionState, useState } from "react";
import { askVetAction, type AskVetResult } from "@/app/(app)/vet/ask/actions";
import { Button, Icon, buttonClass } from "@/components/ui";

// Pick horses, make the message, then copy, text or email it yourself. HorseGPT sends nothing.
export function AskVetForm({ horses }: { horses: { id: string; name: string }[] }) {
  const [r, run, pending] = useActionState<AskVetResult | null, FormData>(askVetAction, null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const text = r?.text ?? "";
  return (
    <div className="grid gap-4">
      {!r?.ok && (
        <form action={run} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
          {r && !r.ok && <p role="alert" className="error-box">{r.message}</p>}
          <fieldset className="field">
            <legend className="font-semibold">Which horses?</legend>
            {horses.map((h) => (
              <label key={h.id} className="flex min-h-12 items-center gap-3 font-normal"><input type="checkbox" name="horse" value={h.id} className="h-5 w-5" />{h.name}</label>
            ))}
          </fieldset>
          <fieldset className="field">
            <legend className="font-semibold">What do you need?</legend>
            <label className="flex min-h-12 items-start gap-3 font-normal"><input type="checkbox" name="access" defaultChecked className="mt-1 h-5 w-5" />
              <span>Let my vet add and edit health records<span className="block text-[14.5px] text-muted">Makes a one-time link per horse. Your vet sees the horse and its health records, never your money.</span></span></label>
            <label className="flex min-h-12 items-start gap-3 font-normal"><input type="checkbox" name="request" defaultChecked className="mt-1 h-5 w-5" />
              <span>Ask my vet to send me our records<span className="block text-[14.5px] text-muted">Adds a short request for vaccines, Coggins, dental and treatment records.</span></span></label>
          </fieldset>
          <div className="field"><label htmlFor="av-vet">Your vet&rsquo;s name <span className="font-normal text-muted">(optional)</span></label><input id="av-vet" name="vet" className="input" maxLength={80} /></div>
          <div className="field"><label htmlFor="av-email">Your vet&rsquo;s email <span className="font-normal text-muted">(optional, only fills the To line of your own email)</span></label><input id="av-email" name="email" type="email" className="input" maxLength={200} /></div>
          <div className="field"><label htmlFor="av-note">Anything to add? <span className="font-normal text-muted">(optional)</span></label><textarea id="av-note" name="note" className="input" rows={2} maxLength={600} /></div>
          <Button type="submit" variant="primary" icon="link" disabled={pending} className="sm:justify-self-start">{pending ? "Making it…" : "Make the message"}</Button>
        </form>
      )}
      {r?.ok && (
        <section aria-labelledby="av-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5" role="status">
          <h2 id="av-h" className="text-[18px]">Your message is ready, but not sent</h2>
          <p className="text-muted">HorseGPT never sends this for you. Copy it, text it or email it from your own phone.</p>
          <pre className="long-text whitespace-pre-wrap rounded-[12px] border border-line bg-side p-3 font-sans text-[15px]">{text}</pre>
          <div className="flex flex-wrap gap-2">
            <a className={buttonClass("primary")} href={`sms:?&body=${encodeURIComponent(text)}`}><Icon name="chat" />Text it</a>
            <a className={buttonClass("secondary")} href={`mailto:${r.email ?? ""}?subject=${encodeURIComponent("Horse records")}&body=${encodeURIComponent(text)}`}><Icon name="envelope" />Email from my email</a>
            <Button variant="secondary" icon={copied ? "check" : "copy"} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy"}</Button>
            {canShare && <Button variant="secondary" icon="share" onClick={() => { void navigator.share({ text }).catch(() => {}); }}>Share</Button>}
          </div>
          {(r.links?.length ?? 0) > 0 && <p className="text-[14.5px] text-muted">You can turn any link off later from the horse&rsquo;s Share page.</p>}
        </section>
      )}
    </div>
  );
}
