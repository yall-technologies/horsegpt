import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { AUDIENCES } from "@/lib/social-core";
import { buttonClass } from "@core/ui/button";
import { clearHistory } from "../actions/clear-history";
import { savePrefs } from "../actions/save-prefs";
import { setChoice } from "../actions/set-choice";
import { myFeedChoices, mySocialPrefs, type FeedChoice } from "../data/people";
import { FeedFrame } from "./feed-frame";
import { LocalTime } from "./local-time";
import { MyTime } from "./my-time";
import { WhoCommentsSelect } from "./post-options";
import { QuickForm } from "./quick-form";

const START = new Set(["everyone", "followers", "friends", "only_me"]);
const GROUPS: { choice: FeedChoice["choice"]; title: string; undo: string }[] = [
  { choice: "favorite", title: "My favorites", undo: "Take off" },
  { choice: "follow_topic", title: "Topics I follow", undo: "Unfollow" }, { choice: "more_topic", title: "Topics I want more of", undo: "Take back" }, { choice: "less_topic", title: "Topics I want less of", undo: "Take back" },
  { choice: "snooze", title: "Taking a break from", undo: "Show again" }, { choice: "hide", title: "Not showing me", undo: "Show again" }, { choice: "restrict", title: "Limited on my posts", undo: "Stop limiting" },
];
const Check = ({ name, on, children }: { name: string; on: boolean; children: string }) => (
  <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} defaultChecked={on} className="h-5 w-5 accent-[var(--color-teal)]" />{children}</label>
);

function Choices({ rows }: { rows: FeedChoice[] }) {
  return GROUPS.map((g) => {
    const mine = rows.filter((c) => c.choice === g.choice);
    return mine.length === 0 ? null : (
      <section key={g.choice} aria-labelledby={`c-${g.choice}`} className="grid gap-2">
        <h2 id={`c-${g.choice}`} className="text-[18px]">{g.title}</h2>
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {mine.map((c) => (
            <li key={c.target} className="flex items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{c.name}</span>{c.until && <span className="block text-[14.5px] text-muted">Until <LocalTime at={c.until} /></span>}</span>
              <QuickForm action={setChoice} hidden={{ choice: c.choice, kind: c.target_kind, target: c.target, on: "0" }}><button type="submit" className={buttonClass("secondary", "sm")}>{g.undo}</button></QuickForm>
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

/** How my new posts start, what I told my feed, and the way to everything else I can clear or change. */
export async function SettingsPage() {
  const [prefs, choices] = await Promise.all([mySocialPrefs(), myFeedChoices()]);
  return (
    <FeedFrame title="Feed settings">
      <ActionForm action={savePrefs} submit="Save" className="rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 className="text-[18px]">How my new posts start</h2>
        <div className="field"><label htmlFor="pref-audience">Who can see them</label>
          <select id="pref-audience" name="audience" defaultValue={prefs.audience} className="input min-h-12">{AUDIENCES.filter((a) => START.has(a.value)).map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></div>
        <div className="field"><label htmlFor="pref-comments">Who can comment</label><WhoCommentsSelect id="pref-comments" name="who_comments" value={prefs.who_comments} /></div>
        <Check name="hide_counts" on={prefs.hide_counts}>Hide reaction counts on my posts from others</Check>
        <h2 className="text-[18px]">Videos</h2>
        <Check name="play_next" on={prefs.play_next}>Go on to the next video by itself</Check>
      </ActionForm>
      {choices.rows.length === 0 ? <p className="text-muted">You haven&rsquo;t hidden anybody or followed a topic yet. Use the three dots on a post.</p> : <Choices rows={choices.rows} />}
      <section aria-labelledby="hist-h" className="grid gap-2">
        <h2 id="hist-h" className="text-[18px]">Videos I watched</h2>
        <div className="flex flex-wrap gap-2"><Link href="/feed/history" className={buttonClass("secondary", "sm")}>See the list</Link>
          <QuickForm action={clearHistory} hidden={{}}><button type="submit" className={buttonClass("secondary", "sm")}>Clear it</button></QuickForm></div>
      </section>
      <MyTime minutes={prefs.break_minutes} />
      <p className="flex flex-wrap gap-x-5"><Link href="/feed/people" className="inline-flex min-h-12 items-center font-semibold">My people and lists</Link><Link href="/notifications/settings" className="inline-flex min-h-12 items-center font-semibold">Notifications</Link><Link href="/safety" className="inline-flex min-h-12 items-center font-semibold">Blocked and muted</Link></p>
    </FeedFrame>
  );
}
