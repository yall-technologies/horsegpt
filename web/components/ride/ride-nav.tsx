"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

const ITEMS = [
  ["/ride", "Overview"], ["/ride/track", "Track"], ["/ride/log", "Log"], ["/ride/routes", "Routes"], ["/ride/progress", "Progress"], ["/ride/billing", "Billing"],
  ["/ride/goals", "Goals"], ["/ride/plans", "Plans"], ["/ride/fitness", "Fitness"], ["/ride/safety", "Safety"],
] as const;

// Sub-sections of Riding. Hidden on the tracker so a phone (or watch-size screen) shows only the ride.
export function RideNav() {
  const path = usePathname() ?? "/ride";
  if (path === "/ride/track") return null;
  const current = ITEMS.slice().reverse().find(([href]) => href === "/ride" ? path === "/ride" : path === href || path.startsWith(href + "/"))?.[0]
    ?? (/^\/ride\/[0-9a-f-]{36}/i.test(path) ? "/ride" : "");
  return (
    <nav aria-label="Riding sections" className="-mx-1 mb-4 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 px-1">
        {ITEMS.map(([href, label]) => {
          const on = href === current;
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined}
                className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3 font-semibold no-underline",
                  on ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
