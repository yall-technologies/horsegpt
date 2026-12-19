"use client";
import type { MentionChoice } from "../services/mention-choices";

// Tap a name to put "@handle " into the message box (works in the form this sits in).
export function MentionPicker({ choices, allowAll }: { choices: MentionChoice[]; allowAll: boolean }) {
  const items = allowAll ? [{ handle: "all", name: "Everyone" }, ...choices] : choices;
  if (items.length === 0) return null;
  const put = (el: HTMLElement, handle: string) => {
    const box = el.closest("form")?.querySelector<HTMLTextAreaElement>("textarea[name=body]");
    if (!box) return;
    const at = box.selectionStart ?? box.value.length;
    const add = `@${handle} `;
    box.value = box.value.slice(0, at) + add + box.value.slice(at);
    box.focus();
    box.setSelectionRange(at + add.length, at + add.length);
  };
  return (
    <details className="text-[14.5px]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">@ Mention</summary>
      <ul className="flex max-h-40 flex-wrap gap-1 overflow-y-auto pt-1" aria-label="Mention someone">
        {items.map((c) => (
          <li key={c.handle}>
            <button type="button" onClick={(e) => put(e.currentTarget, c.handle)}
              className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3 hover:bg-soft">
              {c.name} <span className="ml-1 text-muted">@{c.handle}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
