"use client";
import type { SavedReply } from "../services/page-tools";

// The page team's saved replies in the send box: tap one (or type its /shortcut and tap Use) to put it in the box.
export function SavedReplyPicker({ replies }: { replies: SavedReply[] }) {
  if (replies.length === 0) return null;
  const put = (el: HTMLElement, text: string) => {
    const box = el.closest("form")?.querySelector<HTMLTextAreaElement>("textarea[name=body]");
    if (!box) return;
    const typed = box.value.trim();
    box.value = /^\/[a-z0-9_-]+$/.test(typed) || !typed ? text : `${box.value} ${text}`;
    box.focus();
  };
  return (
    <details className="text-[14.5px]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Saved replies</summary>
      <ul className="flex flex-wrap gap-1 pt-1" aria-label="Saved replies">
        {replies.map((r) => (
          <li key={r.id}><button type="button" onClick={(e) => put(e.currentTarget, r.body)} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3 hover:bg-soft">
            {r.title}{r.shortcut && <span className="ml-1 text-muted">/{r.shortcut}</span>}</button></li>
        ))}
      </ul>
    </details>
  );
}
