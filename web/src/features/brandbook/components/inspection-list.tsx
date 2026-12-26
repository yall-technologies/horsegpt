import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import { StockForm } from "@features/cattle-stock";
import { removeInspectionAction } from "../actions/remove-inspection";
import type { Inspection, Paper } from "../domain/types";
import { InspectionForm, type InspectionChoices } from "./inspection-form";

export type InspectionRow = { row: Inspection; edit: boolean; papers: Paper[]; animals: { href: string; label: string }[]; hidden: number };
const LINK = "inline-flex min-h-11 items-center gap-1.5 underline long-text";

/** Each inspection opened to its facts, the animals on it, its papers and a way to change it. */
export function InspectionList({ rows, choices, today }: { rows: InspectionRow[]; choices: InspectionChoices; today: string }) {
  return (
    <ul className="grid gap-3">
      {rows.map(({ row: i, edit, papers, animals, hidden }) => {
        const facts: [string, string | null][] = [["Certificate", i.certificate], ["Inspector", i.inspector], ["State", i.state], ["Going to", i.going_to], ["Head", i.head ? i.head.toLocaleString("en-US") : null], ["Notes", i.notes]];
        const over = i.good_until !== null && i.good_until < today;
        return (
          <li key={i.id} className="rounded-[16px] border border-line bg-card">
            <details>
              <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-2 px-4 py-2">
                <span className="font-semibold">{longDate(i.inspected_on)}</span>
                <span className="min-w-0 basis-full long-text text-muted md:flex-1 md:basis-0">{[i.reason, i.certificate && `Certificate ${i.certificate}`, i.going_to && `to ${i.going_to}`].filter(Boolean).join(" · ")}</span>
                {i.good_until && <Badge tone={over ? "neutral" : "teal"}>{over ? "Ran out" : "Good through"} {longDate(i.good_until)}</Badge>}
              </summary>
              <div className="grid gap-4 border-t border-line p-4">
                <dl className="grid gap-3 md:grid-cols-2">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="long-text">{v}</dd></div>)}</dl>
                {animals.length + hidden > 0 ? (
                  <div><h3 className="font-semibold">On it</h3><ul className="flex flex-wrap gap-x-4">{animals.map((a) => <li key={a.href}><Link href={a.href} className={LINK}>{a.label}</Link></li>)}{hidden > 0 && <li className="flex min-h-11 items-center text-muted">{hidden} no longer on your lists</li>}</ul></div>
                ) : <p className="text-muted">No animals are named on it.</p>}
                {papers.length > 0 && <div><h3 className="font-semibold">Papers</h3><ul className="flex flex-wrap gap-x-4">{papers.map((p) => <li key={p.id}><a href={p.url} target="_blank" rel="noreferrer" className={LINK}><Icon name="doc" size={20} />{p.name}</a></li>)}</ul></div>}
                {edit && (
                  <>
                    <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold">Change this inspection</summary><div className="pt-2"><InspectionForm inspection={i} {...choices} /></div></details>
                    <p className="text-muted">Deleting an inspection deletes its papers too.</p>
                    <StockForm action={removeInspectionAction} hidden={{ id: i.id }} variant="danger" size="sm" icon="trash" confirm="Yes, delete it" submit={<>Delete<span className="sr-only"> the inspection of {longDate(i.inspected_on)}</span></>} />
                  </>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
