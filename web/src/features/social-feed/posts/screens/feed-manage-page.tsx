import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { myInvites, myManaged } from "../rich-data";
import { InviteAnswer, PostTools } from "../rich-bits";
import { LoadFailed } from "../states";

export const feedManageMetadata: Metadata = { title: "Drafts, archive and deleted" };

// The author's own: drafts, archived, recently deleted (restore inside the window), and collab invites.
export async function FeedManageScreen() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const L = await socialLimits();
  const [list, inv] = await Promise.all([myManaged(me.userId, L.social_feed_page_size), myInvites(me.userId)]);
  const group = (k: "draft" | "archived" | "deleted") => list.rows.filter((p) => (k === "deleted" ? p.deleted_at : !p.deleted_at && p.status === k));
  return (
    <div className="mx-auto grid max-w-[680px] gap-6">
      <PageHeader title="Your drafts and archive" sub="Deleted posts can be restored for a while, then they're gone." />
      {inv.rows.length > 0 && (
        <section className="grid gap-3" aria-label="Co-author invites">
          <h2 className="text-[19px] font-bold">Asked to co-author</h2>
          {inv.rows.map((i) => <div key={i.post_id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4"><p className="line-clamp-3">{i.body ?? "A post"}</p><InviteAnswer postId={i.post_id} /></div>)}
        </section>
      )}
      {list.state === "error" ? <LoadFailed what="your posts" href="/feed/manage" /> : (["draft", "archived", "deleted"] as const).map((k) => (
        <section key={k} className="grid gap-3" aria-label={k}>
          <h2 className="text-[19px] font-bold">{k === "draft" ? "Drafts" : k === "archived" ? "Archived" : "Recently deleted"}</h2>
          {group(k).length === 0 ? <p className="text-muted">None.</p> : group(k).map((p) => (
            <div key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <Link href={`/feed/${p.id}`} className="line-clamp-3 text-ink no-underline">{p.body ?? "Photo post"}</Link>
              <PostTools postId={p.id} state={k} />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
