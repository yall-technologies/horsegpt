"use client";
import { useState, useTransition } from "react";
import { Icon, cx } from "@core/ui";
import { ICON } from "../../config/ui";
import { closePoll } from "../../actions/close-poll";
import { voteOn } from "../../actions/vote-on";
import type { ChatCard, ChatMessage, Result } from "../../domain/types";

/** Tap to vote, or to tick a line off a list. Names show who answered. */
export function PollBox({ m, card, refresh }: { m: Pick<ChatMessage, "id" | "mine" | "votes">; card: ChatCard; refresh: () => Promise<void> }) {
  const [busy, run] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const votes = m.votes ?? [];
  const list = card.kind === "checklist";
  const act = (job: () => Promise<Result>) => run(async () => { const r = await job(); setProblem(r.ok ? null : r.error); await refresh(); });
  return (
    <fieldset disabled={busy || Boolean(card.closed)} className="grid min-w-56 gap-2">
      <legend className="mb-2 font-semibold long-text" data-no-translate>{card.title}</legend>
      {(card.options ?? []).map((option, i) => {
        const v = votes.find((x) => x.choice === i);
        const done = list && Boolean(v?.n);
        return (
          <button key={i} type="button" aria-pressed={list ? done : Boolean(v?.mine)} onClick={() => act(() => voteOn(m.id, i, !v?.mine))}
            className={cx("grid min-h-12 gap-0.5 rounded-[12px] border px-3 py-2 text-left", v?.mine ? "border-teal bg-soft" : "border-line bg-card hover:bg-soft")}>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={cx("grid h-6 w-6 shrink-0 place-items-center border", list ? "rounded-[6px]" : "rounded-full", done || v?.mine ? "border-teal bg-teal text-white" : "border-line")}>{done || v?.mine ? <Icon name="check" size={ICON.small} /> : null}</span>
              <span data-no-translate className={cx("flex-1 long-text", done && "line-through")}>{option}</span>
              {list ? null : <span className="font-semibold tabular-nums">{v?.n ?? 0}</span>}
            </span>
            {v?.names.length ? <span className="text-[13.5px] text-muted">{v.names.join(", ")}{v.n > v.names.length ? ` and ${v.n - v.names.length} more` : ""}</span> : null}
          </button>
        );
      })}
      {problem ? <p role="alert" className="text-[14.5px] text-error">{problem}</p> : null}
      {card.closed ? <p className="text-[14px] text-muted">Voting is closed.</p> : m.mine && !list ? <button type="button" onClick={() => act(() => closePoll(m.id))} className="min-h-11 justify-self-start text-[14.5px] font-semibold underline">Close voting</button> : null}
    </fieldset>
  );
}
