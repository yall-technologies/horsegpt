import { ActionForm } from "@/components/breeding/action-form";
import { timeIn } from "@/lib/care-dates";
import { endAlarm } from "../actions/end-alarm";
import { takeAlarm } from "../actions/take-alarm";
import { raisedWords, sinceWords } from "../domain/watch-words";
import type { Watch } from "../domain/watches-types";

const ENDS = [["foaled", "She foaled"], ["false_alarm", "False alarm"], ["still_watching", "Not yet, keep watching"]] as const;

/** The open alarm: what happened, who has it, and how it ended. Fills the top of the screen. */
export function WatchAlarm({ watch, now, tz }: { watch: Watch & { alarm_id: string; alarm_at: string }; now: Date; tz: string }) {
  return (
    <section aria-labelledby="alarm-h" className="grid gap-4 rounded-[16px] border-4 border-error bg-error-soft px-4 py-5 md:px-6">
      <div role="alert" className="grid gap-2">
        <h1 id="alarm-h" className="text-[36px] font-bold leading-tight text-error md:text-[48px]">FOALING NOW</h1>
        <p className="text-[28px] font-bold long-text">{watch.mare_name ?? "Your mare"}</p>
      </div>
      <p className="text-[19px] num">{raisedWords(watch.alarm_source, watch.alarm_by)} {sinceWords(watch.alarm_at, now)}, at {timeIn(watch.alarm_at, tz)}.</p>
      {watch.alarm_note && <p className="rounded-[12px] border border-line bg-card px-3 py-3 text-[19px] long-text">{watch.alarm_note}</p>}
      {watch.taken_by
        ? <p className="text-[24px] font-bold long-text">{watch.taken_by} is on it</p>
        : <ActionForm action={takeAlarm} submit="I'm on it" hidden={{ alarm: watch.alarm_id }} />}
      <div className="grid gap-2">
        <h2 className="text-[19px]">How did it end?</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {ENDS.map(([as, label]) => <ActionForm key={as} action={endAlarm} submit={label} hidden={{ alarm: watch.alarm_id, as }} variant="secondary" />)}
        </div>
      </div>
    </section>
  );
}
