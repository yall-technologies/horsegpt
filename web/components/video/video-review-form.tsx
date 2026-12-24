"use client";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { Chip } from "@core/ui/chip";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextArea } from "@/components/care/fields";
import { DISCIPLINES, KINDS, RIDE_FOCUS, VIDEO_AUTO_FRAMES, VISION_MAX_IMAGES, clock } from "@/lib/vision/kinds";
import { evenTimes, extractFrames, requestReview, uploadVideo, videoDuration, videoProblem } from "./media";
import { progressWords } from "@core/uploads";
import { useHydrated } from "@core/ui/use-hydrated";

export type HorseOption = { id: string; name: string };
type Phase = "idle" | "sending" | "looking";

// Ride feedback and gait check: pick a video, the horse and what you want to know. The video goes to the
// member's private folder (progress bar) while frames are taken on the phone; then ONE AI call.
export function VideoReviewForm({ kind, horses, defaultHorse }: { kind: "ride" | "gait"; horses: HorseOption[]; defaultHorse?: string }) {
  const router = useRouter();
  const id = useId();
  const info = KINDS[kind];
  const [file, setFile] = useState<File | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [horse, setHorse] = useState(defaultHorse ?? horses[0]?.id ?? "");
  const [discipline, setDiscipline] = useState("");
  const [focus, setFocus] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [saveToLog, setSaveToLog] = useState(true);
  const [logKind, setLogKind] = useState<"ride" | "run">("ride");
  const [moments, setMoments] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [framesDone, setFramesDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const player = useRef<HTMLVideoElement>(null);
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  // A video picked before the page finished loading (slow phone) still counts.
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = useHydrated();
  const pickEarly = useEffectEvent(() => {
    const f = fileInput.current?.files?.[0];
    if (f) void pick(f);
  });
  useEffect(() => { pickEarly(); }, []);

  async function pick(f: File | undefined) {
    setError(null);
    setMoments([]);
    if (!f) return;
    const problem = videoProblem(f);
    if (problem) { setError(problem); return; }
    const url = URL.createObjectURL(f);
    setFile(f);
    setSrc(url);
    try { setDuration(await videoDuration(url)); } catch (e) { setError((e as Error).message); }
  }

  function addMoment() {
    const t = Math.round((player.current?.currentTime ?? 0) * 1000);
    setMoments((m) => (m.length >= VISION_MAX_IMAGES || m.some((x) => Math.abs(x - t) < 100) ? m : [...m, t].sort((a, b) => a - b)));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file || !src) { setError("Pick a video first."); return; }
    if (kind === "ride" && !discipline) { setError("Pick the discipline, so the feedback fits what you ride."); return; }
    setPhase("sending");
    setProgress(0);
    setFramesDone(0);
    try {
      const times = moments.length ? moments : evenTimes(duration, VIDEO_AUTO_FRAMES);
      const sending = uploaded.current?.file === file ? Promise.resolve(uploaded.current.path) : uploadVideo(file, (part, held) => { setProgress(part); setWaiting(held); });
      const [path, frames] = await Promise.all([sending, extractFrames(src, times, setFramesDone)]);
      uploaded.current = { file, path };
      setPhase("looking");
      const { id: reviewId } = await requestReview({
        kind, animalId: horse || null, videoPath: path, question: question.trim() || undefined,
        ...(kind === "ride" ? { discipline, focus, saveToLog: saveToLog && Boolean(horse), logKind } : {}),
        images: frames.map((f, i) => ({ data: f.data, atMs: f.atMs, label: `Frame ${i + 1}` })),
      });
      router.push(`/video/review/${reviewId}`);
    } catch (err) {
      setError((err as Error).message);
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";
  const frameCount = moments.length || evenTimes(duration, VIDEO_AUTO_FRAMES).length;

  return (
    <form onSubmit={submit} className="grid gap-5" aria-busy={busy} data-ready={ready || undefined}>
      <section aria-labelledby={`${id}-how`} className="rounded-[16px] border border-line bg-side p-4">
        <h2 id={`${id}-how`} className="text-[17px]">How to film it</h2>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-[15px]">
          {info.guide.map((g) => <li key={g}>{g}</li>)}
        </ul>
      </section>

      <div className="field">
        <label htmlFor={`${id}-file`}>Video</label>
        <input ref={fileInput} id={`${id}-file`} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" disabled={busy}
          onChange={(e) => pick(e.target.files?.[0])}
          className="input min-h-14 py-3 text-[16px] file:mr-3 file:rounded-[10px] file:border file:border-line file:bg-soft file:px-3 file:py-2 file:font-semibold" />
        <p className="hint">MP4 or MOV, up to 500 MB. It stays private to you{kind === "ride" ? " and anyone you share the horse's training with" : ""}.</p>
      </div>

      {src && (
        <div className="grid gap-2">
          <video ref={player} src={src} controls playsInline muted className="max-h-[50vh] w-full rounded-[14px] bg-black" aria-label="Your video" />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={addMoment} disabled={busy || moments.length >= VISION_MAX_IMAGES} icon="plus">Use this moment</Button>
            {moments.length > 0 && <Button size="sm" variant="ghost" onClick={() => setMoments([])} disabled={busy}>Clear moments</Button>}
            <span className="text-[15px] text-muted">
              {moments.length
                ? `${moments.length} moment${moments.length === 1 ? "" : "s"} picked: ${moments.map(clock).join(", ")}`
                : `The AI will look at ${frameCount} moments spread through the video. Or pause and tap "Use this moment" to pick up to ${VISION_MAX_IMAGES}.`}
            </span>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Horse" htmlFor={`${id}-horse`} hint={horses.length ? undefined : "Add a horse first to save this on its record."}>
          <Select id={`${id}-horse`} value={horse} onChange={(e) => setHorse(e.target.value)} disabled={busy}>
            <option value="">No horse picked</option>
            {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </Select>
        </Field>
        {kind === "ride" && (
          <Field label="Discipline" htmlFor={`${id}-disc`}>
            <Select id={`${id}-disc`} value={discipline} onChange={(e) => setDiscipline(e.target.value)} disabled={busy} required>
              <option value="">Pick one</option>
              {DISCIPLINES.map((d) => <option key={d}>{d}</option>)}
            </Select>
          </Field>
        )}
      </div>

      {kind === "ride" && (
        <fieldset className="grid gap-2">
          <legend className="label mb-1">What do you want feedback on?</legend>
          <div className="flex flex-wrap gap-2">
            {RIDE_FOCUS.map((f) => (
              <Chip key={f} size="suggest" selected={focus.includes(f)} disabled={busy}
                onClick={() => setFocus((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}>{f}</Chip>
            ))}
          </div>
        </fieldset>
      )}

      <Field label={kind === "ride" ? "Anything else? (optional)" : "What did you notice? (optional)"} htmlFor={`${id}-q`}
        hint={kind === "gait" ? "For example: short on the left front since Tuesday." : "For example: we keep knocking the second barrel."}>
        <TextArea id={`${id}-q`} value={question} maxLength={400} onChange={(e) => setQuestion(e.target.value)} disabled={busy} />
      </Field>

      {kind === "ride" && (
        <fieldset className="grid gap-2 rounded-[14px] border border-line p-4">
          <legend className="label px-1">Training log</legend>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="h-5 w-5" checked={saveToLog && Boolean(horse)} disabled={busy || !horse} onChange={(e) => setSaveToLog(e.target.checked)} />
            <span>Save this video to the training log{horse ? "" : " (pick a horse first)"}, so you and your coach can comment on it</span>
          </label>
          {saveToLog && horse && (
            <div className="flex flex-wrap gap-4">
              {(["ride", "run"] as const).map((k) => (
                <label key={k} className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="logKind" className="h-5 w-5" checked={logKind === k} onChange={() => setLogKind(k)} disabled={busy} />
                  {k === "ride" ? "Log it as a ride" : "Log it as a run (timed)"}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {kind === "gait" && (
        <p className="rounded-[14px] border border-gold-line bg-gold-soft p-4 text-[15px]">
          <strong>This is not a diagnosis.</strong> If your horse won&apos;t put weight on a leg, has heat or swelling, or is getting worse, call your vet now instead.
        </p>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2">
          <Icon name="alert" className="mt-0.5 shrink-0 text-error" />{error}
        </p>
      )}

      {busy && (
        <div role="status" aria-live="polite" className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
          {phase === "sending" ? (
            <>
              <p className="font-semibold">{progressWords("your video", progress, waiting)}</p>
              <div className="h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-label="Video upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="text-[15px] text-muted">Taking still pictures from it: {framesDone} of {moments.length || frameCount}.</p>
            </>
          ) : (
            <p className="flex items-center gap-2 font-semibold"><span className="h-3 w-3 animate-pulse rounded-full bg-teal" aria-hidden="true" />The AI is looking at {moments.length || frameCount} moments. This takes about 20 seconds…</p>
          )}
        </div>
      )}

      <div>
        <Button type="submit" variant="primary" icon={kind === "ride" ? "video" : "eye"} disabled={busy || !file}>
          {kind === "ride" ? "Get feedback" : "Check the movement"}
        </Button>
      </div>
    </form>
  );
}
