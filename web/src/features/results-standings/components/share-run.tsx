"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

// W48 Share (R31): shares the card picture where the phone can, else the link; if the picture can't be made the
// link is shared instead (degraded state), and on a laptop the link is copied.
export function ShareRun({ resultId, link, title }: { resultId: string; link: string; title: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const share = async () => {
    const url = new URL(link, window.location.origin).toString();
    try {
      const res = await fetch(`/api/results/card?id=${resultId}`);
      const file = res.ok ? new File([await res.blob()], "horsegpt-run.png", { type: "image/png" }) : null;
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title, url }); return; }
      if (typeof navigator.share === "function") { await navigator.share({ title, url }); return; }
      await navigator.clipboard.writeText(url);
      setMsg("Link copied.");
    } catch {
      setMsg("Sharing was cancelled or isn't available here.");
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Button size="sm" icon="share" onClick={share}>Share</Button>
      {msg ? <span role="status" className="text-[14px] text-muted">{msg}</span> : null}
    </span>
  );
}
