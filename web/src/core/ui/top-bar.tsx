"use client";
import Link from "next/link";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Icon, type IconName } from "@core/ui/icons";
import { useDismiss } from "@core/ui/use-dismiss";
import { useShell } from "./shell-context";
import { useT } from "@core/i18n/client";

const AVATAR_SIZE = 34;
const SIDEBAR_ICON_SIZE = 20;
const SEARCH_ICON_SIZE = 16;
const ACTION_ICON_SIZE = 20;
const MENU_ICON_SIZE = 18;
const MAX_BADGE_COUNT = 99;

const QUICK_ACTIONS: ReadonlyArray<{ href: string; label: string; icon: IconName }> = [
  { href: "/feed/new", label: "New post", icon: "pencil" },
  { href: "/chat", label: "Ask AI", icon: "sparkles" },
  { href: "/horses", label: "My horses", icon: "horse" },
  { href: "/uploads", label: "Scan papers", icon: "doc" },
  { href: "/care", label: "Log care", icon: "shield" },
];

// Apple + X persistent top bar: 1-tap Profile Avatar (+ 1-tap Settings gear), centered Universal Search Pill,
// and clean top-right Notification Bell + Quick '+' menu + screen-specific actions.
export function TopBar({ title, phoneTitle, children }: { title: ReactNode; phoneTitle?: ReactNode; children?: ReactNode }) {
  const { openDrawer, sidebarCollapsed, setSidebarCollapsed, user } = useShell();
  const t = useT();
  const [quickOpen, setQuickOpen] = useState(false);
  const quickBox = useRef<HTMLDivElement>(null);
  const closeQuick = useCallback(() => setQuickOpen(false), []);
  useDismiss(quickBox, quickOpen, closeQuick);

  const profileHref = user?.handle ? `/members/${user.handle}` : "/account";
  const unread = user?.unread ?? 0;
  const initials = initialsOf(user?.firstName, user?.lastName);

  return (
    <header className="sticky top-0 z-20 flex h-[60px] shrink-0 items-center gap-1 border-b border-line bg-main px-2.5 min-[420px]:gap-2 md:h-16 md:gap-3 md:px-5">
      <div className="flex shrink-0 items-center gap-1">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label={t("shell.openSidebar")}
            className="hidden h-10 w-10 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink md:grid"
          >
            <Icon name="sidebar" size={SIDEBAR_ICON_SIZE} />
          </button>
        )}
        <button
          type="button"
          onClick={openDrawer}
          aria-label={t("shell.openMenu")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink hover:bg-soft md:hidden"
        >
          <Icon name="menu" size={ACTION_ICON_SIZE} />
        </button>
        <Link
          href={profileHref}
          title="My profile"
          className="hidden h-10 w-10 shrink-0 place-items-center rounded-full no-underline transition-transform active:scale-95 hover:bg-soft min-[340px]:grid"
        >
          <Avatar initials={initials} size={AVATAR_SIZE} className="border-line-strong" />
          <span className="sr-only">My profile</span>
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          title="Settings"
          className="hidden h-10 w-10 shrink-0 place-items-center rounded-full text-muted no-underline hover:bg-soft hover:text-ink min-[385px]:grid"
        >
          <Icon name="settings" size={ACTION_ICON_SIZE} />
        </Link>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
        <div className="hidden min-w-0 max-w-[200px] truncate text-[15px] font-semibold text-ink lg:block">
          {phoneTitle ? (
            <>
              <span className="md:hidden">{phoneTitle}</span>
              <span className="hidden md:inline">{title}</span>
            </>
          ) : (
            title
          )}
        </div>
        <Link
          href="/search"
          aria-label="Search horses, events, riders..."
          className="hidden h-10 min-w-0 flex-1 max-w-[440px] items-center justify-center gap-2 rounded-full border border-line bg-soft/80 px-1 sm:justify-start sm:px-3.5 text-[14px] text-muted no-underline transition-colors hover:border-control-line hover:bg-soft hover:text-ink min-[260px]:flex"
        >
          <Icon name="search" size={SEARCH_ICON_SIZE} className="shrink-0 text-muted" />
          <span className="hidden truncate sm:inline">Search horses, events, riders...</span>
        </Link>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Link
          href="/notifications"
          title="Notifications"
          className="relative grid h-10 w-10 place-items-center rounded-full text-ink no-underline hover:bg-soft hover:text-ink"
        >
          <Icon name="bell" size={ACTION_ICON_SIZE} />
          <span className="sr-only">
            {unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
          </span>
          {unread > 0 && (
            <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-teal px-1 text-[10px] font-bold leading-none text-white">
              {unread > MAX_BADGE_COUNT ? "99+" : unread}
            </span>
          )}
        </Link>

        <div ref={quickBox} className="relative">
          <button
            type="button"
            onClick={() => setQuickOpen((v) => !v)}
            aria-label="Quick actions"
            aria-expanded={quickOpen}
            aria-haspopup="menu"
            title="Quick actions"
            className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-ink transition-colors hover:bg-soft"
          >
            <Icon name="plus" size={ACTION_ICON_SIZE} />
          </button>
          {quickOpen && (
            <div
              role="menu"
              aria-label="Quick actions"
              className="absolute right-0 top-full z-30 mt-2 w-48 rounded-[16px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]"
            >
              {QUICK_ACTIONS.map((a) => (
                <Link
                  key={a.href}
                  role="menuitem"
                  href={a.href}
                  onClick={closeQuick}
                  className="flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-[14.5px] font-medium text-ink no-underline hover:bg-soft hover:text-ink"
                >
                  <Icon name={a.icon} size={MENU_ICON_SIZE} className="text-teal" />
                  <span>{a.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {children}
      </div>
    </header>
  );
}
