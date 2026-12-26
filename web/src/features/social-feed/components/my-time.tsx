import { buttonClass } from "@core/ui/button";
import { setBreak } from "../actions/set-break";
import { myTime } from "../data/moments";
import { LocalDay } from "./local-day";
import { QuickForm } from "./quick-form";

const MINUTE = 60;
const CHOICES = [{ c: 0, label: "Never" }, { c: 15, label: "After 15 minutes" }, { c: 30, label: "After 30 minutes" }, { c: 45, label: "After 45 minutes" }, { c: 60, label: "After an hour" }, { c: 120, label: "After 2 hours" }];

/** How long I had the feed open each day this week, and a reminder to take a break. Only I see it. */
export async function MyTime({ minutes }: { minutes: number }) {
  const { rows } = await myTime(), most = Math.max(MINUTE, ...rows.map((d) => d.seconds)), streak = rows[0]?.streak ?? 0;
  return (
    <section aria-labelledby="time-h" className="grid gap-3"><h2 id="time-h" className="text-[18px]">My time on the feed</h2>
      {rows.length === 0 ? <p className="text-muted">Nothing counted yet.</p> : <ul className="grid gap-1.5">{rows.map((d) => <li key={d.on_day} className="grid grid-cols-[7rem_1fr_4rem] items-center gap-2 text-[15px]"><LocalDay day={d.on_day} /><meter min={0} max={most} value={d.seconds} aria-label={`${Math.round(d.seconds / MINUTE)} minutes`} className="h-3 w-full" /><span className="num text-right">{Math.round(d.seconds / MINUTE)} min</span></li>)}</ul>}
      {streak > 1 && <p className="text-[15px] text-muted">You&rsquo;ve looked in <span className="num">{streak}</span> days in a row.</p>}
      <QuickForm action={setBreak} hidden={{}}><label htmlFor="break-min" className="font-semibold">Remind me to take a break</label>
        <div className="flex gap-2"><select id="break-min" name="minutes" defaultValue={minutes} className="input min-h-12 min-w-0 flex-1">{CHOICES.map(({ c, label }) => <option key={c} value={c}>{label}</option>)}</select><button type="submit" className={buttonClass("secondary", "sm")}>Save<span className="sr-only"> the reminder</span></button></div></QuickForm>
    </section>
  );
}
