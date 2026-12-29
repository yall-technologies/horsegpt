import Link from "next/link";
import { clockWords } from "../domain/alert-times";
import { alertTimes } from "../data/alert-data";
import { todayOn } from "../data/today-on";
import { AlertTimesForm } from "./alert-times-form";

/** Quiet hours and the morning summary, on the notification settings screen. */
export async function AlertTimesCard() {
  if (!(await todayOn())) return null;
  const { times, failed } = await alertTimes();
  if (!times && !failed) return null;
  return (
    <section id="alert-times" aria-labelledby="h-alert-times" className="mt-6 grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="h-alert-times">Quiet hours and morning summary</h2>
      {times ? <AlertTimesForm t={times} /> : <p role="alert">This part didn&apos;t load. It may be a weak signal. <Link href="/notifications/settings">Try again</Link>.</p>}
    </section>
  );
}

/** One line on Reminders: what is set now, and where to change it. */
export async function AlertTimesSummary() {
  const { times } = await alertTimes();
  return (
    <>
      <span className="font-semibold">Quiet hours:</span> {times?.quietOn ? <>{clockWords(times.quietFrom)} <span>to</span> {clockWords(times.quietTo)}.</> : <span>off.</span>}{" "}
      <span className="font-semibold">Morning summary:</span> {times?.morningOn ? <>{clockWords(times.morningAt)}, <span>on days with something due.</span></> : <span>off.</span>}{" "}
      <Link href="/notifications/settings#alert-times">Change these</Link>
    </>
  );
}
