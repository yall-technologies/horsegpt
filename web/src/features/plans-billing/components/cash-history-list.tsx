import { ButtonLink, Card } from "@core/ui";
import { when } from "@/lib/events-core";
import { money } from "../domain/cash-money";
import { lineTitle, signOf, stateWord } from "../domain/cash-words";
import type { CashLine } from "../domain/cash-types";

export function CashHistoryList({ rows, next, paged, tz }: { rows: CashLine[]; next: { at: string; id: string } | null; paged: boolean; tz: string }) {
  return (
    <>
      <Card pad={false}>
        <ul>
          {rows.map((l) => (
            <li key={`${l.kind}-${l.id}`} className="flex items-start gap-3 border-t border-line px-4 py-3 first:border-t-0 md:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold long-text">{lineTitle(l)}</p>
                {l.note && <p className="long-text">{l.note}</p>}
                <p className="text-[14.5px] text-muted">{when(l.at, tz)}</p>
              </div>
              <div className="text-right">
                <p className="font-bold tabular-nums">{signOf(l)}{money(l.cents)}</p>
                <p className="text-[14.5px] text-muted">{stateWord(l.state)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex flex-wrap gap-2">
        {next && <ButtonLink href={`/wallet?${new URLSearchParams({ before: next.at, line: next.id })}#history`}>Show older</ButtonLink>}
        {paged && <ButtonLink href="/wallet#history" variant="ghost">Back to newest</ButtonLink>}
      </div>
    </>
  );
}
