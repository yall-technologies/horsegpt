"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { UNREAD_EVENT, latestUnread } from "@/components/social/unread-sync";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { AccountMenu, type ShellMe } from "./account-menu";
import { ChatHistory, type ChatSummary } from "./chat-history";
import { NAV_GROUPS, isActive } from "./nav";
import { useShell } from "./shell-context";
import { navLabel } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n/client";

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
          <ChatHistory chats={chats} onNavigate={onClose} limit={5} />
        </nav>
        <nav aria-label={t("shell.main")} className="mb-1.5">
          {NAV_GROUPS.map((g) => {
            const items = g.items.filter((n) => !n.pro || me.isPro);
            if (!items.length) return null;
            return (
              <section key={g.key} aria-labelledby={`nav-${g.key}`} data-nav-group={g.key}>
                <h2 id={`nav-${g.key}`} className="px-3 pb-1.5 pt-3 text-[12.5px] font-semibold tracking-[.02em] text-muted">{navLabel(lang, g.label)}</h2>
                <ul className="grid gap-0.5">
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
                              {count > 99 ? "99+" : count}<span className="sr-only"> unread</span>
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
        </nav>
      </div>

      <AccountMenu me={me} onNavigate={onClose} />
    </div>
  );
}
