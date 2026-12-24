"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClass } from "@core/ui";
import { saveVideo } from "@/app/(app)/learn/actions";
import { FILE_KINDS, LIMITS, TOPICS, fileProblem, parseVideoUrl, providerLabel } from "@/lib/learn-core";
import type { Barn } from "@/lib/data/learn";
import { ShareWith } from "./share-with";
import { progressWords } from "@core/uploads";
import { uploadLearnFile } from "./upload";

// Add a training video: paste a YouTube or Vimeo link, or upload your own video file.
export function VideoForm({ barns, courses }: { barns: Barn[]; courses: { id: string; title: string }[] }) {
  const id = useId();
  const router = useRouter();
  const [how, setHow] = useState<"link" | "file">("link");
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [topic, setTopic] = useState("general");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [course, setCourse] = useState("");
  const [barn, setBarn] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const parsed = link.trim() ? parseVideoUrl(link) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    let filePath: string | null = null;
    if (how === "file") {
      if (!file) { setError("Pick a video file."); setBusy(false); return; }
      const up = await uploadLearnFile(file, file.name, "video", "video", (part, waiting) => setProgress(progressWords("the video", part, waiting)));
      setProgress("");
      if ("error" in up) { setError(up.error); setBusy(false); return; }
      filePath = up.path;
    }
    const r = await saveVideo({ title, about, topic, link: how === "link" ? link : "", filePath, courseId: course, barnId: barn })
      .catch(() => ({ error: "The video didn't save. Try again." }));
    if ("href" in r && r.href) { router.push(r.href); router.refresh(); return; }
    setError(r.error ?? "The video didn't save. Try again.");
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={busy}>
      <div className="field">
        <label htmlFor={`${id}-t`}>Title</label>
        <input id={`${id}-t`} className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title} required />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[15px] font-semibold">Where is the video?</legend>
        {([["link", "A YouTube or Vimeo link"], ["file", "A video file on this phone or computer"]] as const).map(([v, l]) => (
          <label key={v} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
            <input type="radio" name="how" value={v} checked={how === v} onChange={() => setHow(v)} className="h-5 w-5 accent-[var(--color-teal)]" />
            <span className="font-semibold">{l}</span>
          </label>
        ))}
      </fieldset>
      {how === "link" ? (
        <div className="field">
          <label htmlFor={`${id}-l`}>Video link</label>
          <input id={`${id}-l`} type="url" inputMode="url" className="input" value={link} onChange={(e) => setLink(e.target.value)} required
            placeholder="https://www.youtube.com/watch?v=…" aria-describedby={`${id}-lh`} aria-invalid={Boolean(link.trim()) && !parsed} />
          <p id={`${id}-lh`} className="hint" aria-live="polite">
            {link.trim() ? (parsed ? `${providerLabel(parsed.provider)} video found.` : "That isn't a YouTube or Vimeo link we can play yet.") : "Copy it from the video's Share button. It plays without tracking cookies."}
          </p>
        </div>
      ) : (
        <div className="field">
          <label htmlFor={`${id}-f`}>Video file</label>
          <input id={`${id}-f`} type="file" accept={FILE_KINDS.video.types.join(",")} className="input py-2.5"
            onChange={(e) => { const f = e.target.files?.[0] ?? null; const p = f ? fileProblem("video", f) : null; setError(p); setFile(p ? null : f); }}
            aria-describedby={`${id}-fh`} />
          <p id={`${id}-fh`} className="hint">MP4, MOV or WebM, up to 200 MB. Big videos take longer on a weak signal.</p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor={`${id}-topic`}>Topic</label>
          <select id={`${id}-topic`} className="input" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-c`}>Part of one of your courses (optional)</label>
          <select id={`${id}-c`} className="input" value={course} onChange={(e) => setCourse(e.target.value)} disabled={!courses.length}>
            <option value="">{courses.length ? "Not part of a course" : "You have no courses yet"}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-a`}>What it shows (optional)</label>
        <textarea id={`${id}-a`} rows={3} className="input resize-y py-3" value={about} onChange={(e) => setAbout(e.target.value)} maxLength={LIMITS.about} />
      </div>
      <ShareWith barns={barns} value={barn} onChange={setBarn} />
      {error && <p role="alert" className="error-box">{error}</p>}
      <div className="flex flex-wrap gap-3">
        {progress && <p role="status" className="notice">{progress}</p>}
        <Button type="submit" variant="primary" disabled={busy} className="w-full sm:w-auto">{busy ? "Saving…" : "Save video"}</Button>
        <Link href="/learn/videos" className={buttonClass("ghost", "md", "w-full sm:w-auto")}>Cancel</Link>
      </div>
    </form>
  );
}
