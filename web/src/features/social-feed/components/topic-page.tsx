import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { setChoice } from "../actions/set-choice";
import { myFeedChoices } from "../data/people";
import { feedSwitches } from "../data/switches";
import { nextPage, pageOf } from "../domain/paging";
import { topicOf } from "../domain/topics";
import { FeedFrame } from "./feed-frame";
import { PostList } from "./post-list";
import { QuickForm } from "./quick-form";

const NAME_MAX = 40;
const BACK = { href: "/feed/explore", label: "Explore" };

/** Posts with one hashtag, or with any of a discipline's. */
export async function TopicPage({ params, searchParams }: { params: Promise<{ tag: string }>; searchParams: Promise<{ name?: string; before?: string }> }) {
  const [{ tag }, q] = await Promise.all([params, searchParams]);
  const topics = decodeURIComponent(tag).split(",").flatMap((t) => topicOf(t) ?? []), page = pageOf(q);
  if (!(await feedSwitches()).explore) return <FeedFrame><EmptyState icon="search" title="Topics are switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  if (!topics.length) return <FeedFrame back={BACK}><EmptyState icon="search" title="That isn't a topic" body="A topic is a # and a word, such as #barrelracing." /></FeedFrame>;
  const [list, choices] = await Promise.all([listPosts({ tab: "topic", key: topics.join(","), before: page.before }), myFeedChoices()]);
  const follows = new Set(choices.rows.filter((c) => c.choice === "follow_topic").map((c) => c.target));
  const base = `/feed/topic/${topics.map(encodeURIComponent).join(",")}${q.name ? `?name=${encodeURIComponent(q.name)}` : ""}`;
  return (
    <FeedFrame title={q.name?.slice(0, NAME_MAX) || `#${topics[0]}`} back={BACK}>
      <ul className="flex flex-wrap gap-2">
        {topics.map((t) => (
          <li key={t}><QuickForm action={setChoice} hidden={{ choice: "follow_topic", kind: "topic", target: t, on: follows.has(t) ? "0" : "1", said: follows.has(t) ? "Unfollowed." : "Posts with it show in your feed." }}>
            <button type="submit" aria-pressed={follows.has(t)} className={buttonClass(follows.has(t) ? "secondary" : "primary", "sm")}>{follows.has(t) ? `Following #${t}` : `Follow #${t}`}</button>
          </QuickForm></li>
        ))}
        <li><ButtonLink href={`/feed/new?text=${encodeURIComponent(`#${topics[0]} `)}`} size="sm" icon="pencil">Post about it</ButtonLink></li>
      </ul>
      {list.state !== "ok" ? <LoadFailed what="these posts" href={base} /> : list.rows.length === 0
        ? <EmptyState icon="newsfeed" title={page.before ? "No older posts" : "No posts yet"} body="Put the # and word in a post, and it shows here." />
        : <PostList posts={list.rows} now={new Date()} first={page.before ? base : undefined} next={nextPage(base, page, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at)} />}
    </FeedFrame>
  );
}
