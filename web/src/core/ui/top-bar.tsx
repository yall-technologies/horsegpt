"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Icon } from "@core/ui/icons";
import { QuickMenu } from "@core/ui/quick-menu";
import { useShell } from "./shell-context";
import { useT } from "@core/i18n/client";

const MAX_BADGE_COUNT = 99;

// The one top bar. Left: your photo (opens the menu). Middle: search, or whatever the screen puts there
// (chat puts its model picker). Right: the screen's own buttons, then notifications.
export function TopBar({ center, children }: { center?: ReactNode; children?: ReactNode }) {
  const { openDrawer, user } = useShell();
  const t = useT();
  const unread = user?.unread ?? 0;
  return (
    <header className="z-20 flex h-14 shrink-0 items-center gap-2 px-3 md:h-16 md:gap-3 md:px-6">
      <button type="button" onClick={openDrawer} aria-label={t("shell.openMenu")} aria-haspopup="dialog"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full md:hidden">
        <Avatar initials={initialsOf(user?.firstName, user?.lastName)} size={36} />
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-center">
        {center ?? (
          <Link href="/search"
            className="hidden h-11 w-full max-w-[520px] items-center gap-2.5 rounded-full bg-soft px-4 text-[15px] text-muted no-underline hover:text-ink min-[300px]:flex">
            <Icon name="search" size={18} /><span className="truncate">Search</span>
          </Link>
        )}
      </div>
      <div className="flex shrink-0 items-center">
        {children}
        <QuickMenu />
        <Link href="/notifications" className="relative grid h-11 w-11 place-items-center rounded-full text-ink no-underline hover:bg-soft hover:text-ink">
          <Icon name="bell" size={24} />
          <span className="sr-only">{unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}</span>
          {unread > 0 && (
            <span aria-hidden="true" className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-teal px-1 text-[11px] font-bold leading-none text-white">
              {unread > MAX_BADGE_COUNT ? "99+" : unread}
            </span>
          )}
        </Link>
      </div>
    </header>
  );
}
