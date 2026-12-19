import { TabLink } from "@core/ui/tab-link";
import { cx } from "@core/ui/cx";

// Underlined section tabs that are links (each tab has its own address, so Back works).
export function Tabs({ label, items, current }: { label: string; items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-5 mt-2 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 px-1">
        {items.map((t) => {
          const on = t.key === current;
          return (
            <li key={t.key}>
              <TabLink href={t.href} aria-current={on ? "page" : undefined}
                className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3.5 font-semibold no-underline",
                  on ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
                {t.label}
              </TabLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
