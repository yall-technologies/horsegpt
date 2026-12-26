"use client";
import { useState } from "react";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { saveLive } from "../actions/together";
import { localInput } from "../domain/together";
import { QuickForm } from "./quick-form";

const TITLE_MIN = 3;
const TITLE_MAX = 120;
const ABOUT_MAX = 1000;
const ABOUT_ROWS = 4;
const URL_MAX = 500;
const MINUTES_MIN = 5;
const MINUTES_MAX = 600;
const MINUTES_USUAL = 60;
const SEATS_MAX = 10000;

export type LiveFields = {
  id: string; title: string; about: string; startsAt: string; minutes: number; joinUrl: string; seats: number | null; courseId: string; replayUrl: string;
};

export function LiveForm({ live, courses }: { live?: LiveFields; courses: { id: string; title: string }[] }) {
  const start = useBrowserValue(() => (live ? localInput(live.startsAt) : ""), "");
  const zone = useBrowserValue(() => Intl.DateTimeFormat().resolvedOptions().timeZone, "");
  const [typed, setTyped] = useState<string | null>(null);
  const local = typed ?? start;
  const when = local ? new Date(local) : null;
  const iso = when && !Number.isNaN(when.getTime()) ? when.toISOString() : "";
  return (
    <QuickForm action={saveLive} hidden={live ? { id: live.id } : {}} label={live ? "Save changes" : "Put up the lesson"} keep>
      <input type="hidden" name="starts_at" value={iso} />
      <div className="field"><label htmlFor="live-title">Name</label>
        <input id="live-title" name="title" className="input" required minLength={TITLE_MIN} maxLength={TITLE_MAX} defaultValue={live?.title} /></div>
      <div className="field"><label htmlFor="live-about">What it&rsquo;s about (optional)</label>
        <textarea id="live-about" name="about" rows={ABOUT_ROWS} maxLength={ABOUT_MAX} className="input resize-y py-3" defaultValue={live?.about} /></div>
      <div className="field"><label htmlFor="live-when">Day and time</label>
        <input id="live-when" type="datetime-local" className="input" required value={local} onChange={(e) => setTyped(e.target.value)} aria-describedby="live-zone" />
        <p id="live-zone" className="hint">{zone ? `Your time zone: ${zone}.` : "Use your own time."}</p></div>
      <div className="field"><label htmlFor="live-minutes">How long, in minutes</label>
        <input id="live-minutes" name="minutes" type="number" inputMode="numeric" className="input" required min={MINUTES_MIN} max={MINUTES_MAX} defaultValue={live?.minutes ?? MINUTES_USUAL} /></div>
      <div className="field"><label htmlFor="live-url">Meeting link</label>
        <input id="live-url" name="join_url" type="url" className="input" required maxLength={URL_MAX} defaultValue={live?.joinUrl} aria-describedby="live-url-hint" />
        <p id="live-url-hint" className="hint">HorseGPT doesn&rsquo;t host the call. Paste a link from the meeting app you use. It starts with https://</p></div>
      <div className="field"><label htmlFor="live-seats">Seats (optional)</label>
        <input id="live-seats" name="seats" type="number" inputMode="numeric" className="input" min={1} max={SEATS_MAX} defaultValue={live?.seats ?? ""} aria-describedby="live-seats-hint" />
        <p id="live-seats-hint" className="hint">Leave it empty if there is room for everyone.</p></div>
      <div className="field"><label htmlFor="live-course">Part of a course (optional)</label>
        <select id="live-course" name="course_id" className="input" defaultValue={live?.courseId ?? ""}>
          <option value="">Not part of a course</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select></div>
      {live && (
        <div className="field"><label htmlFor="live-replay">Recording link (optional)</label>
          <input id="live-replay" name="replay_url" type="url" className="input" maxLength={URL_MAX} defaultValue={live.replayUrl} aria-describedby="live-replay-hint" />
          <p id="live-replay-hint" className="hint">A YouTube or Vimeo link to watch after the lesson.</p></div>
      )}
    </QuickForm>
  );
}
