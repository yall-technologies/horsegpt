"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deleteChat } from "../actions/delete-chat";
import { renameChat, type RenameState } from "../actions/rename-chat";
import { ChatSearch } from "./chat-search";
import type { ChatSummary } from "../domain/chat-summary";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { useDismiss } from "@core/ui/use-dismiss";

const BARE_3 = 3;
const BARE_4 = 4;
const BARE_7 = 7;
const BARE_30 = 30;
export type { ChatSummary };

const noop = () => () => {};
// Date groups use the phone's own clock, so they are worked out only in the browser.
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

function groupChats(chats: ChatSummary[], now: Date) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  const groups: { label: string; items: ChatSummary[] }[] = [
    { label: "Today", items: [] }, { label: "Yesterday", items: [] },
    { label: "Previous 7 days", items: [] }, { label: "Previous 30 days", items: [] }, { label: "Earlier", items: [] },
  ];
  for (const c of chats) {
    const t = new Date(c.updated_at).getTime();
    const g = t >= startOfToday ? 0 : t >= startOfToday - day ? 1 : t >= startOfToday - BARE_7 * day ? 2 : t >= startOfToday - BARE_30 * day ? BARE_3 : BARE_4;
    groups[g]?.items.push(c);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function ChatHistory({ chats, onNavigate, limit }: { chats: ChatSummary[]; onNavigate?: () => void; limit?: number }) {
  const mounted = useMounted();
  const [all, setAll] = useState(false);
  const shown = limit && !all ? chats.slice(0, limit) : chats;
  const groups = mounted ? groupChats(shown, new Date()) : [{ label: "Recent chats", items: shown }];
  if (chats.length === 0) {
    return <p className="px-3 py-2 text-[14px] text-muted">Your chats show up here. Other members can’t see them. The HorseGPT team can read them to fix problems and keep people safe.</p>;
  }
  return (
    <div>
      <ChatSearch chats={chats} onNavigate={onNavigate} />
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h2 className="px-3 pb-1.5 pt-3 text-[12.5px] font-semibold tracking-[.02em] text-muted">{g.label}</h2>
          <ul>
            {g.items.map((c) => <ChatRow key={c.id} chat={c} onNavigate={onNavigate} />)}
          </ul>
        </section>
      ))}
      {limit && chats.length > limit && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
          className="mt-1 flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[14.5px] font-semibold text-teal-dark hover:bg-soft">
          {all ? "Show fewer chats" : `Show all ${chats.length} chats`}
        </button>
      )}
    </div>
  );
}

function ChatRow({ chat, onNavigate }: { chat: ChatSummary; onNavigate?: () => void }) {
  const path = usePathname();
  const href = `/chat/${chat.id}`;
  const current = path === href;
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const box = useRef<HTMLLIElement>(null);
  const close = useCallback(() => setMenu(false), []);
  useDismiss(box, menu, close);

  if (renaming) return <RenameRow chat={chat} done={() => setRenaming(false)} />;
  return (
    <li ref={box}>
      <div className="group relative">
      <Link href={href} onClick={onNavigate} aria-current={current ? "page" : undefined}
        className={cx("block min-h-11 truncate rounded-[10px] py-2.5 pl-3 pr-11 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink",
          current && "bg-soft font-semibold")}>
        {chat.title}
      </Link>
      <button type="button" aria-label={`Options for ${chat.title}`} aria-expanded={menu} aria-haspopup="menu"
        onClick={() => setMenu((v) => !v)}
        className={cx("absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-[8px] text-muted hover:bg-line hover:text-ink",
          "md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100", (menu || current) && "md:opacity-100")}>
        <Icon name="more" />
      </button>
      </div>
      {menu && (
        <div role="menu" aria-label={`Options for ${chat.title}`}
          className="mx-1 mb-1 mt-0.5 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          <button role="menuitem" type="button" onClick={() => { setMenu(false); setRenaming(true); }}
            className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
            <Icon name="pencil" className="text-muted" />Rename
          </button>
          <form action={deleteChat}>
            <input type="hidden" name="id" value={chat.id} />
            <input type="hidden" name="current" value={current ? "1" : "0"} />
            <ConfirmButton role="menuitem" label="Delete" confirmLabel="Tap again to delete"
              className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] font-semibold text-error hover:bg-error-soft" />
          </form>
        </div>
      )}
    </li>
  );
}

function RenameRow({ chat, done }: { chat: ChatSummary; done: () => void }) {
  const [state, action, pending] = useActionState<RenameState, FormData>(renameChat, {});
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.select(); }, []);
  useEffect(() => { if (state.ok) done(); }, [state.ok, done]);
  return (
    <li className="px-1 py-1">
      <form action={action} className="grid gap-1">
        <input type="hidden" name="id" value={chat.id} />
        <label htmlFor={`rename-${chat.id}`} className="sr-only">New name for this chat</label>
        <input ref={input} id={`rename-${chat.id}`} name="title" defaultValue={chat.title} maxLength={120} required
          onKeyDown={(e) => { if (e.key === "Escape") done(); }}
          className="min-h-11 w-full rounded-[10px] border-[1.5px] border-teal bg-card px-3 text-[15px]" />
        <div className="flex gap-1">
          <button className="min-h-11 rounded-[10px] bg-teal px-4 text-[14px] font-semibold text-white" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          <button type="button" onClick={done} className="min-h-11 rounded-[10px] px-4 text-[14px] font-semibold hover:bg-soft">Cancel</button>
        </div>
        {state.error && <p role="alert" className="text-[14px] font-semibold text-error">{state.error}</p>}
      </form>
    </li>
  );
}
