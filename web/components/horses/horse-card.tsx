import Link from "next/link";
import { Icon } from "@/components/ui";

// One horse as a tappable card: photo spot, name (and call name), one line of details.
export function HorseCard({ href, name, callName, details }: { href: string; name: string; callName?: string | null; details: string }) {
  return (
    <li>
      <Link href={href}
        className="flex min-h-[88px] items-center gap-4 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink md:p-3.5">
        <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[12px] border-[1.5px] border-dashed border-gold-line text-muted">
          <Icon name="horse" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold long-text">{name}{callName && <span className="font-semibold text-muted"> &ldquo;{callName}&rdquo;</span>}</span>
          <span className="block text-[15px] text-muted long-text">{details || "No details yet"}</span>
        </span>
        <Icon name="chevronRight" className="text-muted" />
      </Link>
    </li>
  );
}

export const horseLine = (...parts: (string | number | null | undefined)[]) =>
  parts.filter((p) => p !== null && p !== undefined && String(p).trim() !== "").map((p) => titleCase(String(p))).join(" · ");

// Registry names are stored in capitals; details read better in normal case ("SORREL" -> "Sorrel").
export function titleCase(s: string) {
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/-])\p{L}/gu, (m) => m.toUpperCase()) : s;
}
