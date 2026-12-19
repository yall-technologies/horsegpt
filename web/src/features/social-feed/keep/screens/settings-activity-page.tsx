import Link from "next/link";
import type { Metadata } from "next";
import { Icon, PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { activity, breaks, minutesByDay, quiet } from "../keep-data";
import { BreakForm, KeepTap, QuietForm } from "../keep-forms";

export const settingsActivityMetadata: Metadata = { title: "Your activity" };
const WEEK = 7;
const ISO_TIME = 5;
const KIND = { post: "You posted", reaction: "You reacted", comment: "You commented" } as const;

// C37: my activity, time used this week, break reminders, quiet hours and a download of my posts.
export async function SettingsActivityScreen() {
  const n = (await socialLimits()).social_feed_page_size;
  const [log, time, b, q] = await Promise.all([activity(n), minutesByDay(WEEK), breaks(), quiet()]);
  const total = time.rows.reduce((a, r) => a + r.minutes, 0);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/settings/feed" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed settings</Link>
      <PageHeader title="Your activity" sub="Only you see this." />
      <section className="grid gap-2"><h2>Time this week</h2>
        <p><strong className="num">{total}</strong> minutes{time.rows.length ? ` over ${time.rows.length} days` : ""}</p>
        <ul className="grid gap-1">{time.rows.map((r) => <li key={r.day} className="flex gap-3"><span className="num w-28 text-muted">{r.day}</span><span className="num">{r.minutes} min</span></li>)}</ul>
      </section>
      <section className="grid gap-2"><h2>Break reminders</h2><BreakForm after={b.break_after_minutes} daily={b.daily_minutes} /></section>
      <section className="grid gap-2"><h2>Quiet hours</h2>
        <p className="text-muted">No sounds or emails from Feed in these hours.</p>
        <QuietForm starts={q?.starts.slice(0, ISO_TIME) ?? ""} ends={q?.ends.slice(0, ISO_TIME) ?? ""} on={!!q} />
        {q && <KeepTap what="quiet_off" label="Turn quiet hours off" />}
      </section>
      <section className="grid gap-2"><h2>Recent activity</h2>
        {log.rows.length === 0 ? <p className="text-muted">Nothing yet.</p>
          : <ul className="grid gap-1">{log.rows.map((a) => <li key={`${a.kind}-${a.ref_id}`}><Link href={`/feed/${a.post_id}`} className="inline-flex min-h-11 items-center">{KIND[a.kind]} · {new Date(a.at).toLocaleDateString()}</Link></li>)}</ul>}
      </section>
      <section className="grid gap-2"><h2>Your posts</h2>
        <a href="/api/social/my-posts" download className="inline-flex min-h-12 items-center font-semibold">Download my posts</a>
      </section>
    </div>
  );
}
