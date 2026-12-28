"use client";
import { startTransition, useActionState, useRef, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { shareRide } from "../../actions/share-ride";
import type { CoachState } from "../../actions/share-ride";
import { Button, Icon } from "@core/ui";

import { CoachPicker } from "@/components/coaching/coach-picker";
import { VIDEO_LIMIT_BYTES, VIDEO_LIMIT_WORDS, uploadVideo } from "@/components/coaching/video-upload";

const TYPES = ["video/mp4", "video/quicktime"];

// Share a ride video with a coach: the video goes to the rider's own private folder first, then the ride is saved
// and shared with the coach picked by name.
export function ShareRideForm({ today }: { today: string }) {
  const [s, run, pending] = useActionState<CoachState, FormData>(shareRide, {});
  const [upErr, setUpErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState("");
  const [type, setType] = useState<"human" | "ai" | "both">("human");
  const pathRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLInputElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUpErr(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("video");
    if (!pathRef.current?.value) {
      if (!(file instanceof File) || file.size === 0) { setUpErr("Pick a video of your ride."); return; }
      if (!TYPES.includes(file.type)) { setUpErr("Pick an MP4 or MOV video."); return; }
      if (file.size > VIDEO_LIMIT_BYTES) { setUpErr(`That video is over ${VIDEO_LIMIT_WORDS}. Trim it to the part you want help with, then try again.`); return; }
      setBusy(true);
      try {
        const sb = supabaseBrowser();
        const { data } = await sb.auth.getUser();
        if (!data.user) throw new Error("Sign in again to share.");
        const ext = file.type === "video/quicktime" ? "mov" : "mp4";
        const path = `user/${data.user.id}/coaching/${crypto.randomUUID()}.${ext}`;
        await uploadVideo(sb, path, file, (m) => setProg(m));
        pathRef.current!.value = path;
      } catch (err) {
        setUpErr(err instanceof Error ? err.message : "The video didn't upload. Try again.");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    const send = new FormData(form);
    send.delete("video");
    send.set("video_path", pathRef.current!.value);
    if (s.logId && logRef.current) send.set("log_id", s.logId);
    startTransition(() => run(send));
  }

  const err = upErr ?? s.error;
  return (
    <form onSubmit={onSubmit} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <input ref={pathRef} type="hidden" name="video_path" defaultValue="" />
      <input ref={logRef} type="hidden" name="log_id" defaultValue={s.logId ?? ""} />
      <h2 className="text-[19px]">Share a ride video</h2>
      {err && <p role="alert" className="error-box">{err}</p>}
      <div className="field">
        <label htmlFor="r-video">Video of your ride</label>
        <input id="r-video" name="video" type="file" accept="video/mp4,video/quicktime" className="input py-3" aria-describedby="r-video-hint" />
        <p id="r-video-hint" className="hint">MP4 or MOV, up to {VIDEO_LIMIT_WORDS} (about 6 minutes of phone video). Only you and the coaches you pick can watch it.</p>
      </div>
      <div className="field">
        <label htmlFor="r-what">What was the ride?</label>
        <input id="r-what" name="what" className="input" required maxLength={500} placeholder="For example: Pattern 4 practice" />
      </div>
      <div className="field">
        <label htmlFor="r-date">Day of the ride</label>
        <input id="r-date" name="on_date" type="date" className="input" defaultValue={today} max={today} />
      </div>
      <div className="field">
        <label htmlFor="r-notes">Your notes <span className="font-normal text-muted">(only you see these)</span></label>
        <textarea id="r-notes" name="notes" className="input" rows={3} maxLength={4000} placeholder="What felt good, what didn't" />
      </div>
      <fieldset className="field">
        <legend className="font-semibold">Who coaches this ride?</legend>
        {([["human", "A person (my coach)"], ["ai", "The AI coach"], ["both", "My coach and the AI coach"]] as const).map(([v, t]) => (
          <label key={v} className="flex min-h-12 items-center gap-3 font-normal">
            <input type="radio" name="coach_type" value={v} checked={type === v} onChange={() => setType(v)} className="h-5 w-5" />{t}
          </label>
        ))}
        {type !== "human" && <p className="hint">The AI coach reads your notes (never the video) and answers in the chat. Open the ride after saving and tap Get AI feedback.</p>}
      </fieldset>
      {type !== "ai" && <CoachPicker idPrefix="r-coach" />}
      {type !== "ai" && (
        <div className="field">
          <label htmlFor="r-note">Note to your coach <span className="font-normal text-muted">(optional)</span></label>
          <textarea id="r-note" name="note" className="input" rows={2} maxLength={500} placeholder="What should they watch for?" />
        </div>
      )}
      <Button type="submit" variant="primary" icon="video" disabled={busy || pending} className="sm:justify-self-start">
        {busy ? (prog || "Uploading the video…") : pending ? "Saving…" : type === "ai" ? "Save my ride" : "Share with my coach"}
      </Button>
      <p className="flex gap-2 text-[14.5px] text-muted"><Icon name="lock" size={18} className="mt-0.5 shrink-0" />You can stop sharing any time. GPS routes are never shared.</p>
    </form>
  );
}
