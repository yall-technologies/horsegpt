"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { isActive } from "../config/nav";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";
import { useLang, useT } from "@core/i18n/client";
import { navLabel } from "@core/i18n/index";

const TAB_ICON_SIZE = 22;
const CENTER_AI_ICON_SIZE = 24;

type TabSlot = {
  href: string;
  matchPrefixes: readonly string[];
  label: string;
  icon: IconName;
};

const LEFT_SLOTS: readonly TabSlot[] = [
  { href: "/feed", matchPrefixes: ["/feed"], label: "Feed", icon: "newsfeed" },
  { href: "/horses", matchPrefixes: ["/horses"], label: "Horses", icon: "horse" },
];

const RIGHT_SLOTS: readonly TabSlot[] = [
  { href: "/wallet", matchPrefixes: ["/wallet", "/money"], label: "Cash", icon: "wallet" },
];

export type TabBarProps = {
  // Swappable center AI target per standing rule (defaults to HorseGPT /chat).
  centerHref?: string;
  centerLabel?: string;
  centerIcon?: IconName;
};

// Persistent 5-slot thumb bar: Feed (/feed), Horses (/horses), Center AI (/chat, elevated & swappable),
// Cash (/wallet), and Apps (opens the Apple App Store-style Apps Dock Drawer).
export function TabBar({
  centerHref = "/chat",
  centerLabel = "AI",
  centerIcon = "sparkles",
}: TabBarProps) {
  const path = usePathname();
  const { openAppsDock, offApps } = useShell();
  const t = useT();
  const lang = useLang();

  const tabBase =
    "flex h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[12px] font-semibold tracking-[-0.01em] no-underline transition-colors";

  const renderSlot = (slot: TabSlot) => {
    const active = slot.matchPrefixes.some((prefix) => isActive(path, prefix));
    return (
      <Link
        key={slot.href}
        href={slot.href}
        aria-current={active ? "page" : undefined}
        className={cx(
          tabBase,
          active ? "text-teal hover:text-teal-dark" : "text-muted hover:text-ink"
        )}
      >
        <Icon name={slot.icon} size={TAB_ICON_SIZE} className={active ? "text-teal" : "text-muted"} />
        <span>{navLabel(lang, slot.label)}</span>
      </Link>
    );
  };

  const centerActive = isActive(path, centerHref);

  return (
    <nav
      aria-label={t("shell.main")}
      className="flex shrink-0 items-end border-t border-line bg-card/95 px-1.5 pb-[max(8px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md md:hidden"
    >
      {LEFT_SLOTS.filter((s) => !pathIsOff(s.href, offApps)).map(renderSlot)}

      <Link
        href={centerHref}
        aria-current={centerActive ? "page" : undefined}
        aria-label={navLabel(lang, centerLabel)}
        className="flex flex-1 flex-col items-center justify-center gap-0.5 no-underline"
      >
        <span
          className={cx(
            "grid h-11 w-14 -mt-2 place-items-center rounded-full border-2 shadow-[var(--shadow-composer)] transition-transform active:scale-95",
            centerActive
              ? "border-gold bg-teal text-white"
              : "border-gold-line bg-teal text-white hover:bg-teal-dark"
          )}
        >
          <Icon name={centerIcon} size={CENTER_AI_ICON_SIZE} className="text-gold" />
        </span>
        <span className={cx("text-[11.5px] font-bold leading-none", centerActive ? "text-teal" : "text-ink")}>
          {navLabel(lang, centerLabel)}
        </span>
      </Link>

      {RIGHT_SLOTS.filter((s) => !pathIsOff(s.href, offApps)).map(renderSlot)}

      <button
        type="button"
        onClick={openAppsDock}
        aria-haspopup="dialog"
        aria-label={navLabel(lang, "Apps")}
        className={cx(tabBase, "text-muted hover:text-ink")}
      >
        <Icon name="appsGrid" size={TAB_ICON_SIZE} className="text-muted" />
        <span>{navLabel(lang, "Apps")}</span>
      </button>
    </nav>
  );
}
