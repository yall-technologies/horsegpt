import { EventForm } from "@/components/events/event-form";
import { Field, Select } from "@/components/care/fields";
import { clock, when } from "@/lib/events-core";
import { fmtTime } from "@/lib/producer-core";
import { getTz } from "@core/config/tz";
import { siteUrl } from "@core/email/send";
import { readLiveFlag } from "@core/policy/live-flag";
import { setTimerAction } from "../actions/set-timer";
import { eventTimers, type TimerReading } from "../data/timers";
import { timerProblem } from "../domain/timer-reads";
import { PairTimerForm } from "./pair-timer-form";
import { Line } from "./section";

const KIND: Record<string, string> = { start: "Start", split: "Split", finish: "Finish", reset: "Reset" };
const EXAMPLE = `{"reads":[
 {"id":"run-12-start","kind":"start","at":"2027-01-09T15:04:05Z"},
 {"id":"run-12-split-1","kind":"split","split":1,"seconds":5.123},
 {"id":"run-12-finish","kind":"finish","seconds":15.234}
]}`;
const reading = (r: TimerReading) => [KIND[r.kind] ?? r.kind, r.split_no, r.seconds == null ? null : `${fmtTime(r.seconds)} seconds`].filter(Boolean).join(" ");

/** Show office: laser timers, what each one is timing, and what came in last. */
export async function TimerCard({ eventId, classes }: { eventId: string; classes: { id: string; name: string }[] }) {
  if (!(await readLiveFlag("event_timers"))) return null;
  const [{ timers, reads, failed }, tz, site] = await Promise.all([eventTimers(eventId), getTz(), siteUrl()]);
  const names = new Map(timers.map((t) => [t.id, t.name]));
  return (
    <section aria-labelledby="timers-h" className="grid gap-3">
      <h2 id="timers-h">Timers</h2>
      {failed ? <Line>Timers didn&apos;t load. Refresh the page.</Line> : !timers.length && <Line>No timer paired yet.</Line>}
      <ul className="grid gap-2">{timers.map((t) => (
        <li key={t.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
          <p className="long-text font-semibold">{t.name}{t.arena ? ` · ${t.arena}` : ""}</p>
          <p className="long-text text-[15px]">{classes.find((c) => c.id === t.class_id)?.name ?? "No class picked"}</p>
          <p className="text-[15px] text-muted">{t.last_seen_at ? `Last heard from ${when(t.last_seen_at, tz)}` : "Not heard from yet"}</p>
          {t.last_problem && <p role="alert" className="long-text text-[15px] text-error">{timerProblem(t.last_problem)}</p>}
          <EventForm key={t.class_id ?? ""} action={setTimerAction} hidden={{ timer: t.id }} submit={<>Save class<span className="sr-only"> for {t.name}</span></>} variant="secondary" size="sm">
            <Field label="Class it is timing" htmlFor={`tc-${t.id}`}>
              <Select id={`tc-${t.id}`} name="class" defaultValue={t.class_id ?? ""}><option value="">No class</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
          </EventForm>
          <EventForm action={setTimerAction} hidden={{ timer: t.id, stop: "1" }} inline size="sm" variant="ghost" submit={<>Stop using this timer<span className="sr-only">: {t.name}</span></>} />
        </li>))}</ul>
      {reads.length > 0 && (
        <div className="grid gap-1">
          <h3>Last readings</h3>
          <ul className="grid gap-1 text-[15px]">{reads.map((r) => <li key={r.id} className="long-text num">{clock(r.created_at, tz)} · {names.get(r.timer_id) ?? "Stopped timer"} · {reading(r)}</li>)}</ul>
        </div>
      )}
      <PairTimerForm eventId={eventId} classes={classes} />
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">How to connect the timer</summary>
        <div className="grid gap-2 text-[15px]">
          <p>Give this to your timer company or the person who runs the timer&apos;s computer.</p>
          <p>Send each reading to this web address with the POST method:</p>
          <code className="break-all rounded-[10px] border border-line bg-side px-3 py-2">{site}/api/timers</code>
          <p>Include these two lines with it, using your own key:</p>
          <pre className="whitespace-pre-wrap break-all rounded-[10px] border border-line bg-side px-3 py-2">{"Authorization: Bearer hgt_your_key\nContent-Type: application/json"}</pre>
          <p>Example message. Give every reading its own id. A reading sent twice counts once.</p>
          <pre className="whitespace-pre-wrap break-all rounded-[10px] border border-line bg-side px-3 py-2">{EXAMPLE}</pre>
          <p>We haven&apos;t tried this with every timer brand. Send a test start and finish before the show.</p>
        </div>
      </details>
    </section>
  );
}
