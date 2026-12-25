"use client";
import { useState } from "react";
import { formatPhone } from "@features/accounts-signin";
import { Button, Icon, buttonClass } from "@core/ui";
import { TrackOnView } from "@features/admin-support";
import { noteSent } from "../services/note-sent";
import { inviteMessage } from "../domain/invite-message";
import type { InviteState } from "../domain/types";

/** A finished invite link with every way to send it. Shown after making one and after renewing one. */
export function InviteReady({ s }: { s: InviteState }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const who = s.phone && s.email ? formatPhone(s.email) : s.email;
  const full = s.link ? (s.link.startsWith("http") ? s.link : `${typeof window !== "undefined" ? window.location.origin : ""}${s.link}`) : "";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const message = inviteMessage({ email: who ?? "", link: full, origin });
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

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
  if (!s.link) return null;
  return (
    <div className="grid max-w-xl gap-3 rounded-[16px] border border-line bg-side p-4" role="status">
      <p className="font-semibold long-text">{who ? `Invite link for ${who} is ready.` : "Your invite link is ready."}</p>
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
  );
}
