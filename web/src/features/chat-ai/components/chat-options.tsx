"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { useDismiss } from "@core/ui/use-dismiss";
import { deleteChat } from "../actions/delete-chat";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Icon } from "@core/ui/icons";
import { renameChat, type RenameState } from "../actions/rename-chat";

// Laptop "…" menu in the top bar for the open chat: rename, copy the link, delete.
// A new chat's own page can finish loading after the menu is opened; that load remounts this menu, so the open chat is remembered.
const BARE_2000 = 2000;
let keptMenu: string | null = null;
export function ChatOptions({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(() => keptMenu === id);
  const [renaming, setRenaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => { keptMenu = null; setOpen(false); setRenaming(false); }, []);
  useDismiss(box, open, close);
  const copy = async () => {
    // Chats are private to their owner, so this link opens the chat only for the person who is signed in as its owner.
    try { await navigator.clipboard.writeText(`${window.location.origin}/chat/${id}`); setCopied(true); setTimeout(() => setCopied(false), BARE_2000); } catch { /* clipboard blocked */ }
  };
  return (
    <div ref={box} className="relative hidden md:block">
      <button type="button" aria-label="Chat options" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => { const next = !v; keptMenu = next ? id : null; return next; })}
        className="grid h-11 w-11 place-items-center rounded-[10px] text-muted hover:bg-soft hover:text-ink">
        <Icon name="more" size={22} />
      </button>
      {open && (
        <div role="menu" aria-label="Chat options" className="absolute right-0 top-full z-30 mt-1 w-64 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {renaming ? <RenameForm id={id} title={title} done={close} /> : (
            <>
              <button role="menuitem" type="button" onClick={() => setRenaming(true)}
                className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
                <Icon name="pencil" className="text-muted" />Rename
              </button>
              <button role="menuitem" type="button" onClick={copy} title="Only you can open this link"
                className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
                <Icon name={copied ? "check" : "copy"} className="text-muted" />{copied ? "Link copied" : "Copy link"}
              </button>
              <form action={deleteChat}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="current" value="1" />
                <ConfirmButton role="menuitem" label="Delete this chat" confirmLabel="Tap again to delete"
                  className="flex min-h-11 w-full items-center rounded-[10px] px-3 text-left text-[15px] font-semibold text-error hover:bg-error-soft" />
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function RenameForm({ id, title, done }: { id: string; title: string; done: () => void }) {
  const [state, action, pending] = useActionState<RenameState, FormData>(renameChat, {});
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.select(); }, []);
  useEffect(() => { if (state.ok) done(); }, [state.ok, done]);
  return (
    <form action={action} className="grid gap-1 p-1">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="rename-open-chat" className="sr-only">New name for this chat</label>
      <input ref={input} id="rename-open-chat" name="title" defaultValue={title} maxLength={120} required
        onKeyDown={(e) => { if (e.key === "Escape") done(); }}
        className="min-h-11 w-full rounded-[10px] border-[1.5px] border-teal bg-card px-3 text-[15px]" />
      <div className="flex gap-1">
        <button className="min-h-11 rounded-[10px] bg-teal px-4 text-[14px] font-semibold text-white" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={done} className="min-h-11 rounded-[10px] px-4 text-[14px] font-semibold hover:bg-soft">Cancel</button>
      </div>
      {state.error && <p role="alert" className="text-[14px] font-semibold text-error">{state.error}</p>}
    </form>
  );
}
