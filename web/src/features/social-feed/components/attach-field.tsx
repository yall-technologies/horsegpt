"use client";
import { Button, buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { ATTACH_TYPES, clock } from "../domain/attachment";
import { RecordButton } from "./record-button";
import type { useAttachment } from "./use-attachment";

const VOICE_MOST = 600;
const WORD = { sound: "Sound", video: "Long video", document: "File" } as const;

/** Adds one voice note, long video or document to a post. */
export function AttachField({ on, busy, maxMb }: { on: ReturnType<typeof useAttachment>; busy: boolean; maxMb: number }) {
  const h = on.held;
  return (
    <section aria-labelledby="attach-h" className="grid gap-2">
      <h2 id="attach-h" className="text-[16.5px]">Voice note, long video or file</h2>
      {h ? (
        <div className="grid gap-2 rounded-[14px] border border-line bg-card p-3.5">
          <p className="long-text font-semibold">{WORD[h.kind]}: {h.name}{h.seconds ? ` (${clock(h.seconds)})` : ""}</p>
          {h.url && h.kind === "sound" && <audio src={h.url} controls className="w-full" aria-label="Listen to it" />}
          {h.url && h.kind === "video" && <video src={h.url} controls playsInline className="max-h-72 w-full bg-ink" aria-label="Watch it" />}
          {!busy && <Button size="sm" variant="ghost" icon="close" onClick={on.clear} className="justify-self-start">Take it off</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-2">
          <RecordButton label="Record a voice note" most={VOICE_MOST} disabled={busy} onDone={(r) => void on.take(r.blob, r.name, r.seconds)} />
          <label className={buttonClass("secondary", "sm", "cursor-pointer")}><Icon name="paperclip" size={18} />Add a file
            <input type="file" accept={ATTACH_TYPES} className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void on.take(f, f.name); e.target.value = ""; }} /></label>
        </div>
      )}
      {!h && <p className="hint text-[14.5px] text-muted">One file, up to {maxMb} MB: a sound, a video, a PDF, or a Word, Excel or PowerPoint file.</p>}
    </section>
  );
}
