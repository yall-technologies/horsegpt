import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../../domain/social-core";
import { socialLimits } from "../../config/limits";
import { PostFeed } from "../../posts/post-feed";
import { collectionPosts, myCollections } from "../keep-data";
import { postsByIds } from "../saved-posts";
import { ShareCollectionForm } from "../share-collection";

export const savedIdMetadata: Metadata = { title: "Collection" };

// One collection. The owner can share it; people it's shared with can add posts too.
export async function SavedIdScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [cols, me, lim] = await Promise.all([myCollections(), getMe(), socialLimits()]);
  const c = cols.rows.find((x) => x.id === id);
  if (!c) notFound();
  const items = await collectionPosts(id, lim.social_feed_page_size);
  const posts = await postsByIds(items.rows.map((i) => i.post_id));
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <Link href="/saved" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Saved</Link>
      <PageHeader title={c.name} sub={c.owner === me?.userId ? "Your collection" : "Shared with you"} />
      {c.owner === me?.userId && <ShareCollectionForm collection={id} />}
      {posts.length === 0 ? <p className="text-muted">Nothing here yet. Open a post and add it to this collection.</p> : <PostFeed posts={posts} base={`/saved/${id}`} pageSize={lim.social_feed_page_size + 1} />}
    </div>
  );
}
