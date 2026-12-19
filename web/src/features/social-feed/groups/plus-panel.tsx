import Link from "next/link";
import { socialLimits } from "../config/limits";
import { socialSwitch } from "../config/switches";
import type { GroupPage } from "./groups-data";
import { groupPlus } from "./plus-data";
import { AnswersForm, PlusPostForm } from "./plus-forms";

// Group page additions (W37): rules, join questions, channels, posting with options, and the admin link.
const chip = "inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold";

export async function GroupPlusPanel({ g, channel }: { g: GroupPage; channel: string | null }) {
  const [p, L, anonOn] = await Promise.all([groupPlus(g.id), socialLimits(), socialSwitch("social_group_anonymous")]);
  const member = g.my_status === "active";
  const admin = g.my_role === "owner" || g.my_role === "admin";
  const open = p.questions.filter((q) => !p.answered.includes(q.id));
  return (
    <div className="grid gap-3">
      {admin && <Link href={`/groups/${g.slug}/admin`} className="justify-self-start font-semibold underline">Group settings: rules, questions, channels, auto rules</Link>}
      {p.rules.length > 0 && (
        <details className="rounded-[16px] border border-line bg-card p-4" open={!member}>
          <summary className="cursor-pointer font-semibold">Group rules ({p.rules.length})</summary>
          <ol className="mt-2 grid list-decimal gap-1 pl-5">{p.rules.map((r) => <li key={r.id}><strong>{r.title}</strong>{r.body ? `: ${r.body}` : ""}</li>)}</ol>
        </details>
      )}
      {!member && g.join_rule !== "invite" && open.length > 0 && (
        <section className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          <h2 className="text-[17px]">Questions from the group</h2>
          <AnswersForm group={g.id} slug={g.slug} questions={open} ask={g.my_status !== "requested"} />
        </section>
      )}
      {member && p.channels.length > 0 && (
        <nav aria-label="Channels" className="flex flex-wrap gap-2">
          <Link href={`/groups/${g.slug}`} aria-current={!channel ? "page" : undefined} className={chip}>All</Link>
          {p.channels.map((c) => <Link key={c.id} href={`/groups/${g.slug}?channel=${c.id}`} aria-current={channel === c.id ? "page" : undefined} className={chip}>{c.name}</Link>)}
        </nav>
      )}
      {member && (p.channels.length > 0 || (p.allow_anonymous && anonOn)) && (
        <details className="rounded-[16px] border border-line bg-card p-4">
          <summary className="cursor-pointer font-semibold">Post to a channel{p.allow_anonymous && anonOn ? " or without your name" : ""}</summary>
          <div className="mt-2"><PlusPostForm group={g.id} slug={g.slug} channels={p.channels} anonymous={p.allow_anonymous && anonOn} max={L.social_group_post_max} /></div>
        </details>
      )}
    </div>
  );
}
