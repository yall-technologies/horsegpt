import Link from "next/link";
import { PostMedia } from "@/components/social/media";
import type { Quoted } from "@/lib/social-card";

const SHORT = 280;

/** The post somebody reposted, or a line when it's gone or not for this member. */
export function QuoteCard({ quote }: { quote: Quoted }) {
  if ("gone" in quote) return <p className="rounded-[14px] border border-line bg-side p-3.5 text-muted">The post they shared isn&rsquo;t here any more.</p>;
  return (
    <div className="grid gap-2 rounded-[14px] border border-line p-3.5">
      <p className="text-[15px] font-semibold">{quote.author_name}</p>
      {quote.body && <p className="whitespace-pre-line long-text">{quote.body.length > SHORT ? `${quote.body.slice(0, SHORT).trimEnd()}…` : quote.body}</p>}
      <PostMedia items={quote.media} author={quote.author_name} clip={quote.clip} sound={quote.sound_url} />
      <Link href={`/feed/${quote.id}`} className="inline-flex min-h-12 items-center justify-self-start font-semibold">Open the first post</Link>
    </div>
  );
}
