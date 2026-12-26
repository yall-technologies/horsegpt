"use client";
import { useTransition } from "react";
import { Icon, cx } from "@core/ui";
import { ICON } from "../../config/ui";
import { reactionOf } from "../../config/reactions";
import { reactTo } from "../../actions/react-to";
import type { ChatMessage } from "../../domain/types";

export function Reactions({ m, refresh }: { m: ChatMessage; refresh: () => Promise<void> }) {
  const [busy, run] = useTransition();
  if (!m.reactions.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Reactions">
      {m.reactions.map(({ kind, n, mine }) => {
        const r = reactionOf(kind);
        return r ? (
          <li key={kind}>
            <button type="button" disabled={busy} aria-pressed={mine} aria-label={`${r.label}: ${n}`} onClick={() => run(async () => { await reactTo(m.id, kind); await refresh(); })}
              className={cx("inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-[14px] font-semibold", mine ? "border-teal bg-soft text-teal-dark" : "border-line bg-card")}>
              <Icon name={r.icon} size={ICON.small} />{n}
            </button>
          </li>
        ) : null;
      })}
    </ul>
  );
}
