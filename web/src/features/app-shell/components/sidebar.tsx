"use client";
import Image from "next/image";
import Link from "next/link";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Icon } from "@core/ui/icons";
import { useShell } from "@core/ui/shell-context";
import { useT } from "@core/i18n/client";
import { ChatHistory, type ChatSummary } from "@features/chat-ai";
import { AccountMenu, type ShellMe } from "./account-menu";
import { AllPlaces } from "./all-places";
import { PrimaryLinks } from "./primary-links";

const RECENT_CHATS = 3;

// The menu: who you are, the everyday places, your last chats, then every other place folded away.
// The laptop sidebar and the phone's slide-out menu are the same list.
export function Sidebar({ me, chats, inDrawer, onClose }: { me: ShellMe; chats: ChatSummary[]; inDrawer?: boolean; onClose?: () => void }) {
  const { setSidebarCollapsed } = useShell();
  const t = useT();
  return (
    <div className="flex h-full flex-col px-3 pb-2 pt-3">
      <div className="flex items-start gap-2 pb-2">
        {inDrawer ? (
          <Link href={me.handle ? `/members/${me.handle}` : "/account"} onClick={onClose} className="min-w-0 flex-1 rounded-[16px] px-3 py-1 text-ink no-underline hover:text-ink">
            <Avatar initials={initialsOf(me.firstName, me.lastName)} size={48} />
            <span className="mt-2 block truncate text-[20px] font-bold tracking-[-.02em]">{me.firstName} {me.lastName}</span>
            {me.handle ? <span className="block truncate text-[15px] text-muted">@{me.handle}</span> : null}
          </Link>
        ) : (
          <Link href="/chat" className="flex min-h-11 flex-1 items-center gap-2.5 px-2 text-ink no-underline hover:text-ink" aria-label={t("shell.newChatHome")}>
            <Image src="/logo-96.png" alt="" width={32} height={32} className="rounded-[9px]" priority />
            <span className="text-[19px] font-bold tracking-[-.02em]">HorseGPT</span>
          </Link>
        )}
        <button type="button" onClick={inDrawer ? onClose : () => setSidebarCollapsed(true)} data-autofocus={inDrawer || undefined}
          aria-label={t(inDrawer ? "shell.closeMenu" : "shell.closeSidebar")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-soft">
          <Icon name={inDrawer ? "close" : "sidebar"} size={22} />
        </button>
      </div>

      {/* One scroll box, so every link and the account menu stay reachable on short phone screens. */}
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1" tabIndex={0} role="region" aria-label={t("shell.menu")}>
        <nav aria-label="Everyday places"><PrimaryLinks onNavigate={onClose} /></nav>
        <Link href="/chat" onClick={onClose}
          className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-full bg-soft px-4 text-[15px] font-semibold text-ink no-underline hover:bg-line hover:text-ink">
          <Icon name="newChat" size={20} />{t("shell.newChat")}
        </Link>
        <nav aria-label={t("shell.yourChats")} className="mt-2">
          <ChatHistory chats={chats} onNavigate={onClose} limit={RECENT_CHATS} />
        </nav>
        <AllPlaces me={me} onNavigate={onClose} />
      </div>

      <AccountMenu me={me} onNavigate={onClose} />
    </div>
  );
}
