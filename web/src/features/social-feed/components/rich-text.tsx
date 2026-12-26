import Link from "next/link";
import { splitText, type TextPart } from "@/lib/social-core";
import { cx } from "@core/ui/cx";

const LINK = "font-semibold text-teal-dark underline-offset-2 hover:underline";

function Part({ part }: { part: TextPart }) {
  if (part.is === "handle") return <strong className="font-semibold text-teal-dark">{part.text}</strong>;
  if (part.is === "topic") return <Link href={`/feed/topic/${encodeURIComponent(part.text.slice(1).toLowerCase())}`} className={LINK}>{part.text}</Link>;
  if (part.is === "link") return <a href={part.text} target="_blank" rel="noopener noreferrer nofollow ugc" className={cx(LINK, "break-all underline")}>{part.text}<span className="sr-only"> (opens another website)</span></a>;
  return <span>{part.text}</span>;
}

/** A post's or comment's words, with tags and web links you can tap. */
export function RichText({ text, className }: { text: string; className?: string }) {
  return <p className={cx("whitespace-pre-line long-text", className)}>{splitText(text).map((p, i) => <Part key={i} part={p} />)}</p>;
}
