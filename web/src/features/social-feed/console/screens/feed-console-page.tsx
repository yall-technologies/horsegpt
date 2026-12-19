import type { Metadata } from "next";
import Link from "next/link";
import { Button, PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { myPostAudience } from "../../settings/prefs-data";
import { LoadFailed } from "../../posts/states";
import { myScheduled, type Scheduled } from "../console-data";
import { cancelScheduledAction } from "../console-actions";
import { ScheduleForm } from "../console-forms";

export const feedConsoleMetadata: Metadata = { title: "Scheduled posts" };

const SAID: Record<Scheduled["status"], string> = { scheduled: "Goes up", posted: "Posted", canceled: "Canceled", failed: "Didn't post" };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// S10: content console. Write ahead, see what is coming, cancel before it goes up.
export async function FeedConsoleScreen() {
  const [lim, on, audience] = await Promise.all([socialLimits(), socialSwitch("social_console"), myPostAudience()]);
  const list = await myScheduled(lim.social_feed_page_size);
  return (
    <div className="mx-auto grid max-w-[680px] gap-6">
      <PageHeader title="Scheduled posts" sub="Write a post now and have it go up later." />
      {on ? <ScheduleForm audience={audience} maxChars={lim.social_post_max_chars} /> : <p className="text-muted">Scheduling is switched off right now.</p>}
      <section className="grid gap-3" aria-label="Your scheduled posts">
        <h2 className="text-[19px] font-bold">Yours</h2>
        {list.state === "missing" ? <p className="text-muted">This isn&rsquo;t switched on yet.</p>
          : list.state === "error" ? <LoadFailed what="your scheduled posts" href="/feed/console" />
          : list.rows.length === 0 ? <p className="text-muted">Nothing scheduled yet.</p>
          : (
            <ul className="grid gap-3">
              {list.rows.map((p) => (
                <li key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                  <p className="text-[14.5px] font-semibold text-muted">{SAID[p.status]} {when(p.post_at)}</p>
                  <p className="long-text">{p.body}</p>
                  {p.status === "scheduled" && (
                    <form action={cancelScheduledAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <Button type="submit" size="sm">Cancel</Button>
                    </form>
                  )}
                  {p.status === "posted" && p.post_id && <Link href={`/posts/${p.post_id}`} className="text-[14.5px] font-semibold">See the post</Link>}
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
