"use client";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { useShell } from "./shell-context";
import { useT } from "@/lib/i18n/client";

// The quiet bar at the top of every signed-in screen: menu button on phones, the screen's title,
// and room on the right for the screen's own buttons.
export function TopBar({ title, phoneTitle, children }: { title: ReactNode; phoneTitle?: ReactNode; children?: ReactNode }) {
  const { openDrawer, sidebarCollapsed, setSidebarCollapsed } = useShell();
  const t = useT();
  return (
    <header className="flex h-[60px] shrink-0 items-center gap-1 bg-main px-2 md:h-16 md:gap-2 md:px-4">
      <button type="button" onClick={openDrawer} aria-label={t("shell.openMenu")}
        className="grid h-12 w-12 place-items-center rounded-[10px] text-ink hover:bg-soft md:hidden">
        <Icon name="menu" size={24} />
      </button>
      {sidebarCollapsed && (
        <button type="button" onClick={() => setSidebarCollapsed(false)} aria-label={t("shell.openSidebar")}
          className="hidden h-11 w-11 place-items-center rounded-[10px] text-muted hover:bg-soft md:grid">
          <Icon name="sidebar" size={22} />
        </button>
      )}
      <div className="min-w-0 flex-1 truncate px-2 text-[18px] font-bold md:text-[16.5px]">
        {phoneTitle ? <><span className="md:hidden">{phoneTitle}</span><span className="hidden md:inline">{title}</span></> : title}
      </div>
      {children}
    </header>
  );
}
