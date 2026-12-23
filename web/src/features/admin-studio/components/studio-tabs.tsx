"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@core/ui/cx";
import { FOUNDER_PILLARS, STUDIO_SECTIONS, activeStudioHref } from "../domain/nav-pillars";
import { CommandPalette } from "./command-palette";

export { FOUNDER_PILLARS, STUDIO_SECTIONS };

export function StudioTabs() {
  const path = usePathname();
  const current = activeStudioHref(path);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside aria-label="Founder OS navigation" className="w-full md:w-64 md:shrink-0">
      <div className="mb-3 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <CommandPalette />
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="inline-flex min-h-12 items-center rounded-[12px] border border-line bg-card px-3 text-[14px] font-semibold text-ink md:hidden"
        >
          {mobileOpen ? "Close" : "Menu"}
        </button>
      </div>
      <nav aria-label="Admin Studio sections" className={cx("space-y-4 md:block", mobileOpen ? "block" : "hidden")}>
        {FOUNDER_PILLARS.map((pillar) => (
          <section key={pillar.id} aria-label={pillar.title}>
            <h2 className="px-2 pb-1 text-[12px] font-semibold uppercase tracking-[.06em] text-muted">
              {pillar.title}
            </h2>
            <ul className="space-y-0.5">
              {pillar.items.map((item) => {
                const isActive = item.href === current;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={cx(
                        "flex min-h-12 items-center rounded-[10px] px-3 text-[14px] no-underline",
                        isActive
                          ? "bg-ink font-semibold text-card"
                          : "text-ink hover:bg-line/50",
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    </aside>
  );
}
