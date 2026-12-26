"use client";
import { startTransition, useActionState, useRef, useState } from "react";
import { uploadVideo, videoProblem } from "@/components/video/media";
import { Button } from "@core/ui";
import { addVideo } from "../actions/add-video";
import { MARK, TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import { ResultPicker, type ResultChoice } from "./result-picker";
import { Said } from "./said";

/** Add a video to a horse, from the phone or by link. A file goes straight from the phone to the member's own folder, then it is saved on the horse. */
export function VideoForm({ animalId, results, today }: { animalId: string; results: ResultChoice[]; today: string }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(addVideo, null);
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState<number | null>(null);
  const kept = useRef<{ file: File; path: string } | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const typed = new FormData(e.currentTarget);
    const file = typed.get("file");
    typed.delete("file");
    setProblem("");
    const picked = file instanceof File && file.size > 0;
    if (!picked && String(typed.get("link") ?? "").trim()) return startTransition(() => save(typed));
    if (!picked) return setProblem("Pick a video first, or paste a link.");
    typed.delete("link");
    const wrong = videoProblem(file);
    if (wrong) return setProblem(wrong);
    try {
      if (kept.current?.file.name !== file.name || kept.current.file.size !== file.size) { setSent(0); kept.current = { file, path: await uploadVideo(file, setSent) }; }
      typed.set("path", kept.current.path);
      startTransition(() => save(typed));
    } catch (err) { setProblem(err instanceof Error ? err.message : "The video didn't send. Try again."); }
    setSent(null);
  }
  const busy = saving || sent !== null;
  return (
    <form onSubmit={submit} className="grid gap-3 p-4 pt-1 sm:grid-cols-2">
      <input type="hidden" name="animal" value={animalId} />
      <div className="field sm:col-span-2"><label htmlFor="video-file">Video</label><input id="video-file" name="file" type="file" accept="video/mp4,video/quicktime" className="input py-3" /></div>
      <div className="field sm:col-span-2"><label htmlFor="video-link">Or paste a link <span className="font-normal text-muted">YouTube or Vimeo</span></label><input id="video-link" name="link" type="url" inputMode="url" autoComplete="off" placeholder="https://" className="input min-h-12" /></div>
      <div className="field sm:col-span-2"><label htmlFor="video-what">What it shows</label><input id="video-what" name="what" maxLength={TEXT.video} autoComplete="off" placeholder="For example: Finals run" className="input min-h-12" /></div>
      <div className="field"><label htmlFor="video-day">Day it was filmed</label><input id="video-day" name="day" type="date" max={today} defaultValue={today} className="input min-h-12" /></div>
      <ResultPicker id="video-result" results={results} />
      <Button type="submit" variant="primary" disabled={busy} className="max-sm:w-full sm:justify-self-start">{sent !== null ? `Sending ${Math.round(sent * MARK.whole)}%…` : saving ? "Saving…" : "Add video"}</Button>
      <div className="sm:col-span-2">{problem ? <p role="alert" className="error-box">{problem}</p> : <Said s={s} />}</div>
    </form>
  );
}
