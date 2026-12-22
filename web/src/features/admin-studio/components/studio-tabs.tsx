"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@core/ui/cx";

export const STUDIO_SECTIONS = [
  { href: "/admin", label: "Health" },
  { href: "/admin/starter", label: "Starter" },
  { href: "/admin/roadmap", label: "Roadmap" },
  { href: "/admin/asks", label: "Asks" },
  { href: "/admin/proof", label: "Proof" },
  { href: "/admin/builder", label: "Builder" },
  { href: "/admin/registry", label: "Registry" },
  { href: "/admin/switches", label: "Switches" },
  { href: "/admin/rules", label: "Rules" },
  { href: "/admin/rulebook", label: "Rulebook" },
  { href: "/admin/locks", label: "Locks" },
  { href: "/admin/pathways", label: "Pathways" },
  { href: "/admin/dlq", label: "DLQ" },
  { href: "/admin/fields", label: "Fields" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/studio/specialists", label: "Specialists" },
  { href: "/studio/tools", label: "Tools" },
  { href: "/studio/controls", label: "Controls" },
  { href: "/studio/evening", label: "Evening" },
  { href: "/studio/editor", label: "Editor" },
];

export function StudioTabs() {
  const path = usePathname();
  const studioPath = path.startsWith("/studio") ? path.replace(/^\/studio/, "/admin") : path;
  const current = [...STUDIO_SECTIONS].reverse().find((s) => studioPath === s.href || (s.href !== "/admin" && studioPath.startsWith(s.href + "/")))?.href ?? "/admin";
  return (
    <nav aria-label="Admin Studio sections" className="-mx-1 mb-5 border-b border-line">
      <ul className="flex flex-wrap gap-x-1 px-1">
        {STUDIO_SECTIONS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} aria-current={t.href === current ? "page" : undefined}
              className={cx("-mb-px inline-flex min-h-12 items-center border-b-2 px-3 text-[15px] font-semibold no-underline",
                t.href === current ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
