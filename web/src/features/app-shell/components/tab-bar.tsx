"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { NAV, isActive } from "../config/nav";
import { useShell } from "@core/ui/shell-context";
import { navLabel } from "@core/i18n";
import { useLang, useT } from "@core/i18n/client";

// Phone bottom bar: the four main places with labels, plus More (opens the full menu).
export function TabBar() {
  const path = usePathname();
  const { openDrawer } = useShell();
  const lang = useLang();
  const t = useT();
  const tab = "flex h-[60px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[13px] font-semibold no-underline";
  return (
    <nav aria-label={t("shell.main")} className="flex shrink-0 border-t border-line bg-card px-1 pb-[max(8px,env(safe-area-inset-bottom))] pt-1 md:hidden">
      {NAV.filter((n) => n.tab).map((n) => {
        const on = isActive(path, n.href);
        return (
          <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
            className={cx(tab, on ? "bg-soft text-ink hover:text-ink" : "text-muted hover:text-ink")}>
            <Icon name={n.icon} size={24} className={on ? "text-teal" : undefined} />
            <span>{navLabel(lang, n.label)}</span>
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
