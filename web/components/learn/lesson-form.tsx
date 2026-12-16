"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { addLesson } from "@/app/(app)/learn/actions";
import { FILE_KINDS, LIMITS, fileProblem } from "@/lib/learn-core";
import { uploadLearnFile } from "./upload";

// Course authors add a lesson: text (read aloud for free), an optional audio recording and an optional YouTube/Vimeo video.
export function LessonForm({ courseId, courseSlug }: { courseId: string; courseSlug: string }) {
  const id = useId();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [minutes, setMinutes] = useState(5);
  const [video, setVideo] = useState("");
  const [audio, setAudio] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    let audioPath: string | null = null;
    if (audio) {
      const up = await uploadLearnFile(audio, audio.name, "audio", "audio");
      if ("error" in up) { setError(up.error); setBusy(false); return; }
      audioPath = up.path;
    }
    const r = await addLesson({ courseId, courseSlug, title, body, minutes, videoUrl: video, audioPath }).catch(() => ({ error: "The lesson didn't save. Try again." }));
    if ("href" in r && r.href) { router.push(r.href); router.refresh(); return; }
    setError(r.error ?? "The lesson didn't save. Try again.");
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="grid gap-4" aria-busy={busy}>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        <div className="field">
          <label htmlFor={`${id}-t`}>Lesson name</label>
          <input id={`${id}-t`} className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.lessonTitle} required />
        </div>
        <div className="field">
          <label htmlFor={`${id}-m`}>Minutes to read</label>
          <input id={`${id}-m`} type="number" inputMode="numeric" min={1} max={120} className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-b`}>Lesson text</label>
        <textarea id={`${id}-b`} rows={10} className="input resize-y py-3 leading-7" value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.lessonBody} required
          aria-describedby={`${id}-bh`} />
        <p id={`${id}-bh`} className="hint">Your own words only. Start a line with &ldquo;- &rdquo; for a list, and put **two stars** around words to make them bold. For health topics, say when to ask the vet.</p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-v`}>YouTube or Vimeo link (optional)</label>
        <input id={`${id}-v`} type="url" inputMode="url" className="input" value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-a`}>Audio recording of this lesson (optional)</label>
        <input id={`${id}-a`} type="file" accept={FILE_KINDS.audio.types.join(",")} className="input py-2.5"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            const p = f ? fileProblem("audio", f) : null;
            setError(p);
            setAudio(p ? null : f);
          }} aria-describedby={`${id}-ah`} />
        <p id={`${id}-ah`} className="hint">MP3, M4A or similar, up to 50 MB. Without one, members can still press Listen to have the text read aloud.</p>
      </div>
      {error && <p role="alert" className="error-box">{error}</p>}
      <Button type="submit" variant="primary" icon="plus" disabled={busy} className="w-full sm:w-auto sm:justify-self-start">{busy ? "Saving…" : "Add lesson"}</Button>
    </form>
  );
}
