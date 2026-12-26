"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@core/ui/cx";
import { ridePageOf } from "../../domain/ride-pages";

const MORE = "/ride/more";
type Tab = { href: string; label: string };

/** The row across the top of every riding page, the tracker included. Pages that aren't a tab light up More. */
export function RideNav({ tabs }: { tabs: readonly Tab[] }) {
  const path = usePathname() ?? "/ride";
  const page = ridePageOf(path);
  const current = tabs.some((t) => t.href === page) && !path.startsWith(MORE) ? page : MORE;
  return (
    <nav aria-label="Riding sections" className="-mx-1 mb-4 overflow-x-auto border-b border-line">
      <ul className="flex min-w-max gap-1 px-1">
        {[...tabs, { href: MORE, label: "More" }].map(({ href, label }) => (
          <li key={href}>
            <Link href={href} aria-current={href === current ? "page" : undefined}
              className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3 font-semibold no-underline",
                href === current ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
