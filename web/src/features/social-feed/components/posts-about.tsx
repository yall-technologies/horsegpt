import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { ButtonLink } from "@core/ui/button";
import { nextPage, pageOf } from "../domain/paging";
import { PostList } from "./post-list";

/** Posts that tag a horse, a show or a listed page. write = the kind of tag a new post starts with, for somebody who may tag it. */
export async function PostsAbout({ id, name, base, q, write, tab = "about" }: { id: string; name: string; base: string; q: { before?: string }; write?: "horse" | "event"; tab?: "about" | "listing" }) {
  if (!isUuid(id)) return null;
  const at = pageOf(q);
  const list = await listPosts({ tab, ref: id, before: at.before });
  return (
    <section id="posts" aria-labelledby="posts-about-h" className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="posts-about-h">Posts</h2>
        {write && <ButtonLink href={`/feed/new?${write}=${id}`} size="sm" icon="pencil">Post about {name}</ButtonLink>}
      </div>
      {list.state !== "ok" ? <LoadFailed what="the posts" href={base} /> : list.rows.length === 0 ? <p className="text-muted">{at.before ? "No older posts." : "No posts yet."}</p>
        : <PostList posts={list.rows} now={new Date()} first={at.before ? base : undefined} next={nextPage(base, at, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at)} />}
    </section>
  );
}
