import { Card } from "@core/ui/card";
import { STOCK_STATUSES, labelOf } from "@/lib/stock-use";
import type { ListKey, OwnWord } from "../domain/types";
import { removeWordAction } from "../actions/remove-word";
import { StockForm } from "./stock-form";
import { WordAdd } from "./word-add";

/** One pick list: the words everyone has, then the member's own with a way to take each off. */
export function WordList({ list, title, admin, own }: { list: ListKey; title: string; admin: string[]; own: OwnWord[] }) {
  return (
    <Card className="grid content-start gap-3">
      <h2 className="text-[19px]">{title}</h2>
      <p className="long-text"><span className="font-semibold">Already on the list: </span>{admin.join(", ")}</p>
      {own.length === 0 ? <p className="text-muted">You have not added any of your own.</p> : (
        <ul className="divide-y divide-line">
          {own.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 long-text">
                <span className="font-semibold">{w.word}</span>
                {w.acts_as && <span className="text-muted"> (acts like {labelOf(STOCK_STATUSES, w.acts_as)})</span>}
              </span>
              <StockForm action={removeWordAction} hidden={{ id: w.id }} inline size="sm" variant="secondary" submit={<>Remove<span className="sr-only"> {w.word}</span></>} />
            </li>
          ))}
        </ul>
      )}
      <WordAdd list={list} title={title} />
    </Card>
  );
}
