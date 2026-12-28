import Link from "next/link";
import { getMe } from "@core/supabase/server";
import { liveNumbers } from "@core/policy/live";
import { ActionForm } from "@/components/community/action-form";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { keepGroup } from "../actions/keep-group";
import { saveGroupMore } from "../actions/save-group-more";
import { groupMore, keptOnTop } from "../data/groups";
import { membershipCard } from "../data/memberships";
import { moreSwitches } from "../data/more-switches";
import { PostResults } from "./post-results";
import { QuickForm } from "./quick-form";

const TOPIC_ROWS = 4;
const CHIP = "inline-flex min-h-12 items-center rounded-full border px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink";

/** For a group's owner and admins: topics, posts without a name, and a group for paying members. */
export async function GroupMoreForm({ id, owner }: { id: string; owner: string }) {
  const [set, on, me, { group_topics_max: most }] = await Promise.all([groupMore(id), moreSwitches(), getMe(), liveNumbers(["group_topics_max"])]);
  const mine = me?.userId === owner, plan = mine && on.members ? await membershipCard(owner) : null, box = "h-5 w-5 shrink-0 accent-[var(--color-teal)]";
  return (
    <details className="border-t border-line pt-1">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Topics{on.nameless && ", posts without a name"}{on.members && mine && ", paying members"}</summary>
      <ActionForm action={saveGroupMore} hidden={{ group: id }} submit="Save" className="pt-2">
        <div className="field"><label htmlFor="g-topics">Topics to sort posts by, one on a line (up to {most})</label><textarea id="g-topics" name="topics" rows={TOPIC_ROWS} defaultValue={set.topics.join("\n")} placeholder={"Practice days\nHauling\nFor sale"} className="input py-3" /></div>
        {on.nameless ? <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="nameless" defaultChecked={set.allow_anonymous} className={box} />Let members post without their name. Admins still see who it was.</label> : set.allow_anonymous && <input type="hidden" name="nameless" value="on" />}
        {plan || (mine && set.members_only) ? <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="members" defaultChecked={set.members_only} className={box} />Only people who pay for my monthly membership can be in this group. Anybody else is out until they join.</label> : set.members_only && <input type="hidden" name="members" value="on" />}
        {mine && on.members && !plan && !set.members_only && <p className="text-[15px] text-muted">To make this a group for paying members, <Link href="/learn/earnings">set your monthly price</Link> first.</p>}
      </ActionForm>
    </details>
  );
}

/** A group's topics as buttons, and the way to its files. */
export async function GroupTopics({ id, slug, current }: { id: string; slug: string; current?: string }) {
  const { topics } = await groupMore(id);
  if (!topics.length) return null;
  const chip = (t: string | null) => { const on = (current ?? null) === t; return <li key={t ?? ""}><Link href={t ? `/groups/${slug}?topic=${encodeURIComponent(t)}` : `/groups/${slug}`} aria-current={on ? "true" : undefined} className={cx(CHIP, on ? "border-ink bg-soft" : "border-line bg-card")}>{t ?? "All"}</Link></li>; };
  return <ul aria-label="Topics" className="flex flex-wrap gap-2">{chip(null)}{topics.map(chip)}</ul>;
}
export function TopicPosts({ id, slug, topic, before }: { id: string; slug: string; topic: string; before?: string }) {
  return <PostResults ask={{ tab: "topicof", ref: id, key: topic }} base={`/groups/${slug}?topic=${encodeURIComponent(topic)}`} q={{ before }} what="these posts" empty={<EmptyState icon="newsfeed" title={`Nothing about ${topic} yet`} action={{ label: "Write the first post", href: `/feed/new?group=${id}&topic=${encodeURIComponent(topic)}` }} />} />;
}
/** Papers shared in a group: entry forms, schedules and rules in one place. */
export function GroupFiles({ id, slug, before }: { id: string; slug: string; before?: string }) {
  return <PostResults ask={{ tab: "files", ref: id }} base={`/groups/${slug}?show=files`} q={{ before }} what="the files" empty={<EmptyState icon="file" title="No files yet" body="Add a PDF or a Word, Excel or PowerPoint file to a post in this group and it shows here." action={{ label: "Add a file", href: `/feed/new?group=${id}` }} />} />;
}

export async function KeepGroupButton({ id }: { id: string }) {
  const on = await keptOnTop(id);
  return <QuickForm action={keepGroup} hidden={{ group: id, on: on ? "0" : "1" }}><button type="submit" aria-pressed={on} className={buttonClass(on ? "gold" : "secondary", "md")}>{on ? "Kept at the top" : "Keep at the top"}</button></QuickForm>;
}
