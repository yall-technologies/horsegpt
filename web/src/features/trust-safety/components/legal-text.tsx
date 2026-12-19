import Link from "next/link";
import type { ReactNode } from "react";

// Renders the small inline syntax used in legal page text: **bold** and [label](href).
export function LegalText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={k++}>{m[1]}</strong>);
    else if (m[3]?.startsWith("/")) out.push(<Link key={k++} href={m[3]}>{m[2]}</Link>);
    else out.push(<a key={k++} href={m[3] ?? "#"}>{m[2]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
