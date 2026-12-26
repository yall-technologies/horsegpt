import Link from "next/link";
import { ReportSheet } from "@/components/social/report-sheet";
import { ShareOut } from "@/components/social/share-out";
import { reactAction } from "@/lib/data/social-actions";
import type { FeedPost } from "@/lib/social-card";
import { REACTIONS } from "@/lib/social-core";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { boostPost } from "../actions/boost-post";
import { keepPost } from "../actions/keep-post";
import { repost } from "../actions/repost";
import { moreSwitches } from "../data/more-switches";
import { QuickForm } from "./quick-form";

const Count = ({ n }: { n: number }) => (n > 0 ? <span className="num text-muted">{n}</span> : null);
const GHOST = buttonClass("ghost", "sm", "rounded-full");

/** What anybody can do with a post: react, comment, save, repost, share, report. */
export async function PostBar({ post, full, reportOpen }: { post: FeedPost; full?: boolean; reportOpen?: boolean }) {
  const { boosts } = await moreSwitches(), canBoost = boosts && full && !post.mine && post.audience === "everyone";
  return (
    <footer className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
      {REACTIONS.map((x) => {
        const on = post.my_reaction === x.value;
        return (
          <form key={x.value} action={reactAction}>
            <input type="hidden" name="post" value={post.id} />
            <input type="hidden" name="reaction" value={x.value} />
            {on && <input type="hidden" name="off" value="1" />}
            <button type="submit" aria-pressed={on}
              className={cx("inline-flex min-h-12 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-[15px] font-semibold", on ? "border-ink bg-soft text-ink" : "border-line bg-card text-ink hover:bg-soft")}>
              {on && <Icon name="check" size={16} />}{x.label}<Count n={post.reactions[x.value] ?? 0} />
            </button>
          </form>
        );
      })}
      <div className="flex w-full flex-wrap items-center gap-1.5 md:-ml-4">
        {!full && <Link href={`/feed/${post.id}#comments`} className={GHOST}><Icon name="chat" size={18} />Comments<Count n={post.comment_count} /></Link>}
        <QuickForm action={keepPost} hidden={{ post: post.id, off: post.saved ? "1" : undefined }}>
          <button type="submit" aria-pressed={Boolean(post.saved)} className={GHOST}><Icon name={post.saved ? "check" : "bookmark"} size={18} />{post.saved ? "Saved" : "Save"}</button>
        </QuickForm>
        {post.can_share && (
          <details className="has-[details]:block open:basis-full">
            <summary className={cx(GHOST, "cursor-pointer list-none [&::-webkit-details-marker]:hidden")}><Icon name="retry" size={18} />Repost<Count n={post.reposts} /></summary>
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              <QuickForm action={repost} hidden={{ post: post.id }}><button type="submit" className={buttonClass("secondary", "sm")}>Repost to everyone</button></QuickForm>
              <Link href={`/feed/new?quote=${post.id}`} className={buttonClass("secondary", "sm")}>Repost with my words</Link>
            </div>
          </details>
        )}
        {canBoost && <QuickForm action={boostPost} hidden={{ post: post.id }}><button type="submit" disabled={post.more.i_boosted} title="Helps it reach more people. You have a few each week." className={GHOST}><Icon name={post.more.i_boosted ? "check" : "arrowRight"} size={18} />{post.more.i_boosted ? "Boosted" : "Boost"}<Count n={post.more.boosts ?? 0} /></button></QuickForm>}
        <ShareOut path={`/feed/${post.id}`} />
        {!post.mine && (
          <div className={cx(full ? "basis-full" : "ml-auto has-[details[open]]:ml-0 has-[details[open]]:basis-full")}>
            <ReportSheet kind="post" id={post.id} what="this post" open={reportOpen} compact />
          </div>
        )}
      </div>
    </footer>
  );
}
