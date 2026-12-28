import Link from "next/link";
import type { FeedPost } from "@/lib/social-card";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";

/** What a reader should know before reading: who paid, who it is for, and what was made with AI. */
export function PostLabels({ post }: { post: FeedPost }) {
  const { more } = post, topic = more.topic && post.group ? `/groups/${post.group.slug}?topic=${encodeURIComponent(more.topic)}` : null;
  if (!more.paid_with && !more.members_only && !more.made_with_ai && !more.recommends && !topic && !more.with) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {more.paid_with && <li><Badge tone="gold">Paid partnership with {more.paid_with_slug ? <Link href={`/profiles/${more.paid_with_slug}`} className="font-semibold text-ink underline">{more.paid_with}</Link> : more.paid_with}</Badge></li>}
      {more.members_only && <li><Badge tone="teal"><Icon name="lock" size={14} />Paying members</Badge></li>}
      {more.made_with_ai && <li><Badge>Made with AI in part</Badge></li>}
      {more.recommends && <li><Badge><Icon name="thumbUp" size={14} />Recommends</Badge></li>}
      {topic && <li><Link href={topic} className="inline-flex min-h-12 items-center text-[15px] font-semibold">{more.topic}</Link></li>}
      {more.with && <li className="text-[15px] text-muted">Made with {more.with.map((w, i) => <span key={i}>{i > 0 && ", "}<strong className="text-ink">{w.name}</strong></span>)}</li>}
    </ul>
  );
}
