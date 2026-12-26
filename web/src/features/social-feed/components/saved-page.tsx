import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { savedFolders } from "../data/saved";
import { nextPage, pageOf } from "../domain/paging";
import { FeedFrame } from "./feed-frame";
import { PostList } from "./post-list";

const FOLDER_MAX = 40;

/** Posts I saved, by folder. Nobody else sees what's saved. */
export async function SavedPage({ searchParams }: { searchParams: Promise<{ in?: string; skip?: string }> }) {
  const q = await searchParams, page = pageOf(q), folder = q.in?.slice(0, FOLDER_MAX) || null;
  const [folders, list] = await Promise.all([savedFolders(), listPosts({ tab: "saved", key: folder, skip: page.skip })]);
  const at = (f: string | null) => (f ? `/feed/saved?in=${encodeURIComponent(f)}` : "/feed/saved"), base = at(folder);
  const chip = (f: string | null, label: string) => <li key={label}><Link href={at(f)} aria-current={f === folder ? "true" : undefined} className={cx("inline-flex min-h-12 items-center rounded-full border px-4 font-semibold text-ink no-underline", f === folder ? "border-ink bg-soft" : "border-line bg-card")}>{label}</Link></li>;
  return (
    <FeedFrame title="Saved posts" sub="Only you can see what you saved.">
      {folders.length > 1 && <ul aria-label="Folders" className="flex flex-wrap gap-2">{chip(null, "All")}{folders.map((f) => chip(f, f))}</ul>}
      {list.state !== "ok" ? <LoadFailed what="your saved posts" href={base} /> : list.rows.length === 0
        ? <EmptyState icon="bookmark" title="Nothing saved yet" body="Tap Save on a post to find it here again." action={{ label: "Back to the feed", href: "/feed" }} />
        : <PostList posts={list.rows} now={new Date()} first={page.skip ? base : undefined} next={nextPage(base, page, list.rows.length, FEED_PAGE, true, list.rows.at(-1)?.created_at)} />}
    </FeedFrame>
  );
}
