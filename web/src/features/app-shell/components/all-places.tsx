"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { UNREAD_EVENT, latestUnread } from "@/components/social/unread-sync";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { navLabel } from "@core/i18n";
import { useLang, useT } from "@core/i18n/client";
import { NAV_GROUPS, isActive, type NavGroup } from "../config/nav";
import type { ShellMe } from "./account-menu";

const MAX_BADGE_COUNT = 99;
const NAV_OPEN_KEY = "hg.nav.open";
const NAV_OPEN_EVENT = "hg-nav-open";

// Open/fold picks live in localStorage; the sidebar and the phone menu both follow them.
function subscribePicks(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(NAV_OPEN_EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(NAV_OPEN_EVENT, cb); };
}
function readPicks() {
  try { return localStorage.getItem(NAV_OPEN_KEY) || "{}"; } catch { return "{}"; }
}

// Every place in the app, in groups that stay folded until someone opens one (Kinnon's comment 5RMWGMDatQub: less scrolling).
export function AllPlaces({ me, onNavigate }: { me: ShellMe; onNavigate?: () => void }) {
  const path = usePathname();
  // On the Notifications page the page's own fresh count wins over the menu's short-lived copy.
  const [fresh, setFresh] = useState<number | null>(latestUnread());
  useEffect(() => {
    const on = (e: Event) => setFresh(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener(UNREAD_EVENT, on);
    return () => window.removeEventListener(UNREAD_EVENT, on);
  }, []);
  const unread = path?.startsWith("/notifications") && fresh != null ? fresh : me.unread ?? 0;
  const lang = useLang();
  const t = useT();
  const raw = useSyncExternalStore(subscribePicks, readPicks, () => "{}");
  const picks = useMemo<Record<string, boolean>>(() => { try { return JSON.parse(raw) || {}; } catch { return {}; } }, [raw]);
  const save = (next: Record<string, boolean>) => {
    try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    window.dispatchEvent(new Event(NAV_OPEN_EVENT));
  };
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !n.pro || me.isPro) })).filter((g) => g.items.length);
  const isOpen = (g: NavGroup) => picks[g.key] ?? false;
  const allOpen = groups.every(isOpen);
  return (
    <nav aria-label={t("shell.main")} className="mt-3">
      <p className="px-3 pb-1 text-[13px] text-muted">{t("shell.allPlaces")}</p>
      {groups.map((g) => {
        const open = isOpen(g);
        return (
          <section key={g.key} aria-labelledby={`nav-${g.key}`} data-nav-group={g.key} data-open={open ? "true" : "false"}>
            <h2 id={`nav-${g.key}`} className="text-[15px] font-normal">
              <button type="button" aria-expanded={open} aria-controls={`nav-list-${g.key}`} onClick={() => save({ ...picks, [g.key]: !open })}
                className="flex min-h-11 w-full items-center gap-2 rounded-full px-3 text-left hover:bg-soft">
                <span className="min-w-0 flex-1">{navLabel(lang, g.label)}</span>
                <Icon name={open ? "chevronDown" : "chevronRight"} size={16} className="text-muted" />
              </button>
            </h2>
            <ul id={`nav-list-${g.key}`} hidden={!open} className="grid pb-2">
              {g.items.map((n) => {
                const on = isActive(path, n.href);
                const count = n.badge === "unread" ? unread : 0;
                return (
                  <li key={n.href}>
                    <Link href={n.href} onClick={onNavigate} aria-current={on ? "page" : undefined}
                      className={cx("flex min-h-11 items-center gap-3 rounded-full px-3 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink", on && "bg-soft font-semibold")}>
                      <Icon name={n.icon} className="text-muted" /><span className="min-w-0 flex-1">{navLabel(lang, n.label)}</span>
                      {count > 0 && (
                        <span data-testid="unread-badge" className="grid h-6 min-w-6 place-items-center rounded-full bg-teal px-1.5 text-[13px] font-bold text-white">
                          {count > MAX_BADGE_COUNT ? "99+" : count}<span className="sr-only"> unread</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <button type="button" onClick={() => save(Object.fromEntries(groups.map((g) => [g.key, !allOpen])))}
        className="flex min-h-11 w-full items-center rounded-full px-3 text-left text-[14px] text-muted hover:bg-soft">
        {allOpen ? t("shell.foldAll") : t("shell.showAll")}
      </button>
    </nav>
  );
}
