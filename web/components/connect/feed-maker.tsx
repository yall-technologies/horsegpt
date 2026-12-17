"use client";
import { useActionState, useState } from "react";
import { createFeedAction, type FeedResult } from "@/app/(app)/connect/actions";
import { Button } from "@/components/ui";
import { Note, Submit } from "@/components/travel/ui";

// Make a private calendar link and copy it (shown once).
export function FeedMaker() {
  const [s, run] = useActionState<FeedResult, FormData>(createFeedAction, null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-3">
      <form action={run} className="flex flex-wrap items-end gap-2">
        <div className="field min-w-[200px] flex-1">
          <label htmlFor="feed-label">Name this link (optional)</label>
          <input id="feed-label" name="label" maxLength={60} placeholder="For example: Google on my phone" className="input min-h-12" />
        </div>
        <Submit busy="Making…" icon="link" variant="secondary">Make a calendar link</Submit>
      </form>
      <Note result={s} />
      {s?.ok && s.url && (
        <div className="grid gap-2 rounded-[12px] border border-line bg-side p-3">
          <label htmlFor="feed-url" className="font-semibold">Your private calendar link</label>
          <input id="feed-url" readOnly value={s.url} className="input min-h-12 font-mono text-[14px]" onFocus={(e) => e.currentTarget.select()} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" icon={copied ? "check" : "copy"} onClick={async () => {
              try { await navigator.clipboard.writeText(s.url!); setCopied(true); } catch { setCopied(false); }
            }}>{copied ? "Copied" : "Copy link"}</Button>
            <a href={s.url.replace(/^https?:/, "webcal:")} className="btn btn-secondary min-h-12 no-underline">Open in my calendar app</a>
          </div>
          <p className="text-[14.5px] text-muted">Anyone with this link can see your HorseGPT calendar, so keep it private. Turn it off below any time.</p>
        </div>
      )}
    </div>
  );
}
