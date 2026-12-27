import Link from "next/link";
import { cx } from "@core/ui/cx";

/** A row of filter links. The one in use is marked for screen readers and drawn filled with a heavier border. */
export function PillLinks({ label, items }: { label: string; items: { label: string; href: string; on: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} aria-current={i.on ? "true" : undefined}
              className={cx("inline-flex min-h-12 items-center rounded-[12px] border px-4 font-semibold no-underline",
                i.on ? "border-2 border-ink bg-side text-ink underline" : "border-line bg-card text-muted hover:text-ink")}>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
