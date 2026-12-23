"use client";
import { usePathname } from "next/navigation";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { ShellMe } from "./account-menu";
import type { ChatSummary } from "@features/chat-ai";
import { ShellContext } from "@core/ui/shell-context";
import { Drawer } from "./drawer";
import { SideRail } from "./side-rail";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { AppsDockSheet } from "./apps-dock-sheet";
import { useSwipeNav } from "../hooks/use-swipe-nav";
import { PageHelper } from "@features/chat-ai";
import { TopBar } from "@core/ui/top-bar";
import { PhoneBanner } from "./phone-banner";
import { FeedbackSheet } from "@features/admin-support";
import { useT } from "@core/i18n/client";

// Frame for every signed-in screen.
// Laptop: a short sidebar that closes to an icon rail, and a top bar with search.
// Phone: photo (menu), search and notifications on top; a floating five-button bar below; swipe sideways
// between Feed, Horses, AI and Cash; Apps opens as a sheet.
export function AppShell({
  me,
  chats,
  feedback = null,
  phoneBanner = false,
  children,
}: {
  me: ShellMe;
  chats: ChatSummary[];
  feedback?: string | null;
  phoneBanner?: boolean;
  children: ReactNode;
}) {
  const path = usePathname();
  const isChat = path === "/chat" || path.startsWith("/chat/");
  const [drawer, setDrawer] = useState(false);
  const [appsDock, setAppsDock] = useState(false);
  const t = useT();
  const [collapsed, setCollapsed] = useState(false);
  const openDrawer = useCallback(() => setDrawer(true), []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const openAppsDock = useCallback(() => setAppsDock(true), []);
  const closeAppsDock = useCallback(() => setAppsDock(false), []);
  const [sheet, setSheet] = useState(false);
  const openFeedback = useCallback(() => {
    setDrawer(false);
    setAppsDock(false);
    setSheet(true);
  }, []);
  const closeFeedback = useCallback(() => setSheet(false), []);
  const swipeHandlers = useSwipeNav();

  const shellUser = useMemo(
    () => ({
      firstName: me.firstName,
      lastName: me.lastName,
      handle: me.handle,
      unread: me.unread ?? 0,
    }),
    [me.firstName, me.lastName, me.handle, me.unread]
  );

  const ctx = useMemo(
    () => ({
      openDrawer,
      openAppsDock,
      sidebarCollapsed: collapsed,
      setSidebarCollapsed: setCollapsed,
      openFeedback: feedback ? openFeedback : null,
      user: shellUser,
    }),
    [openDrawer, openAppsDock, collapsed, feedback, openFeedback, shellUser]
  );

  const modalOpen = drawer || appsDock;

  return (
    <ShellContext.Provider value={ctx}>
      <div className="relative flex h-[var(--app-h,100dvh)] overflow-hidden bg-main">
        <aside aria-label={t("shell.sidebar")} className={collapsed ? "hidden w-[72px] shrink-0 md:block" : "hidden w-[264px] shrink-0 md:block"}>
          {collapsed ? <SideRail me={me} /> : <Sidebar me={me} chats={chats} />}
        </aside>

        <div
          className="flex min-w-0 flex-1 flex-col"
          inert={modalOpen || undefined}
          onTouchStart={swipeHandlers.onTouchStart}
          onTouchMove={swipeHandlers.onTouchMove}
          onTouchEnd={swipeHandlers.onTouchEnd}
        >
          {phoneBanner && <PhoneBanner />}
          {isChat ? (
            <>
              {/* ChatView renders the shared persistent TopBar with chat-specific options so there is only one header landmark. */}
              <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
              <TabBar />
            </>
          ) : (
            <>
              <TopBar>
                <PageHelper key={path} />
              </TopBar>
              <main id="main" className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-1 md:px-8 md:pt-2">{children}</div>
              </main>
              <TabBar />
            </>
          )}
        </div>

        {feedback && <FeedbackSheet open={sheet} onClose={closeFeedback} version={feedback} />}
        {drawer && (
          <Drawer onClose={closeDrawer} label={t("shell.menu")}>
            <Sidebar me={me} chats={chats} inDrawer onClose={closeDrawer} />
          </Drawer>
        )}
        <AppsDockSheet open={appsDock} onClose={closeAppsDock} />
      </div>
    </ShellContext.Provider>
  );
}
