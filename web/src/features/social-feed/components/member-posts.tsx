import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listMemberPosts, listPosts } from "@/lib/data/social";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { leaveLists } from "../actions/leave-lists";
import { MembershipBox } from "./membership-box";
import { storyHighlights } from "../data/stories";
import { feedSwitches } from "../data/switches";
import { nextPage, pageOf } from "../domain/paging";
import { PostList } from "./post-list";
import { QuickForm } from "./quick-form";

/** A member's posts on their page, pinned first, with the stories they kept. */
export async function MemberPosts({ userId, base, self, q }: { userId: string; base: string; self: boolean; q: { before?: string; only?: string; problem?: string } }) {
  const page = pageOf(q), paying = q.only === "members", here = paying ? `${base}?only=members` : base;
  const [on, posts, kept] = await Promise.all([feedSwitches(), paying ? listPosts({ tab: "members", ref: userId, before: page.before }) : listMemberPosts(userId, page.before), storyHighlights(userId)]);
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-labelledby="posts-h">
      <MembershipBox creator={userId} back={base} problem={q.problem} />
      <h2 id="posts-h">{paying ? "Posts for paying members" : "Posts"}</h2>
      {paying && <ButtonLink href={base} size="sm" className="justify-self-start">All posts</ButtonLink>}
      {on.stories && kept.rows.length > 0 && <div className="flex flex-wrap gap-2">{kept.rows.map((h) => <ButtonLink key={h.name} href={`/feed/stories/${userId}?in=${encodeURIComponent(h.name)}`} size="sm" icon="star">{h.name}</ButtonLink>)}</div>}
      {posts.state === "error" ? <LoadFailed what="their posts" href={base} />
        : posts.state === "missing" ? <p className="text-muted">Posts aren&rsquo;t switched on yet.</p>
        : posts.rows.length === 0 ? <EmptyState icon="newsfeed" title="No posts you can see" body={self ? "Share a ride, a result or barn news." : "They haven't shared anything with you yet."} action={self ? { label: "Write a post", href: "/feed/new" } : undefined} />
        : <PostList posts={posts.rows} now={new Date()} first={page.before ? here : undefined} next={nextPage(here, page, posts.rows.length, FEED_PAGE, false, posts.rows.at(-1)?.created_at)} />}
      {!self && <QuickForm action={leaveLists} hidden={{ owner: userId }}><button type="submit" className={buttonClass("ghost", "sm", "justify-self-start")}>Take me off any list they keep</button></QuickForm>}
    </section>
  );
}
