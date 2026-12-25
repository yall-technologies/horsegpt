"use client";
import { useActionState, useState } from "react";
import { makeInvite } from "../actions/make-invite";
import { noteSent } from "../services/note-sent";
import { TrackOnView } from "@features/admin-support";
import type { InviteState } from "../domain/types";
import { Button, Icon, buttonClass } from "@core/ui";
import { inviteMessage } from "../domain/invite-message";
import { formatPhone } from "@features/accounts-signin";

// Make a one-time invite link for one email, then copy it, share it, or send it from your own phone.
export function InviteMaker({ phoneOn = false }: { phoneOn?: boolean }) {
  const [s, action, pending] = useActionState<InviteState, FormData>(makeInvite, {});
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [typed, setTyped] = useState("");
  const toNumber = phoneOn && typed.trim() !== "" && !typed.includes("@");
  const who = s.phone && s.email ? formatPhone(s.email) : s.email;
  const full = s.link ? (s.link.startsWith("http") ? s.link : `${typeof window !== "undefined" ? window.location.origin : ""}${s.link}`) : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const message = inviteMessage({ email: who ?? "", link: full, origin });
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";

  async function copy() {
    try {
      await navigator.clipboard.writeText(full);
      setCopied(full);
      setCopyFailed(false);
      await noteSent(s.id, "copy");
    } catch {
      setCopyFailed(true);
    }
  }
  async function share() {
    try {
      await navigator.share({ title: "Your HorseGPT invite", text: message });
      await noteSent(s.id, "other");
    } catch { /* closed the share sheet */ }
  }
  return (
    <div className="grid gap-4">
      <form action={action} className="grid max-w-xl gap-4" noValidate>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <div className="field">
          <label htmlFor="email">{phoneOn ? "Their cell number or email" : "Their email"}</label>
          <input id="email" name="email" type={phoneOn ? "text" : "email"} inputMode={phoneOn ? "text" : "email"} autoComplete="off" className={big} required aria-describedby="inv-hint"
            value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={phoneOn ? "512 555 0123" : undefined} />
          <span className="hint" id="inv-hint">{phoneOn
            ? "The link only works for this number or email, and only once. Outside the US and Canada, start a number with + and the country code."
            : "The link only works for this email, and only once."}</span>
        </div>
        <div className="field">
          <label htmlFor="label">Note for you <span className="font-normal text-muted">(optional)</span></label>
          <input id="label" name="label" className={big} maxLength={60} placeholder="Met at the Ogden barrel race" />
        </div>
        {!toNumber && <label className="flex items-start gap-3 text-[16px]">
          <input type="checkbox" name="send_email" defaultChecked className="mt-1 size-5" />
          <span>Email the invite for me <span className="block text-[14.5px] text-muted">HorseGPT sends it from updates.horsegpt.com. You can still copy or text the link too.</span></span>
        </label>}
        <Button type="submit" variant="primary" icon="link" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
          {pending ? "Making link…" : "Make invite link"}
        </Button>
      </form>
      {s.link && (
        <div className="grid max-w-xl gap-3 rounded-[16px] border border-line bg-side p-4" role="status">
          <p className="font-semibold long-text">Invite link for {who} is ready.</p>
          {s.emailed && <TrackOnView key={s.id} event="invite_sent" props={{ action: "horsegpt_email" }} />}
          {s.emailed && <p className="long-text">We emailed it to {s.email}.</p>}
          {s.phone && <p className="long-text">We don&rsquo;t text it for you. Tap &ldquo;Send by text&rdquo; to send it from your own phone.</p>}
          {s.emailFailed && <p role="alert" className="font-semibold text-error long-text">The email didn&rsquo;t send. Copy the link or send it by text instead.</p>}
          <p data-testid="invite-link" className="long-text rounded-[12px] border border-line bg-card p-3 text-[15px] tabular-nums">{full}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={copied === full ? "check" : "copy"} onClick={copy}>{copied === full ? "Copied" : "Copy link"}</Button>
            {canShare && <Button variant="secondary" icon="share" onClick={share}>Share</Button>}
            <a className={buttonClass("secondary")} href={`sms:${s.phone ? s.email : ""}?&body=${encodeURIComponent(message)}`} onClick={() => void noteSent(s.id, "text")}>
              <Icon name="chat" />Send by text</a>
            {!s.phone && <a className={buttonClass("secondary")} href={`mailto:${s.email}?subject=${encodeURIComponent("Your HorseGPT invite")}&body=${encodeURIComponent(message)}`}
              onClick={() => void noteSent(s.id, "email")}>Send by email</a>}
          </div>
          <details className="text-[15px]">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">What your text or email says</summary>
            <p data-testid="invite-message" className="long-text whitespace-pre-line rounded-[12px] border border-line bg-card p-3">{message}</p>
          </details>
          {copyFailed && <p role="alert" className="font-semibold text-error">Copy didn&rsquo;t work here. Press and hold the link above to copy it.</p>}
          <p className="text-[14.5px] text-muted">&ldquo;Send by text&rdquo; and &ldquo;Send by email&rdquo; open your own phone&rsquo;s apps.</p>
        </div>
      )}
    </div>
  );
}
