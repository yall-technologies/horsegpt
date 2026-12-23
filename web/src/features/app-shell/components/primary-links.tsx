"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, navStroke } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { navLabel } from "@core/i18n";
import { useLang } from "@core/i18n/client";
import { PRIMARY, isActive } from "../config/nav";

// The everyday places. compact = icons only (the laptop icon rail).
export function PrimaryLinks({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const lang = useLang();
  return (
    <ul className="grid gap-0.5">
      {PRIMARY.map((n) => {
        const on = isActive(path, n.href);
        const label = navLabel(lang, n.label);
        return (
          <li key={n.href}>
            <Link href={n.href} onClick={onNavigate} aria-current={on ? "page" : undefined} title={compact ? label : undefined}
              className={cx("flex min-h-12 items-center gap-4 rounded-full text-[17px] text-ink no-underline hover:bg-soft hover:text-ink md:min-h-11 md:text-[16px]",
                compact ? "w-12 justify-center" : "px-3", on && "font-bold", on && compact && "bg-soft")}>
              <Icon name={n.icon} size={24} strokeWidth={navStroke(on)} />
              <span className={compact ? "sr-only" : undefined}>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
