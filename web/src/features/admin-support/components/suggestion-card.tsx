import type { ReactNode } from "react";
import { Card } from "@core/ui/card";
import { areaOf } from "@/lib/areas";
import type { BoardRow } from "../domain/suggestion-board";
import { SuggestionStatusBadge } from "./suggestion-status";

// One suggestion with its state and the staff answer. Member words are never run through translation.
export function SuggestionCard({ row, who, children }: { row: BoardRow; who: ReactNode; children: ReactNode }) {
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2 text-[14px] text-muted">
        <SuggestionStatusBadge status={row.status} />
        <span>{areaOf(row.area)?.name ?? "Something else"}</span>
      </div>
      <p className="long-text" data-no-translate>{row.body}</p>
      <p className="text-[14.5px] text-muted">{who}</p>
      {row.answer && (
        <div className="rounded-[12px] border border-line bg-side p-3">
          <p className="text-[14px] font-semibold">Our answer</p>
          <p className="long-text" data-no-translate>{row.answer}</p>
        </div>
      )}
      <p className="font-semibold tabular-nums">Votes: {row.score}</p>
      {children}
    </Card>
  );
}
