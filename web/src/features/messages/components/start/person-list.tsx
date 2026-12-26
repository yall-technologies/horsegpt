import Link from "next/link";
import type { Pick } from "../../domain/types";

export function PersonList({ people, label }: { people: Pick[]; label: string }) {
  return (
    <ul aria-label={label} className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
      {people.map((p) => <li key={p.id}><Link href={`/messages/new?to=${p.id}`} className="grid min-h-14 content-center px-4 py-2 text-ink no-underline hover:bg-soft"><span className="font-semibold">{p.title}</span>{p.sub ? <span className="text-[14px] text-muted">{p.sub}</span> : null}</Link></li>)}
    </ul>
  );
}
