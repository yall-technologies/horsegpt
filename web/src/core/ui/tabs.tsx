import { TabLink } from "@core/ui/tab-link";
import { cx } from "@core/ui/cx";

// Section tabs with a short bar under the current one: that are links (each tab has its own address, so Back works).
export function Tabs({ label, items, current }: { label: string; items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-4 mt-1 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 px-1">
        {items.map((t) => {
          const on = t.key === current;
          return (
            <li key={t.key}>
              <TabLink href={t.href} aria-current={on ? "page" : undefined}
                className={cx("-mb-px inline-flex min-h-11 items-center border-b-[3px] px-3 text-[15px] font-semibold no-underline",
                  on ? "border-teal text-ink" : "border-transparent text-muted hover:text-ink")}>
                {t.label}
              </TabLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
