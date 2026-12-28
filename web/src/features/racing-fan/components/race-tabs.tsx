import { TabLink } from "@core/ui/tab-link";
import { cx } from "@core/ui/cx";
import { TABS, type TabKey } from "../config/tabs";

/** The five race screens, side by side. They share the width on a phone, so none of them is cut off. */
export function RaceTabs({ tab }: { tab: TabKey }) {
  return (
    <nav aria-label="Race picks" className="mb-1 mt-2 border-b border-line">
      <ul className="flex">
        {TABS.map((t) => (
          <li key={t.key} className="min-w-0 flex-1 md:flex-none">
            <TabLink href={t.href} aria-current={t.key === tab ? "page" : undefined}
              className={cx("-mb-px flex min-h-12 items-center justify-center border-b-2 px-0.5 text-[15px] font-semibold no-underline md:px-3.5 md:text-base",
                t.key === tab ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
              {t.label}
            </TabLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
