"use client";
import { useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { clipType } from "../../domain/reel";
import { recordClip } from "./record";
import { makeRig } from "./rig";
import type { ReelLook, ReelRun, RunEdit } from "./types";

type Props = { runs: ReelRun[]; look: ReelLook; edits: Record<string, RunEdit>; soundOn: boolean; songUrl: string | null; canShare: boolean };
type Clip = { url: string; file: File; sharable: boolean };

const canRecord = () => typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && clipType((t) => MediaRecorder.isTypeSupported(t)) !== null;

export function MakeClip({ runs, look, edits, soundOn, songUrl, canShare }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stop = useRef<AbortController | null>(null);
  const supported = useBrowserValue(canRecord, true);
  const [progress, setProgress] = useState<number | null>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  async function make() {
    const at = canvas.current;
    if (!at) return;
    setError(null); setClip(null); setProgress(0);
    const control = new AbortController();
    stop.current = control;
    const away = () => { if (document.hidden) control.abort(new Error("The clip stopped because this screen was left. Keep it open and try again.")); };
    document.addEventListener("visibilitychange", away);
    let rig: ReturnType<typeof makeRig> | null = null;
    try {
      rig = makeRig(runs.map((r) => r.url), soundOn, songUrl);
      const { blob, ext } = await recordClip({ rig, canvas: at, runs, look, edits, signal: control.signal, onProgress: setProgress });
      const file = new File([blob], `horsegpt-runs.${ext}`, { type: blob.type });
      setClip({ url: URL.createObjectURL(file), file, sharable: canShare && Boolean(navigator.canShare?.({ files: [file] })) });
    } catch (e) {
      // A cancel by the member needs no message.
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof Error ? e.message : "The clip couldn't be made. Try again.");
    } finally {
      document.removeEventListener("visibilitychange", away);
      rig?.close();
      setProgress(null);
    }
  }

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Sharing didn't work. Download the clip and share it from your photos.");
    }
  }

  if (!supported) return <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">This browser can&apos;t make a video clip. Try the newest Chrome or Safari on this phone or computer.</p>;
  return (
    <section aria-label="Make the clip" className="grid gap-3">
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
      <canvas ref={canvas} aria-hidden="true" className={cx("w-full max-w-[240px] rounded-[12px] bg-ink", !busy && "hidden")} />
      {busy ? (
        <div role="status" aria-live="polite" className="grid gap-2">
          <p className="font-semibold">Making the clip, {Math.round(progress * 100)}% done. Keep this screen open.</p>
          <progress className="w-full" max={1} value={progress} />
          <div><Button onClick={() => stop.current?.abort()}>Cancel</Button></div>
        </div>
      ) : (
        <div><Button variant="primary" icon="video" onClick={() => void make()}>{clip ? "Make the clip again" : "Make the clip"}</Button></div>
      )}
      {clip && (
        <div className="grid gap-3">
          <h2 className="text-[19px]">Your clip</h2>
          <video src={clip.url} controls playsInline aria-label="Your finished clip" className="max-h-[70vh] w-full max-w-[360px] rounded-[12px] bg-ink" />
          <div className="flex flex-wrap gap-2">
            <a href={clip.url} download={clip.file.name} className={buttonClass("primary", "md")}>Download</a>
            {clip.sharable && <Button onClick={() => void share(clip.file)}>Share from this phone</Button>}
          </div>
          <p className="text-[15px] text-muted">{canShare ? "Nothing was uploaded. The clip stays on this phone until you share it." : "Nothing was uploaded. Riders under 13 need a parent linked before sharing."}</p>
        </div>
      )}
    </section>
  );
}
