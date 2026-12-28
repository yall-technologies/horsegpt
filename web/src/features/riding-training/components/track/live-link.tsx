"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { liveLinkStartAction } from "../../actions/live-link-start";
import { liveLinkStopAction } from "../../actions/live-link-stop";
import type { MyLiveLink } from "../../data/live-link";

const NO_SIGNAL = "No signal. Try again when you have a bar.";
const time = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });

/** A link that shows where I am. I send it myself, and I can stop it any time. */
export function LiveLink({ link, horse, onChange, riding }: { link: MyLiveLink | null; horse: string; onChange: (l: MyLiveLink | null) => void; riding: boolean }) {
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  const url = () => `${location.origin}/live/${link?.token ?? ""}`;
  const start = async () => {
    setBusy(true); setSay("");
    try { const r = await liveLinkStartAction(horse); if (r.ok) onChange(r.link); else setSay(r.message); } catch { setSay(NO_SIGNAL); }
    setBusy(false);
  };
  const stop = async () => {
    setBusy(true); setSay("");
    try { if ((await liveLinkStopAction()).ok) { onChange(null); setSay("The link is off. No one can see you with it now."); } else setSay(NO_SIGNAL); } catch { setSay(NO_SIGNAL); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url()); setSay("Link copied. Paste it in a message."); } catch { setSay(`Copy this link: ${url()}`); }
  };
  const send = async () => {
    if (!navigator.share) return copy();
    try { await navigator.share({ title: "Follow my ride", url: url() }); } catch { /* closed without sending */ }
  };
  return (
    <section aria-label="Live link" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      {link ? (
        <>
          <p><span className="font-semibold">Your live link is on</span> until {time(link.expiresAt)}. {riding ? "Your place is being sent." : "Your place is sent while the tracker runs."}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon="share" onClick={() => void send()}>Send the link</Button>
            <Button icon="copy" onClick={() => void copy()}>Copy it</Button>
            <Button variant="danger" disabled={busy} onClick={() => void stop()}>Turn it off</Button>
          </div>
        </>
      ) : (
        <>
          <p>Let someone follow along. Whoever has the link sees your first name and last initial, your horse and where you are, with no sign-in. If you&apos;re under 18, only a linked parent or someone you&apos;re connected with can open it, signed in.</p>
          <Button icon="link" disabled={busy} className="justify-self-start" onClick={() => void start()}>{busy ? "Starting…" : "Make a live link"}</Button>
        </>
      )}
      <p role="status" aria-live="polite" className="long-text text-[15px]">{say}</p>
    </section>
  );
}
