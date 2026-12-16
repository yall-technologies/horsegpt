"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icons";
import { cx } from "@/components/ui/cx";
import { AccountMenu, type ShellMe } from "./account-menu";
import { ChatHistory, type ChatSummary } from "./chat-history";
import { NAV, isActive } from "./nav";
import { useShell } from "./shell-context";

// Cream sidebar: logo, New chat, the main places, chat history, account. Used on laptops and,
// inside the drawer, on phones.
export function Sidebar({ me, chats, inDrawer, onClose }: { me: ShellMe; chats: ChatSummary[]; inDrawer?: boolean; onClose?: () => void }) {
  const path = usePathname();
  const { setSidebarCollapsed } = useShell();
  return (
    <div className="flex h-full flex-col bg-side px-3 pb-3 pt-3.5">
      <div className="flex items-center gap-2.5 px-1.5 pb-3.5">
        <Link href="/chat" onClick={onClose} className="flex min-h-11 flex-1 items-center gap-2.5 text-ink no-underline hover:text-ink" aria-label="HorseGPT, new chat">
          <Image src="/logo-96.png" alt="" width={34} height={34} className="rounded-[9px]" priority />
          <span className="text-[19px] font-bold tracking-[-.01em]">HorseGPT</span>
        </Link>
        {inDrawer ? (
          <button type="button" onClick={onClose} aria-label="Close menu" data-autofocus
            className="grid h-12 w-12 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name="close" size={24} />
          </button>
        ) : (
          <button type="button" onClick={() => setSidebarCollapsed(true)} aria-label="Close sidebar"
            className="grid h-11 w-11 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name="sidebar" size={22} />
          </button>
        )}
      </div>

      <Link href="/chat" onClick={onClose}
        className="flex min-h-[52px] items-center gap-2.5 rounded-[12px] border border-line bg-card px-4 text-[16px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink">
        <Icon name="newChat" size={22} className="text-teal" />New chat
      </Link>

      <nav aria-label="Main" className="mb-1.5 mt-2.5">
        <ul className="grid gap-0.5">
          {NAV.map((n) => {
            const on = isActive(path, n.href);
            return (
              <li key={n.href}>
                <Link href={n.href} onClick={onClose} aria-current={on ? "page" : undefined}
                  className={cx("flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink",
                    on && "bg-soft font-semibold")}>
                  <Icon name={n.icon} className="text-muted" />{n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Scrolls only when there are chats: an empty scroll box has nothing to focus, so keyboards couldn't scroll it. */}
      <div className={cx("-mx-1 min-h-0 flex-1 px-1", chats.length > 0 && "overflow-y-auto")} tabIndex={chats.length > 0 ? 0 : undefined} role={chats.length > 0 ? "region" : undefined} aria-label={chats.length > 0 ? "Chat history" : undefined}>
        <nav aria-label="Your chats">
          <ChatHistory chats={chats} onNavigate={onClose} />
        </nav>
      </div>

      <AccountMenu me={me} onNavigate={onClose} />
    </div>
  );
}
