"use client";
import { useState } from "react";
import { Button, buttonClass } from "@core/ui/button";
import type { ClipPlay } from "./clip-link";

/** Plays a clip here when the address is a video file. Otherwise it opens the event's own page. */
export function ClipWatch({ play, label }: { play: ClipPlay; label: string }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (!play) return <p className="text-[15px] text-muted">The event&apos;s video can&apos;t be opened.</p>;
  if (play.kind === "page") {
    return <a href={play.href} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass("secondary", "sm", "justify-self-start")}>Watch on the event&apos;s page</a>;
  }
  if (!open) return <Button size="sm" icon="video" className="justify-self-start" onClick={() => setOpen(true)}>Watch</Button>;
  return (
    <div className="grid gap-2">
      <video src={play.href} controls autoPlay playsInline aria-label={label} className="aspect-video w-full rounded-[12px] bg-ink" onError={() => setBroken(true)} />
      {broken && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">The video didn&apos;t load. <a href={play.href} target="_blank" rel="noopener noreferrer nofollow">Open it in a new tab.</a></p>}
    </div>
  );
}
