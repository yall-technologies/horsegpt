"use client";
import { useActionState, useState } from "react";
import { makeInvite } from "../actions/make-invite";
import { noteSent } from "../services/note-sent";
import { TrackOnView } from "@features/admin-support";
import { inviteMessage } from "../domain/invite-message";
import type { InviteState } from "../domain/types";
import { Button, Icon, buttonClass } from "@core/ui";
import { US, formatPhone, isE164, normalizePhone } from "@features/accounts-signin";

// "Send them their invite" on a person who isn't on HorseGPT yet. Adding them by name sends nothing; this does.
// The link is made for their email (cell numbers too once text sign-in is on). Each button says what it really does,
// and the invite counts as sent only when HorseGPT emailed it or the owner copied, texted or shared it.
const BARE_60 = 60;
export function SendInvite({ who, what, startEmail = "", phoneOn = false }: { who: string; what: string; startEmail?: string; phoneOn?: boolean }) {
  const [s, action, pending] = useActionState<InviteState, FormData>(makeInvite, {});
  const [cell, setCell] = useState("");
  const [copied, setCopied] = useState(false);
  const [sentBy, setSentBy] = useState<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const full = s.link ? (s.link.startsWith("http") ? s.link : `${origin}${s.link}`) : "";
  const message = inviteMessage({ email: s.phone && s.email ? formatPhone(s.email) : s.email ?? "", link: full, origin });
  // The member texts the link from their own phone, so any full +number works here; a bare number is read as US.
  const textTo = (() => {
    const v = cell || (s.phone ? s.email ?? "" : "");
    const plus = `+${v.replace(/\D/g, "")}`;
    if (v.trim().startsWith("+") && isE164(plus)) return plus;
    const n = normalizePhone(v, US.code, [US]);
    return n.ok ? n.e164 : "";
  })();
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";

  async function copy() {
    try { await navigator.clipboard.writeText(full); setCopied(true); await noteSent(s.id, "copy"); setSentBy("copied"); }
    catch { setCopied(false); }
  }
  async function share() {
    try { await navigator.share({ title: "Your HorseGPT invite", text: message }); await noteSent(s.id, "other"); setSentBy("shared"); }
    catch { /* closed the share sheet */ }
  }

  return (
    <section aria-labelledby="send-inv-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="send-invite">
      <h2 id="send-inv-h" className="text-[18px]">Send {who} their invite</h2>
      {!s.link && (
        <form action={action} className="grid gap-4" noValidate>
          <input type="hidden" name="label" value={`${who} · ${what}`.slice(0, BARE_60)} />
          {s.error && <p role="alert" className="error-box">{s.error}</p>}
          <div className="field">
            <label htmlFor="inv-email">{phoneOn ? "Their email or cell number" : "Their email"}</label>
            <input id="inv-email" name="email" type={phoneOn ? "text" : "email"} inputMode={phoneOn ? "text" : "email"} defaultValue={startEmail} autoComplete="off" className={big} required />
            <span className="hint">{phoneOn ? "The link works once, for this email or number." : "The link works once, for this email. They join with it."}</span>
          </div>
          {!phoneOn && (
            <div className="field">
              <label htmlFor="inv-cell">Their cell number <span className="font-normal text-muted">optional, to text them the link from your phone</span></label>
              <input id="inv-cell" type="tel" inputMode="tel" autoComplete="off" value={cell} onChange={(e) => setCell(e.target.value)} placeholder="512 555 0123" className={big} />
            </div>
          )}
          <label className="flex items-start gap-3 text-[16px]">
            <input type="checkbox" name="send_email" defaultChecked className="mt-1 size-5" />
            <span>Email it for me <span className="block text-[14.5px] text-muted">HorseGPT emails the link. You can also text or copy it next.</span></span>
          </label>
          <Button type="submit" variant="primary" icon="link" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Making link…" : "Make invite link"}</Button>
        </form>
      )}
      {s.link && (
        <div className="grid gap-3" role="status">
          {s.emailed && <TrackOnView key={s.id} event="invite_sent" props={{ action: "horsegpt_email" }} />}
          {s.emailed && <p className="notice long-text" data-testid="invite-emailed">Emailed to {s.email}. That counts as sent.</p>}
          {s.emailFailed && <p role="alert" className="error-box long-text">The email did not go out, so nothing was sent yet. Text or copy the link below instead.</p>}
          {!s.emailed && !s.emailFailed && !sentBy && <p className="long-text">The link is ready but <span className="font-semibold">not sent yet</span>. Text it, email it or copy it below.</p>}
          {sentBy && <p className="notice">Marked as sent ({sentBy}). They show as Not on HorseGPT yet until they join and say yes.</p>}
          <p data-testid="invite-link" className="long-text rounded-[12px] border border-line bg-side p-3 text-[15px] tabular-nums">{full}</p>
          <div className="flex flex-wrap gap-2">
            <a className={buttonClass("primary")} href={`sms:${textTo}?&body=${encodeURIComponent(message)}`}
              onClick={() => { void noteSent(s.id, "text"); setSentBy("texted from your phone"); }} data-testid="invite-text">
              <Icon name="chat" />{textTo ? `Text it to ${formatPhone(textTo)}` : "Text it"}</a>
            <Button variant="secondary" icon={copied ? "check" : "copy"} onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
            {!s.phone && <a className={buttonClass("secondary")} href={`mailto:${s.email}?subject=${encodeURIComponent("Your HorseGPT invite")}&body=${encodeURIComponent(message)}`}
              onClick={() => { void noteSent(s.id, "email"); setSentBy("emailed from your own email"); }}><Icon name="envelope" />Email from my email</a>}
            {canShare && <Button variant="secondary" icon="share" onClick={share}>Share</Button>}
          </div>
          <p className="text-[14.5px] text-muted">&ldquo;Text it&rdquo; and &ldquo;Email from my email&rdquo; open your own phone&rsquo;s apps. HorseGPT never texts for you.</p>
        </div>
      )}
    </section>
  );
}
