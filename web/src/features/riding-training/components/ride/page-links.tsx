import Link from "next/link";
import type { RidePage } from "../../domain/ride-pages";

/** Riding pages as big links, each with a line on what it does. */
export function PageLinks({ pages }: { pages: readonly RidePage[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {pages.map((p) => (
        <li key={p.href}>
          <Link href={p.href} className="grid h-full min-h-16 content-start gap-1 rounded-[16px] border border-line bg-card p-4 no-underline hover:border-teal">
            <span className="font-semibold text-ink">{p.label}</span>
            <span className="text-[15px] text-muted">{p.about}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
