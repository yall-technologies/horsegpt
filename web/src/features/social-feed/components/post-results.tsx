import type { ReactNode } from "react";
import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { EmptyState } from "@core/ui/empty-state";
import { nextPage, pageOf } from "../domain/paging";
import { PostList } from "./post-list";

type Ask = Omit<Parameters<typeof listPosts>[0], "before" | "skip" | "limit">;
/** One list of posts with its pages, what to say when it's empty, and a way to try again. */
export async function PostResults({ ask, base, q, what, empty }: { ask: Ask; base: string; q: { before?: string }; what: string; empty: ReactNode }) {
  const page = pageOf({ before: q.before }), list = await listPosts({ ...ask, before: page.before });
  if (list.state !== "ok") return <LoadFailed what={what} href={base} />;
  if (!list.rows.length) return page.before ? <EmptyState icon="newsfeed" title="Nothing older" body="You've seen everything." action={{ label: "Back to the newest", href: base }} /> : empty;
  return <PostList posts={list.rows} now={new Date()} first={page.before ? base : undefined} next={nextPage(base, page, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at)} />;
}
