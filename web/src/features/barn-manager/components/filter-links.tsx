import Link from "next/link";
import { cx } from "@core/ui/cx";

/** A row of choices where each one has its own address, so Back works. */
export function FilterLinks({ label, items, current, href }: { label: string; items: readonly { key: string; label: string }[]; current: string; href: (key: string) => string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((t) => (
        <Link key={t.key} href={href(t.key)} aria-current={t.key === current ? "page" : undefined}
          className={cx("inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline", t.key === current ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>{t.label}</Link>
      ))}
    </nav>
  );
}
