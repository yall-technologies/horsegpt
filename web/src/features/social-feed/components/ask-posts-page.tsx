import Link from "next/link";
import { getGroupById } from "@/lib/data/groups";
import { isUuid } from "@/lib/social-core";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { moreSwitches } from "../data/more-switches";
import { answerFromPosts } from "../services/answer-from-posts";
import { FeedFrame } from "./feed-frame";

const QUESTION_MAX = 300, LINE = 120;

/** Ask what members have already said, in public posts or in one group. */
export async function AskPostsPage({ searchParams }: { searchParams: Promise<{ q?: string; group?: string }> }) {
  const [sp, on] = await Promise.all([searchParams, moreSwitches()]), q = (sp.q ?? "").trim().slice(0, QUESTION_MAX), group = isUuid(sp.group) ? await getGroupById(sp.group) : null;
  if (!on.help) return <FeedFrame title="Ask the posts"><EmptyState icon="sparkles" title="AI help is switched off right now" action={{ label: "Search posts", href: "/feed/explore" }} /></FeedFrame>;
  const said = q ? await answerFromPosts(q, group?.id ?? null) : null;
  return (
    <FeedFrame title={group ? `Ask ${group.name}` : "Ask the posts"} sub="An answer put together from what members wrote, with the posts it came from." back={group ? { href: `/groups/${group.slug}`, label: group.name } : { href: "/feed/explore", label: "Explore" }}>
      <form action="/feed/ask" className="grid gap-2">{group && <input type="hidden" name="group" value={group.id} />}
        <label htmlFor="ask-q" className="font-semibold">Your question</label>
        <div className="flex gap-2"><input id="ask-q" name="q" required maxLength={QUESTION_MAX} defaultValue={q} placeholder="Which boots stay on in deep ground?" className="input min-h-12 min-w-0 flex-1" /><button type="submit" className={buttonClass("primary", "md")}>Ask</button></div></form>
      {said && (said.help.ok ? <p className="whitespace-pre-line rounded-[16px] border border-line bg-card p-4 text-[16.5px] leading-7 long-text">{said.help.text}</p> : <p role="alert" className="notice">{said.help.error}</p>)}
      {said?.help.ok && <section aria-labelledby="from-h" className="grid gap-1"><h2 id="from-h" className="text-[17px]">The posts it came from</h2><ol className="grid gap-1 pl-5">{said.posts.map((p) => <li key={p.id} className="list-decimal"><Link href={`/feed/${p.id}`} className="inline-flex min-h-12 items-center long-text">{p.body.length > LINE ? `${p.body.slice(0, LINE).trimEnd()}…` : p.body}</Link></li>)}</ol><p className="text-[14.5px] text-muted">These are members&rsquo; own words, not checked facts.</p></section>}
    </FeedFrame>
  );
}
