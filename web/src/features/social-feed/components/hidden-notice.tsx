import Link from "next/link";
import { AppealForm } from "@/components/social/appeal-form";
import type { FeedPost } from "@/lib/social-card";
import { REASON_LABEL } from "@features/trust-safety";
import { Icon } from "@core/ui/icons";

// SOC-34: the author is told an admin hid the post, which rule it broke, and can delete it or appeal.
export function HiddenNotice({ post, full }: { post: FeedPost; full?: boolean }) {
  if (!post.mine) return <p role="status" className="flex gap-2 rounded-[12px] bg-gold-soft px-3.5 py-2.5 text-[15px]"><Icon name="eyeOff" size={18} className="mt-0.5 text-gold-ink" />Hidden from members by an admin.</p>;
  return (
    <div role="status" className="grid gap-2 rounded-[14px] border border-gold-line bg-gold-soft p-3.5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="eyeOff" size={20} className="text-gold-ink" />Hidden: only you can see this post</p>
      <p className="text-[15.5px]">An admin hid it after a report. Rule it broke: <strong>{REASON_LABEL[post.hidden_reason ?? "other"] ?? "Something else"}</strong>.</p>
      <p className="text-[15px] text-muted">You can delete it and post again without the problem, or ask us to look again if you think we got it wrong.</p>
      {full ? <AppealForm kind="post" id={post.id} reason={post.hidden_reason ?? "other"} />
        : <Link href={`/feed/${post.id}`} className="inline-flex min-h-12 items-center font-semibold">Open it to delete or appeal</Link>}
    </div>
  );
}
