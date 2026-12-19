import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { PostFeed } from "../../posts/post-feed";
import { myCollections, mySaves } from "../keep-data";
import { postsByIds } from "../saved-posts";
import { NewCollectionForm } from "../keep-forms";

export const savedMetadata: Metadata = { title: "Saved" };

// C33: everything I saved, and my collections (some shared with friends).
export async function SavedScreen() {
  const n = (await socialLimits()).social_feed_page_size;
  const [saves, cols] = await Promise.all([mySaves(n), myCollections()]);
  const posts = await postsByIds(saves.rows.map((s) => s.post_id));
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Saved" sub="Only you see what you saved. Collections can be shared." />
      <section className="grid gap-2"><h2>Collections</h2>
        {cols.rows.length > 0 && <ul className="flex flex-wrap gap-2">{cols.rows.map((c) => <li key={c.id}><Link href={`/saved/${c.id}`} className="inline-flex min-h-12 items-center rounded-[12px] border border-line px-4 font-semibold no-underline">{c.name}</Link></li>)}</ul>}
        <NewCollectionForm />
      </section>
      <section className="grid gap-2"><h2>All saved</h2>
        {posts.length === 0 ? <p className="text-muted">Tap Save on any post to keep it here.</p> : <PostFeed posts={posts} base="/saved" pageSize={n + 1} />}
      </section>
    </div>
  );
}
