"use client";
import { useState } from "react";
import { Icon, buttonClass } from "@core/ui";

// Share a post to other apps (Facebook, X, text, email...). Only the link leaves HorseGPT, never the post's text or
// photos: people who open it see the post only if they're signed in and allowed to (the post's "Seen by" still applies).
export function ShareOut({ path, what = "this post" }: { path: string; what?: string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const url = () => (typeof window === "undefined" ? path : new URL(path, window.location.origin).toString());
  const text = `Take a look at ${what} on HorseGPT`;
  async function share() {
    setMsg(null);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try { await navigator.share({ title: "HorseGPT", text, url: url() }); setMsg("Shared."); return; }
      catch (e) { if ((e as Error)?.name === "AbortError") return; }
    }
    setOpen((o) => !o);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url()); setMsg("Link copied."); } catch { setMsg("Couldn't copy. Press and hold the link instead."); }
  }
  const u = encodeURIComponent(url());
  return (
    <div className="inline-grid gap-2">
      <button type="button" onClick={() => void share()} aria-expanded={open} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2.5 text-muted hover:bg-soft hover:text-ink">
        <Icon name="share" size={20} /><span className="sr-only">Share</span>
      </button>
      {open && (
        <div role="group" aria-label="Share to" className="flex flex-wrap gap-1.5">
          <a className={buttonClass("secondary", "sm", "rounded-full")} target="_blank" rel="noopener noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${u}`}>Facebook</a>
          <a className={buttonClass("secondary", "sm", "rounded-full")} target="_blank" rel="noopener noreferrer" href={`https://x.com/intent/post?url=${u}&text=${encodeURIComponent(text)}`}>X</a>
          <a className={buttonClass("secondary", "sm", "rounded-full")} href={`sms:?&body=${encodeURIComponent(text + " " + url())}`}>Text</a>
          <a className={buttonClass("secondary", "sm", "rounded-full")} href={`mailto:?subject=${encodeURIComponent(text)}&body=${u}`}>Email</a>
          <button type="button" onClick={() => void copy()} className={buttonClass("secondary", "sm", "rounded-full")}>Copy link</button>
        </div>
      )}
      <p aria-live="polite" className="text-[14px] text-muted empty:hidden">{msg}</p>
      {open && <p className="text-[14px] text-muted">Only the link is shared. People see the post if they&apos;re on HorseGPT and it&apos;s shared with them.</p>}
    </div>
  );
}
