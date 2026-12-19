"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx } from "@core/ui/cx";
import type { ShellMe } from "./account-menu";
import type { ChatSummary } from "@features/chat-ai/components/chat-history";
import { titleFor } from "../config/nav";
import { ShellContext } from "./shell-context";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { PageHelper } from "@features/chat-ai/components/page-helper";
import { TopBar } from "./top-bar";
import { Icon } from "@core/ui/icons";
import Link from "next/link";
import { PhoneBanner } from "./phone-banner";
import { FeedbackSheet } from "@/components/feedback/feedback-sheet";
import { navLabel } from "@core/i18n";
import { useLang, useT } from "@core/i18n/client";

// Frame for every signed-in screen.
// Laptop: cream sidebar on the left (can be closed). Phone: top bar with a menu button that opens the
// sidebar as a drawer, and a bottom tab bar.
// Chat screens draw their own top bar and composer and fill the height ("bare"); every other screen
// gets the standard top bar and a centered, scrolling page column.
// feedback: the app version string when this build shows "Send feedback" (private test), otherwise null.
export function AppShell({ me, chats, feedback = null, phoneBanner = false, children }: { me: ShellMe; chats: ChatSummary[]; feedback?: string | null; phoneBanner?: boolean; children: ReactNode }) {
  const path = usePathname();
  const bare = path === "/chat" || path.startsWith("/chat/");
  const [drawer, setDrawer] = useState(false);
  const lang = useLang();
  const t = useT();
  const [collapsed, setCollapsed] = useState(false);
  const openDrawer = useCallback(() => setDrawer(true), []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const [sheet, setSheet] = useState(false);
  const openFeedback = useCallback(() => { setDrawer(false); setSheet(true); }, []);
  const closeFeedback = useCallback(() => setSheet(false), []);
  const ctx = useMemo(() => ({ openDrawer, sidebarCollapsed: collapsed, setSidebarCollapsed: setCollapsed, openFeedback: feedback ? openFeedback : null }),
    [openDrawer, collapsed, feedback, openFeedback]);

  return (
    <ShellContext.Provider value={ctx}>
      <div className="flex h-[var(--app-h,100dvh)] overflow-hidden bg-main">
        {!collapsed && (
          <aside aria-label={t("shell.sidebar")} className="hidden w-[288px] shrink-0 border-r border-line md:block">
            <Sidebar me={me} chats={chats} />
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col" inert={drawer || undefined}>
          {phoneBanner && <PhoneBanner />}
          {bare ? (
            <>
              <main id="main" className="flex min-h-0 flex-1 flex-col">{children}</main>
              {feedback && <FeedbackFooter onOpen={openFeedback} />}
            </>
          ) : (
            <>
              <TopBar title={navLabel(lang, titleFor(path))}>
                {/* Ask AI: in the top bar on phones (nothing at the bottom to cover), bottom right on bigger screens. */}
                <Link href="/search" aria-label="Search HorseGPT" title="Search"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-ink no-underline hover:bg-soft">
                  <Icon name="search" size={22} />
                </Link>
                <PageHelper key={path} />
              </TopBar>
              <main id="main" className="min-h-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-1.5 md:px-8 md:pt-3.5">{children}</div>
              </main>
              {feedback && <FeedbackFooter onOpen={openFeedback} />}
              <TabBar />
            </>
          )}
        </div>

        {feedback && <FeedbackSheet open={sheet} onClose={closeFeedback} version={feedback} />}
        {drawer && <Drawer onClose={closeDrawer} label={t("shell.menu")}><Sidebar me={me} chats={chats} inDrawer onClose={closeDrawer} /></Drawer>}
      </div>
    </ShellContext.Provider>
  );
}

// Phone only: a thin line above the tab bar, on every signed-in screen, during the private test.
function FeedbackFooter({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-1 border-t border-line bg-side px-4 text-[15px] md:hidden">
      <span className="text-muted">Testing HorseGPT?</span>
      <button type="button" onClick={onOpen} aria-haspopup="dialog"
        className="min-h-12 px-2 font-semibold text-teal underline underline-offset-[3px] hover:text-teal-dark">Send feedback</button>
    </div>
  );
}

function Drawer({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); back?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label}
        className={cx("absolute inset-y-0 left-0 w-[86%] max-w-[320px] border-r border-line shadow-[var(--shadow-pop)]")}>
        {children}
      </div>
    </div>
  );
}
