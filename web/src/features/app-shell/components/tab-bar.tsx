"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, navStroke, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { isActive } from "../config/nav";
import { useShell } from "@core/ui/shell-context";
import { useLang, useT } from "@core/i18n/client";
import { navLabel } from "@core/i18n/index";

type TabSlot = { href: string; also?: readonly string[]; label: string; icon: IconName };

// Swappable center slot per standing rule: change CENTER to put another AI in the middle.
const CENTER: TabSlot = { href: "/chat", label: "AI", icon: "sparkles" };
const SLOTS: readonly TabSlot[] = [
  { href: "/feed", also: ["/corral"], label: "Feed", icon: "newsfeed" },
  { href: "/horses", also: ["/horse"], label: "Horses", icon: "horse" },
  CENTER,
  { href: "/wallet", also: ["/money"], label: "Cash", icon: "wallet" },
];

const TAB = "flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold no-underline";

// The phone's floating bar: Feed, Horses, AI, Cash and Apps, always one tap away. It steps aside while the keyboard is up.
export function TabBar() {
  const path = usePathname();
  const { openAppsDock } = useShell();
  const t = useT();
  const lang = useLang();
  return (
    <nav aria-label={t("shell.main")} className="hg-tab-bar shrink-0 px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-1 md:hidden">
      <div className="flex items-center rounded-full bg-card p-1 shadow-[var(--shadow-float)]">
        {SLOTS.map((s) => {
          const on = [s.href, ...(s.also ?? [])].some((p) => isActive(path, p));
          const center = s === CENTER;
          return (
            <Link key={s.href} href={s.href} aria-current={on ? "page" : undefined}
              className={cx(TAB, on ? "bg-soft text-teal-ink hover:text-teal-ink" : "text-muted hover:text-ink")}>
              {center
                ? <span className="grid h-7 w-10 place-items-center rounded-full bg-teal text-white"><Icon name={s.icon} size={18} /></span>
                : <Icon name={s.icon} size={24} strokeWidth={navStroke(on)} />}
              <span>{navLabel(lang, s.label)}</span>
            </Link>
          );
        })}
        <button type="button" onClick={openAppsDock} aria-haspopup="dialog" className={cx(TAB, "text-muted hover:text-ink")}>
          <Icon name="appsGrid" size={24} />
          <span>{navLabel(lang, "Apps")}</span>
        </button>
      </div>
    </nav>
  );
}
