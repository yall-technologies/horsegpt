import Link from "next/link";
import { timeAgo } from "../domain/social-core";
import type { Hit } from "./explore-data";

const OPEN = "<<", CLOSE = ">>";
// Search results: who, when, and the matching words marked.
function Snippet({ text }: { text: string }) {
  return <p className="long-text">{text.split(/(<<[^>]*>>)/).map((s, i) => (s.startsWith(OPEN) ? <mark key={i} className="rounded bg-gold-soft px-0.5">{s.slice(OPEN.length, -CLOSE.length)}</mark> : <span key={i}>{s}</span>))}</p>;
}
export function HitList({ hits, now }: { hits: Hit[]; now: Date }) {
  return (
    <ul className="grid gap-2">
      {hits.map((h) => (
        <li key={h.id}>
          <Link href={`/feed/${h.id}`} className="grid gap-1 rounded-[14px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side">
            <span className="text-[15px]"><strong>{h.author_name}</strong><span className="text-muted"> · {timeAgo(h.created_at, now)}</span></span>
            <Snippet text={h.snippet} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
