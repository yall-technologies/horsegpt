import Link from "next/link";
import { Icon } from "@core/ui";

// Horses are rows in one white group with hairlines between them, never a stack of boxes.
export const HORSE_LIST = "grid divide-y divide-line overflow-hidden rounded-[16px] bg-card";

export function HorseMark() {
  return (
    <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-soft text-muted"><Icon name="horse" size={24} /></span>
  );
}

// One horse as a tappable row: mark, name (and call name), one line of details.
export function HorseCard({ href, name, callName, details }: { href: string; name: string; callName?: string | null; details: string }) {
  return (
    <li>
      <Link href={href}
        className="flex min-h-16 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-soft hover:text-ink">
        <HorseMark />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold long-text">{name}{callName && <span className="font-normal text-muted"> &ldquo;{callName}&rdquo;</span>}</span>
          <span className="block text-[14px] text-muted long-text">{details || "No details yet"}</span>
        </span>
        <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

export const horseLine = (...parts: (string | number | null | undefined)[]) =>
  parts.filter((p) => p !== null && p !== undefined && String(p).trim() !== "").map((p) => titleCase(String(p))).join(" · ");

// Registry names are stored in capitals; details read better in normal case ("SORREL" -> "Sorrel").
export function titleCase(s: string) {
  return s.replace(/\b\p{Lu}{2,}\b/gu, (w) => w.charAt(0) + w.slice(1).toLowerCase());
}
