"use client";
import Link from "next/link";
import { useActionState, useId } from "react";
import { useT } from "@core/i18n/client";
import { Icon } from "@core/ui/icons";
import { searchChats, type SearchState } from "../actions/search-chats";
import { SEARCH_MAX, snippetParts } from "../domain/chat-search-shared";
import type { ChatSummary } from "../domain/chat-summary";

// Search box over the chat list: chats whose name matches, then chats with the words inside them.
export function ChatSearch({ chats, onNavigate }: { chats: ChatSummary[]; onNavigate?: () => void }) {
  const [state, action, pending] = useActionState<SearchState, FormData>(searchChats, {});
  const t = useT();
  const id = useId();
  const word = state.q?.toLowerCase();
  const named = word && state.hits ? chats.filter((c) => c.title.toLowerCase().includes(word)) : [];
  const inside = (state.hits ?? []).filter((h) => !named.some((c) => c.id === h.conversation_id));
  const row = "block min-h-11 rounded-[10px] px-3 py-2.5 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink";
  return (
    <div>
      <form action={action} role="search" className="flex items-center gap-1 px-1 pt-1">
        <label htmlFor={id} className="sr-only">{t("chatSearch.label")}</label>
        <input id={id} name="q" type="search" enterKeyHint="search" maxLength={SEARCH_MAX} defaultValue={state.q} key={state.q} placeholder={t("chatSearch.label")}
          className="min-h-11 w-full min-w-0 rounded-[10px] border border-line bg-card px-3 text-[16px]" />
        <button aria-label={t("chatSearch.button")} disabled={pending} className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-muted hover:bg-soft">
          <Icon name="search" />
        </button>
      </form>
      <div role="status">
        {pending && <p className="px-3 py-2 text-[14px] text-muted">{t("chatSearch.busy")}</p>}
        {!pending && state.error && <p className="px-3 py-2 text-[14px] font-semibold text-error">{t(state.error)}</p>}
        {!pending && state.hits && named.length + inside.length === 0 && <p className="px-3 py-2 text-[14px] text-muted">{t("chatSearch.none", { q: state.q ?? "" })}</p>}
      </div>
      {!pending && named.length + inside.length > 0 && (
        <section aria-label={t("chatSearch.found")}>
          <h2 className="px-3 pb-1.5 pt-3 text-[12.5px] font-semibold tracking-[.02em] text-muted">{t("chatSearch.found")}</h2>
          <ul>
            {named.map((c) => <li key={c.id}><Link href={`/chat/${c.id}`} onClick={onNavigate} className={row}><span className="block truncate">{c.title}</span></Link></li>)}
            {inside.map((h) => (
              <li key={h.conversation_id}>
                <Link href={`/chat/${h.conversation_id}`} onClick={onNavigate} className={row}>
                  <span className="block truncate">{h.title}</span>
                  <span className="line-clamp-2 text-[13.5px] text-muted">
                    {snippetParts(h.snippet).map((p, i) => p.hit ? <mark key={i} className="bg-transparent font-bold text-ink">{p.text}</mark> : p.text)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
