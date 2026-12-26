import Link from "next/link";

export type Count = { label: string; n: number | null; href: string };
/** The day's numbers, each opening its list. A number that could not be read says so. */
export function BoardSummary({ counts }: { counts: Count[] }) {
  return (
    <ul className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {counts.map((c) => (
        <li key={c.label}>
          <Link href={c.href} className="grid h-full min-h-11 content-start rounded-[12px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="num text-[22px] font-bold">{c.n === null ? "Not read" : c.n.toLocaleString("en-US")}</span>
            <span className="text-[15px] text-muted">{c.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
