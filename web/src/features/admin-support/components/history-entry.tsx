import { Card } from "@core/ui";
import { actionWords, changeLines, targetWords } from "../domain/history-words";
import type { HistoryRow } from "../server/history";
import { when } from "./bits";

export function HistoryEntry({ row, names }: { row: HistoryRow; names: ReadonlyMap<string, string> }) {
  const on = targetWords(row.target_kind, row.target_id, names);
  const lines = changeLines(row.was, row.became, row.action, names);
  return (
    <Card className="grid gap-1">
      <p className="font-semibold">{actionWords(row.action)}</p>
      <p className="text-[14px] text-muted">{when(row.at)} by {row.actor_name.trim()}</p>
      {on && <p className="long-text text-[15px]">{on}</p>}
      {row.reason && <p className="long-text text-[15px]">Reason: {row.reason}</p>}
      {lines.length > 0 && (
        <ul className="long-text mt-1 grid gap-1 border-t border-line pt-2 text-[15px]">
          {lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
    </Card>
  );
}
