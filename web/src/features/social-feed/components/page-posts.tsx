import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { ButtonLink } from "@core/ui/button";
import { speaksFor } from "../data/contacts";
import { storyHighlights } from "../data/stories";
import { feedSwitches } from "../data/switches";
import { nextPage, pageOf } from "../domain/paging";
import { PostList } from "./post-list";

type Page = { id: string; name: string; slug: string };
/** A page's posts and posts that tag it, with the buttons its owner and team admins need. */
export async function PagePosts({ page, q }: { page: Page; q: { before?: string } }) {
  const at = pageOf(q), base = `/profiles/${page.slug}`;
  const [on, runsIt, list, kept] = await Promise.all([feedSwitches(), speaksFor(page.id), listPosts({ tab: "page", ref: page.id, before: at.before }), storyHighlights(page.id)]);
  return (
    <section id="posts" aria-labelledby="page-posts-h" className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <h2 id="page-posts-h">Posts</h2>
      {runsIt && (
        <div className="flex flex-wrap gap-2">
          {on.pagePosts && <ButtonLink href={`/feed/new?page=${page.id}`} size="sm" variant="primary" icon="pencil" className="max-w-full py-2"><span className="min-w-0 whitespace-normal long-text">Post as {page.name}</span></ButtonLink>}
          {on.contacts && <ButtonLink href={`${base}/contacts`} size="sm" icon="user">Follower contacts</ButtonLink>}
          {on.insights && <ButtonLink href={`/feed/insights?page=${page.id}`} size="sm" icon="gauge">How posts are doing</ButtonLink>}
        </div>
      )}
      {on.stories && kept.rows.length > 0 && <div className="flex flex-wrap gap-2">{kept.rows.map((h) => <ButtonLink key={h.name} href={`/feed/stories/${page.id}?in=${encodeURIComponent(h.name)}`} size="sm" icon="star">{h.name}</ButtonLink>)}</div>}
      {list.state !== "ok" ? <LoadFailed what="the posts" href={base} /> : list.rows.length === 0 ? <p className="text-muted">{at.before ? "No older posts." : "No posts yet."}</p>
        : <PostList posts={list.rows} now={new Date()} first={at.before ? base : undefined} next={nextPage(base, at, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at)} />}
    </section>
  );
}
