"use client";
import { useState } from "react";
import { saveVideoAction } from "@/app/(app)/learn/actions";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";

// Save a video to your list. Flips at once; goes back (and says so) if the save fails.
export function SaveToggle({ videoId, saved, title, large }: { videoId: string; saved: boolean; title: string; large?: boolean }) {
  const [on, setOn] = useState(saved);
  const [msg, setMsg] = useState("");
  async function toggle() {
    const next = !on;
    setOn(next);
    const r = await saveVideoAction(videoId, next).catch(() => ({ ok: false, message: "No signal. Try again." }));
    if (!r?.ok) setOn(!next);
    setMsg(r?.ok ? r.message : `Not saved. ${r?.message ?? ""}`);
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={toggle} aria-pressed={on} aria-label={large ? undefined : `${on ? "Saved" : "Save"}: ${title}`}
        className={cx("inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border-[1.5px] px-3 font-semibold transition-colors",
          on ? "border-teal bg-teal-soft text-teal-dark" : "border-line bg-card text-ink hover:bg-soft", large && "min-h-12 px-4")}>
        <Icon name="bookmark" className={on ? "fill-current" : undefined} />
        {large ? (on ? "Saved to my list" : "Save to my list") : on ? "Saved" : "Save"}
      </button>
      <span role="status" aria-live="polite" className={msg.startsWith("Not saved") ? "text-[14px] text-error" : "sr-only"}>{msg}</span>
    </span>
  );
}
