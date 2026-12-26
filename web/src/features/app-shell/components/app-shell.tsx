"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@core/ui/cx";
import type { ShellMe } from "./account-menu";
import type { ChatSummary } from "@features/chat-ai";
import { titleFor } from "../config/nav";
import { ShellContext } from "@core/ui/shell-context";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { AppsDockSheet } from "./apps-dock-sheet";
import { useSwipeNav } from "../hooks/use-swipe-nav";
import { PageHelper } from "@features/chat-ai";
import { TopBar } from "@core/ui/top-bar";
import { PhoneBanner } from "./phone-banner";
import { AppOffGate } from "./app-off-gate";
import { FeedbackSheet } from "@features/admin-support";
import { navLabel } from "@core/i18n";
import { useLang, useT } from "@core/i18n/client";

const NONE_OFF: readonly string[] = [];

// Frame for every signed-in screen.
// Desktop: cream sidebar on the left (collapsible) + persistent Apple/X TopBar.
// Phone: persistent Apple/X TopBar (Profile Avatar, Universal Search Pill, Bell, Quick '+'),
// horizontal swipe navigation between Feed/Horses/AI/Cash, persistent 5-slot bottom thumb bar
// (including on /chat), and the Apple App Store-style Apps Dock Sheet.
export function AppShell({
  me,
  chats,
  feedback = null,
  phoneBanner = false,
  offApps = NONE_OFF,
  banner = null,
  children,
}: {
  me: ShellMe;
  chats: ChatSummary[];
  feedback?: string | null;
  phoneBanner?: boolean;
  offApps?: readonly string[];
  banner?: string | null;
  children: ReactNode;
}) {
  const path = usePathname();
  const isChat = path === "/chat" || path.startsWith("/chat/");
  const [drawer, setDrawer] = useState(false);
  const [appsDock, setAppsDock] = useState(false);
  const lang = useLang();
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
  const swipeHandlers = useSwipeNav(offApps);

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
      offApps,
    }),
    [openDrawer, openAppsDock, collapsed, feedback, openFeedback, shellUser, offApps]
  );

  const modalOpen = drawer || appsDock;

  return (
    <ShellContext.Provider value={ctx}>
      <div className="relative flex h-[var(--app-h,100dvh)] overflow-hidden bg-main">
        {!collapsed && (
          <aside aria-label={t("shell.sidebar")} className="hidden w-[288px] shrink-0 border-r border-line md:block">
            <Sidebar me={me} chats={chats} />
          </aside>
        )}

        <div
          className="flex min-w-0 flex-1 flex-col"
          inert={modalOpen || undefined}
          onTouchStart={swipeHandlers.onTouchStart}
          onTouchMove={swipeHandlers.onTouchMove}
          onTouchEnd={swipeHandlers.onTouchEnd}
        >
          {phoneBanner && <PhoneBanner />}
          {banner && <p role="status" className="shrink-0 border-b border-line bg-gold-soft px-4 py-2 text-center text-[15px] font-semibold">{banner}</p>}
          {isChat ? (
            <>
              {/* ChatView renders the shared persistent TopBar with chat-specific options so there is only one header landmark. */}
              <main id="main" className="flex min-h-0 flex-1 flex-col"><AppOffGate>{children}</AppOffGate></main>
              {feedback && <FeedbackFooter onOpen={openFeedback} />}
              <TabBar />
            </>
          ) : (
            <>
              <TopBar title={navLabel(lang, titleFor(path))}>
                <PageHelper key={path} />
              </TopBar>
              <main id="main" className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-2 md:px-8 md:pt-4"><AppOffGate>{children}</AppOffGate></div>
              </main>
              {feedback && <FeedbackFooter onOpen={openFeedback} />}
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

// Phone only: a thin line above the tab bar, on every signed-in screen, during the private test.
function FeedbackFooter({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-1 border-t border-line bg-side px-4 text-[15px] md:hidden">
      <span className="text-muted">Testing HorseGPT?</span>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className="min-h-12 px-2 font-semibold text-teal underline underline-offset-[3px] hover:text-teal-dark"
      >
        Send feedback
      </button>
    </div>
  );
}

function Drawer({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={cx("absolute inset-y-0 left-0 w-[86%] max-w-[320px] border-r border-line shadow-[var(--shadow-pop)]")}
      >
        {children}
      </div>
    </div>
  );
}
