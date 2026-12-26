"use client";
import { Card } from "@core/ui/card";
import { removeCareListAction } from "../actions/remove-care-list";
import type { CareList, CareStep } from "../domain/types";
import { CareListForm } from "./care-list-form";
import { careStepWords } from "./animal-lines";
import { StockForm } from "./stock-form";

/** Care saved once, like branding day, to log for many in one tap. */
export function CareLists({ saved, kinds }: { saved: CareList[]; kinds: string[] }) {
  return (
    <section aria-labelledby="lists-h" className="grid gap-3">
      <h2 id="lists-h" className="text-[17px]">Your saved care lists</h2>
      {saved.length === 0 ? <p className="text-muted">No lists yet. Make one below to log several shots in one tap.</p> : (
        <ul className="grid gap-2 md:grid-cols-2">
          {saved.map((l) => (
            <li key={l.id} className="grid content-start gap-2 rounded-[12px] border border-line bg-card p-3">
              <h3 className="font-semibold long-text">{l.name}</h3>
              <ol className="grid list-decimal gap-1 pl-5 long-text">{l.steps.map((s: CareStep, i) => <li key={i}>{careStepWords(s)}</li>)}</ol>
              <StockForm action={removeCareListAction} submit={<>Remove<span className="sr-only"> {l.name}</span></>} variant="ghost" size="sm" hidden={{ id: l.id }} />
            </li>
          ))}
        </ul>
      )}
      <Card pad={false}>
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Make a care list</summary>
          <div className="p-4 pt-0"><CareListForm kinds={kinds} /></div>
        </details>
      </Card>
    </section>
  );
}
