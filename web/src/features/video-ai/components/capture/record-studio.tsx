"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Field } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { EmptyState } from "@core/ui/empty-state";
import { RunClockForm } from "../run-clock-form";
import { Camera } from "./camera";
import { ClipReview, type Part } from "./clip-review";
import { HandMark } from "./hand-mark";
import { PatternPicker } from "./pattern-picker";
import { PhoneCamera } from "./phone-camera";
import { useClips, type Clip } from "./use-clips";
import { useRunDetails, type FormSetup } from "./use-run-details";

type Props = FormSetup & { userId: string; findBarrels: boolean; inApp: boolean };
type Open = { id: string; how: "review" | "clock" | "hand"; part: Part | null };

export function RecordStudio({ userId, findBarrels, inApp, ...setup }: Props) {
  const id = useId();
  const { clips, problems, add, saved, drop } = useClips(setup.rules.maxMb);
  const { details, change, turns } = useRunDetails(setup);
  const [open, setOpen] = useState<Open | null>(null);
  const clip = clips.find((c) => c.id === open?.id) ?? null;
  const review = (c: Clip | undefined) => setOpen(c ? { id: c.id, how: "review", part: null } : null);
  // After one video is saved, the next one still waiting opens by itself.
  const done = (c: Clip, logId: string | null) => {
    if (!logId) { setOpen(null); return; }
    saved(c.id, logId);
    review(clips.find((other) => other.id !== c.id && !other.logId));
  };
  // The pattern picked above is also the one the timing screens start on.
  const initial = { pattern: details.pattern, size: details.size };

  if (open && clip && !clip.logId) {
    return (
      <div className="grid gap-4">
        <Button variant="ghost" className="justify-self-start" onClick={() => setOpen(null)}>Back to your videos</Button>
        <h2 className="text-[19px] break-words">{clip.file.name}</h2>
        {open.how === "review" && (
          <ClipReview key={clip.id} id={id} file={clip.file} recorded={clip.recorded} maxSeconds={setup.rules.maxSeconds}
            onTime={(part) => setOpen({ id: clip.id, how: "clock", part })} onHand={(part) => setOpen({ id: clip.id, how: "hand", part })} />
        )}
        {open.how === "clock" && (
          <>
            <Button size="sm" className="justify-self-start" onClick={() => setOpen({ ...open, how: "hand" })}>Mark start and finish by hand instead</Button>
            <RunClockForm key={clip.id} {...setup} initial={initial} clientRef={clip.id} userId={userId} findBarrels={findBarrels} file={clip.file} part={open.part} onDone={(logId) => done(clip, logId)} />
          </>
        )}
        {open.how === "hand" && <HandMark key={clip.id} {...setup} initial={initial} id={id} userId={userId} video={{ file: clip.file, ref: clip.id }} fps={clip.fps} part={open.part} onSaved={(logId) => done(clip, logId)} />}
      </div>
    );
  }
  return (
    <div className="grid gap-5">
      <section aria-label="Film a run" className="grid gap-3">
        <PatternPicker id={id} patterns={setup.patterns} details={details} change={change} />
        {inApp && <Camera rules={setup.rules} turns={turns} onRecorded={(r, fps) => review(add([r.file], true, fps)[0])} />}
        <PhoneCamera id={`${id}-film`} onFilmed={(file) => review(add([file], true)[0])} />
      </section>
      <Field label="Add from this phone" htmlFor={`${id}-add`} hint="Pick one video or several (MP4, MOV or WebM). They are handled one after another.">
        <input id={`${id}-add`} type="file" multiple accept="video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm" className="input py-2"
          onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      </Field>
      {problems.length > 0 && <div role="alert" className="grid gap-1 rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{problems.map((p, k) => <p key={k}>{p}</p>)}</div>}
      <section aria-label="Your videos" className="grid gap-3">
        <h2 className="text-[19px]">Your videos</h2>
        {clips.length === 0 ? (
          <EmptyState title="No videos yet" body="Film a run, or add one from this phone." />
        ) : (
          <ul className="grid gap-3">
            {clips.map((c) => (
              <li key={c.id} className="grid gap-2 rounded-[12px] border border-line bg-card p-3">
                <p className="font-semibold break-words">{c.file.name}</p>
                {c.logId ? <p>Saved. <Link href={`/video/${c.logId}`}>See the run</Link></p> : (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" onClick={() => review(c)}>Open</Button>
                    <form onSubmit={(e) => { e.preventDefault(); drop(c.id); }}>
                      <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-danger min-h-12" />
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
