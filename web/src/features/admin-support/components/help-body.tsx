import Link from "next/link";
import { parseHelp, type Inline } from "../domain/help-text";

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) => {
    if (p.kind === "bold") return <strong key={i}><Parts parts={p.parts} /></strong>;
    if (p.kind === "text") return p.text;
    return p.href.startsWith("/") ? <Link key={i} href={p.href}>{p.text}</Link> : <a key={i} href={p.href}>{p.text}</a>;
  });
}

// An article's words. Used on the help page and in the staff preview.
export function HelpBody({ body }: { body: string }) {
  return (
    <div className="long-text grid gap-2">
      {parseHelp(body).map((b, i) => b.kind === "list"
        ? <ul key={i} className="grid list-disc gap-1 pl-5">{b.items.map((item, j) => <li key={j}><Parts parts={item} /></li>)}</ul>
        : <p key={i}><Parts parts={b.parts} /></p>)}
    </div>
  );
}
