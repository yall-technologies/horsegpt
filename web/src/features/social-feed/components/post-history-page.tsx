import { LoadFailed } from "@/components/social/states";
import { isUuid } from "@/lib/social-core";
import { EmptyState } from "@core/ui/empty-state";
import { pastWords } from "../data/saved";
import { FeedFrame } from "./feed-frame";
import { LocalTime } from "./local-time";

/** What a post said before it was changed. Older words show to the people they were written for. */
export async function PostHistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = { href: isUuid(id) ? `/feed/${id}` : "/feed", label: "Post" };
  const list = isUuid(id) ? await pastWords(id) : null;
  return (
    <FeedFrame title="Changes to this post" sub="What it said before, newest first." back={back}>
      {list && list.state !== "ok" ? <LoadFailed what="the changes" href={`/feed/${id}/history`} /> : !list?.rows.length ? <EmptyState icon="pencil" title="No older words to show" body="Older words show to the people the post was for back then." /> : (
        <ol className="grid gap-3">
          {list.rows.map((e) => <li key={e.replaced_at} className="grid gap-1 rounded-[14px] border border-line bg-card p-4"><p className="text-[14.5px] text-muted">Until <LocalTime at={e.replaced_at} /></p><p className="whitespace-pre-line long-text">{e.body || "No words, only photos."}</p></li>)}
        </ol>
      )}
    </FeedFrame>
  );
}
