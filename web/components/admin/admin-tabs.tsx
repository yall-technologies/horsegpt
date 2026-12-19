"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@core/ui/cx";

// Admin sections as underlined tabs. Each is its own address, so Back works. The row wraps onto more lines so no tab is cut off.
export const ADMIN_SECTIONS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/invites", label: "Invites" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/claims", label: "Page claims" },
  { href: "/admin/same-names", label: "Same names" },
  { href: "/admin/support", label: "Support" },
  { href: "/admin/data-requests", label: "Data requests" },
  { href: "/admin/answer-test", label: "Answer test" },
  { href: "/admin/knowledge", label: "Knowledge" },
  { href: "/admin/wiki", label: "Wiki corrections" },
  { href: "/admin/sport-results", label: "Member results" },
  { href: "/admin/ai", label: "AI and cost" },
  { href: "/admin/ai-accounts", label: "AI accounts" },
  { href: "/admin/plans", label: "Plans" },
  { href: "/admin/phone-countries", label: "Phone countries" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/business", label: "Business" },
  { href: "/admin/directory", label: "Directory" },
  { href: "/admin/visibility", label: "Visibility" },
  { href: "/admin/my-horses", label: "Horses" },
  { href: "/admin/social", label: "Social" },
  { href: "/results/studio", label: "Results" },
];

export function AdminTabs() {
  const path = usePathname();
  const current = [...ADMIN_SECTIONS].reverse().find((s) => path === s.href || (s.href !== "/admin" && path.startsWith(s.href + "/")))?.href
    ?? (path.startsWith("/admin/support-replies") ? "/admin/support" : "/admin");
  return (
    <nav aria-label="Admin sections" className="-mx-1 mb-5 border-b border-line">
      <ul className="flex flex-wrap gap-x-1 px-1">
        {ADMIN_SECTIONS.map((t) => {
          const on = t.href === current;
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? "page" : undefined}
                className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3 text-[15px] font-semibold no-underline",
                  on ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
