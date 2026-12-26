"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

/** Copy the run's address, or hand it to the phone's share sheet. Only people allowed to see the run can open it. */
export function ShareBar({ logId }: { logId: string }) {
  const [said, setSaid] = useState("");
  const link = () => `${window.location.origin}/video/${logId}`;
  async function copy() {
    try { await navigator.clipboard.writeText(link()); setSaid("Link copied."); }
    catch { setSaid(`This browser wouldn't copy. The link is ${link()}`); }
  }
  async function share() {
    if (typeof navigator.share !== "function") { await copy(); return; }
    try { await navigator.share({ title: "HorseGPT run", url: link() }); }
    catch { /* the share sheet was closed */ }
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button icon="copy" onClick={() => void copy()}>Copy link</Button>
        <Button icon="share" onClick={() => void share()}>Share</Button>
      </div>
      <p className="text-[14px] text-muted">The link opens only for people who are allowed to see this run.</p>
      <p role="status" aria-live="polite" className="break-all">{said}</p>
    </div>
  );
}
