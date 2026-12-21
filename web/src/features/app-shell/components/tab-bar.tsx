"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { isActive } from "../config/nav";
import { useShell } from "@core/ui/shell-context";
import { useT } from "@core/i18n/client";

const SLOTS = [
  { href: "/chat", label: "Chat", icon: "chat" as const },
  { href: "/today", label: "Today", icon: "today" as const },
  { href: "/chat", label: "Ask", icon: "chat" as const },
  { href: "/horses", label: "Horses", icon: "horse" as const },
];

// Phone bottom bar: slots 1-2 user pins, slot 3 center AI, slot 4 user pin, slot 5 More / Apps.
export function TabBar() {
  const path = usePathname();
  const { openDrawer } = useShell();
  const t = useT();
  const tab = "flex h-[60px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[13px] font-semibold no-underline";
  return (
    <nav aria-label={t("shell.main")} className="flex shrink-0 border-t border-line bg-card px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-1 md:hidden">
      {SLOTS.map((n, i) => {
        const on = isActive(path, n.href);
        return (
          <Link key={`${n.href}-${i}`} href={i === 2 ? "/chat" : n.href} aria-current={on ? "page" : undefined}
            className={cx(tab, on ? "bg-soft text-ink hover:text-ink" : "text-muted hover:text-ink")}>
            <Icon name={n.icon} size={24} className={on ? "text-teal" : undefined} />
            <span>{i === 2 ? "AI" : n.label}</span>
          </Link>
        );
      })}
      <button type="button" onClick={openDrawer} className={cx(tab, "text-muted hover:text-ink")} aria-haspopup="dialog">
        <Icon name="more" size={24} />
        <span>{t("shell.more")}</span>
      </button>
    </nav>
  );
}
