"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import type { VideoRules } from "../../domain/run-types";
import { GuideOverlay } from "./guide-overlay";
import { useCamera, type CameraState } from "./use-camera";
import { useRecorder, type Recording } from "./use-recorder";
import { useVoiceGo } from "./use-voice-go";

const SHORT_S = 3, MIDDLE_S = 5, LONG_S = 10;

const COUNTDOWNS = [0, SHORT_S, MIDDLE_S, LONG_S];
const TROUBLE: Partial<Record<CameraState, string>> = {
  refused: "The camera is not allowed. On an iPhone, open Settings, then your browser, then Camera, and pick Allow. On Android, tap the lock beside the web address, then Permissions, and allow the camera. Then turn the camera on again. You can also add a video from this phone below.",
  missing: "No camera was found here. Film with your phone's camera, then add the video below.",
  failed: "The camera didn't start. Close other apps that use it and try again, or add a video from this phone below.",
};

type Props = { rules: VideoRules; turns: [number, number][]; onRecorded: (r: Recording, fps: number | null) => void };

export function Camera({ rules, turns, onRecorded }: Props) {
  const id = useId();
  const { state, stream, rate, start, show } = useCamera();
  const [guide, setGuide] = useState(true);
  const [countdown, setCountdown] = useState(0);
  const [voice, setVoice] = useState<"off" | "asking" | "on">("off");
  const [error, setError] = useState<string | null>(null);
  const rec = useRecorder(stream, rules, (r) => onRecorded(r, rate), setError);
  const heard = useVoiceGo(voice === "on" && rec.phase === "idle", () => { setVoice("off"); rec.start(countdown); }, () => setVoice("off"));
  const trouble = TROUBLE[state];

  if (state !== "on") {
    return (
      <div className="grid gap-3">
        {trouble && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{trouble}</p>}
        <Button variant="primary" disabled={state === "asking"} onClick={() => void start()}>{state === "asking" ? "Starting the camera…" : "Turn on the camera"}</Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-[12px] bg-ink">
        <video ref={show} autoPlay muted playsInline className="absolute inset-0 h-full w-full object-contain" aria-label="What the camera sees" />
        {guide && <GuideOverlay turns={turns} />}
        {rec.phase === "counting" && <p className="absolute inset-0 grid place-items-center text-[72px] font-bold text-white" aria-hidden="true">{rec.left}</p>}
      </div>
      <p className="text-[15px]">
        {rate ? `This camera is giving ${Math.round(rate)} pictures a second.` : "This camera doesn't say how many pictures a second it gives."}
        {rate !== null && rate < rules.minFps && ` That is under ${rules.minFps}, so a time from this video would be a rough estimate.`}
      </p>
      {guide && <p className="text-[14px] text-muted">The guide is rough. Stand behind the timer line, in the middle, hold the phone sideways, and put the dashed line on the timer line.</p>}
      <Button size="sm" variant="ghost" className="justify-self-start" aria-pressed={guide} onClick={() => setGuide((g) => !g)}>{guide ? "Hide the guide" : "Show the guide"}</Button>
      <Field label="Countdown before filming starts" htmlFor={`${id}-count`}>
        <Select id={`${id}-count`} value={countdown} disabled={rec.phase !== "idle"} onChange={(e) => setCountdown(Number(e.target.value))}>
          {COUNTDOWNS.map((s) => <option key={s} value={s}>{s === 0 ? "None" : `${s} seconds`}</option>)}
        </Select>
      </Field>
      <Button variant={rec.phase === "idle" ? "primary" : "danger"} className={cx("min-h-16 text-[19px]")} onClick={() => { setError(null); if (rec.phase === "idle") rec.start(countdown); else rec.stop(); }}>
        {rec.phase === "idle" ? "Start filming" : rec.phase === "counting" ? "Cancel" : "Stop filming"}
      </Button>
      <p role="status" aria-live="polite" className="text-[15px] font-semibold">
        {rec.phase === "counting" ? `Filming starts in ${rec.left}.` : rec.phase === "recording" ? `Filming: ${rec.seconds} seconds${rules.maxSeconds > 0 ? ` of ${rules.maxSeconds}` : ""}.` : voice === "on" ? 'Listening. Say "go" to start.' : ""}
      </p>
      {heard.can && rec.phase === "idle" && (
        voice === "asking" ? (
          <div className="grid gap-2 rounded-[12px] border border-line bg-side p-3">
            <p className="text-[15px]">Your browser may send what the microphone hears to its maker to turn it into words. Turn on starting by voice?</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={() => setVoice("on")}>Yes, listen for &quot;go&quot;</Button>
              <Button size="sm" variant="ghost" onClick={() => setVoice("off")}>No</Button>
            </div>
          </div>
        ) : (
          <Button size="sm" className="justify-self-start" onClick={() => { heard.clearProblem(); setVoice(voice === "on" ? "off" : "asking"); }}>{voice === "on" ? "Stop listening" : 'Start by saying "go"'}</Button>
        )
      )}
      {(error ?? heard.problem) && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error ?? heard.problem}</p>}
    </div>
  );
}
