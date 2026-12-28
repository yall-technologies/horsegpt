"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { UNREAD_EVENT, latestUnread } from "@/components/social/unread-sync";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { AccountMenu, type ShellMe } from "./account-menu";
import { ChatHistory, type ChatSummary } from "@features/chat-ai";
import { NAV_GROUPS, isActive } from "../config/nav";
import { pathIsOff } from "@core/switches/app-paths";
import { useShell } from "@core/ui/shell-context";
import { navLabel } from "@core/i18n";
import { useLang, useT } from "@core/i18n/client";

const BARE_99 = 99;
// Newest chats above the places. A laptop window is short, so fewer leave room for the places; "Show all" opens the rest.
const DRAWER_CHATS = 5;
const LAPTOP_CHATS = 2;
const NAV_OPEN_KEY = "hg.nav.open";
const NAV_OPEN_EVENT = "hg-nav-open";
// Open/fold picks live in localStorage; the sidebar and the phone drawer both follow them.
function subscribePicks(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(NAV_OPEN_EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(NAV_OPEN_EVENT, cb); };
}
function readPicks() {
  try { return localStorage.getItem(NAV_OPEN_KEY) || "{}"; } catch { return "{}"; }
}

// Cream sidebar: logo, New chat, the main places, chat history, account. Used on laptops and,
// inside the drawer, on phones.
export function Sidebar({ me, chats, inDrawer, onClose }: { me: ShellMe; chats: ChatSummary[]; inDrawer?: boolean; onClose?: () => void }) {
  const path = usePathname();
  // On the Notifications page the page's own fresh count wins over the menu's short-lived copy.
  const [fresh, setFresh] = useState<number | null>(latestUnread());
  useEffect(() => {
    const on = (e: Event) => setFresh(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener(UNREAD_EVENT, on);
    return () => window.removeEventListener(UNREAD_EVENT, on);
  }, []);
  const unread = path?.startsWith("/notifications") && fresh != null ? fresh : me.unread ?? 0;
  const { setSidebarCollapsed } = useShell();
  const lang = useLang();
  const t = useT();
  // Groups fold to their heading so the list is short (Kinnon's comment 5RMWGMDatQub: less scrolling).
  // Today and the group holding the current page start open; a person's own open/fold picks are kept on this device.
  const raw = useSyncExternalStore(subscribePicks, readPicks, () => "{}");
  const picks = useMemo<Record<string, boolean>>(() => { try { return JSON.parse(raw) || {}; } catch { return {}; } }, [raw]);
  const save = (next: Record<string, boolean>) => {
    try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    window.dispatchEvent(new Event(NAV_OPEN_EVENT));
  };
  const { offApps } = useShell();
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => (!n.pro || me.isPro) && !pathIsOff(n.href, offApps)) })).filter((g) => g.items.length);
  const hasActive = (g: (typeof groups)[number]) => g.items.some((n) => isActive(path, n.href));
  const isOpen = (g: (typeof groups)[number]) => picks[g.key] ?? (g.key === "today" || hasActive(g));
  const allOpen = groups.every(isOpen);
  return (
    <div className="flex h-full flex-col bg-side px-3 pb-3 pt-3.5">
      <div className="flex items-center gap-2.5 px-1.5 pb-3.5">
        <Link href="/chat" onClick={onClose} className="flex min-h-11 flex-1 items-center gap-2.5 text-ink no-underline hover:text-ink" aria-label={t("shell.newChatHome")}>
          <Image src="/logo-96.png" alt="" width={34} height={34} className="rounded-[9px]" priority />
          <span className="text-[19px] font-bold tracking-[-.01em]">HorseGPT</span>
        </Link>
        {inDrawer ? (
          <button type="button" onClick={onClose} aria-label={t("shell.closeMenu")} data-autofocus
            className="grid h-12 w-12 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name="close" size={24} />
          </button>
        ) : (
          <button type="button" onClick={() => setSidebarCollapsed(true)} aria-label={t("shell.closeSidebar")}
            className="grid h-11 w-11 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name="sidebar" size={22} />
          </button>
        )}
      </div>

      <Link href="/chat" onClick={onClose}
        className="flex min-h-[52px] items-center gap-2.5 rounded-[12px] border border-line bg-card px-4 text-[16px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink">
        <Icon name="newChat" size={22} className="text-teal" />{t("shell.newChat")}
      </Link>

      {/* Past chats first (under New chat), then the places in labelled groups. One scroll box, so every link and the account menu stay reachable on short phone screens. */}
      <div className="-mx-1 mt-2.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1" tabIndex={0} role="region" aria-label={t("shell.main")}>
        <nav aria-label={t("shell.yourChats")} className="mb-2">
          <ChatHistory chats={chats} onNavigate={onClose} limit={inDrawer ? DRAWER_CHATS : LAPTOP_CHATS} />
        </nav>
        <nav aria-label={t("shell.main")} className="mb-1.5">
          {groups.map((g) => {
            const items = g.items;
            const open = isOpen(g);
            return (
              <section key={g.key} aria-labelledby={`nav-${g.key}`} data-nav-group={g.key} data-open={open ? "true" : "false"}>
                <h2 id={`nav-${g.key}`} className="pt-1.5 text-[12.5px] font-semibold tracking-[.02em] text-muted">
                  <button type="button" aria-expanded={open} aria-controls={`nav-list-${g.key}`}
                    onClick={() => save({ ...picks, [g.key]: !open })}
                    className="flex min-h-11 w-full items-center gap-2 rounded-[10px] px-3 text-left hover:bg-soft">
                    <span className="min-w-0 flex-1">{navLabel(lang, g.label)}</span>
                    {!open && <span className="text-[12px] font-normal" aria-hidden="true">{items.length}</span>}
                    <Icon name={open ? "chevronDown" : "chevronRight"} size={18} />
                  </button>
                </h2>
                <ul id={`nav-list-${g.key}`} hidden={!open} className="grid gap-0.5">
                  {items.map((n) => {
                    const on = isActive(path, n.href);
                    const count = n.badge === "unread" ? unread : 0;
                    return (
                      <li key={n.href}>
                        <Link href={n.href} onClick={onClose} aria-current={on ? "page" : undefined}
                          className={cx("flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink",
                            on && "bg-soft font-semibold")}>
                          <Icon name={n.icon} className="text-muted" /><span className="min-w-0 flex-1">{navLabel(lang, n.label)}</span>
                          {count > 0 && (
                            <span data-testid="unread-badge" className="grid h-6 min-w-6 place-items-center rounded-full bg-teal px-1.5 text-[13px] font-bold text-white">
                              {count > BARE_99 ? "99+" : count}<span className="sr-only"> unread</span>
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
            className="mt-1.5 flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[14px] text-muted hover:bg-soft">
            {allOpen ? t("shell.foldAll") : t("shell.showAll")}
          </button>
        </nav>
      </div>

      <AccountMenu me={me} onNavigate={onClose} />
    </div>
  );
}
