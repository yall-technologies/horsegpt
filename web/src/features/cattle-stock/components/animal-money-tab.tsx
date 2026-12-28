// Costs: spent, sold for, what is left, and a place to add a bill.
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { stockLists } from "../data/rules";
import type { AnimalFile } from "../data/stock";
import { byKind, dollars, total } from "../domain/money";
import type { Animal } from "../domain/types";
import { longDate } from "@/lib/care-dates";
import { costText } from "./animal-lines";
import { CostForm } from "./cost-form";
import { RecordList } from "./record-list";
import { RemoveLine } from "./remove-line";

export async function AnimalMoneyTab({ animal, file, today, edit }: { animal: Animal; file: AnimalFile; today: string; edit: boolean }) {
  const { lists } = await stockLists();
  const sum = total(file.costs), kinds = byKind(file.costs);
  // What is left only means something once it has brought money in.
  const counts: [string, number][] = [["Spent", sum.spent], ...(sum.earned > 0 ? [["Sold for", sum.earned], ["Left over", sum.left]] as [string, number][] : [])];
  return (
    <div className="grid gap-5">
      {!file.partFailed && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
          {counts.map(([label, n]) => <Card key={label} className="!p-3 md:!p-4"><p className="text-[14px] text-muted">{label}</p><p className="num long-text text-xl font-bold md:text-2xl">{dollars(n)}</p></Card>)}
        </div>
      )}
      <Card><h2 className="mb-3 text-[17px]">Add a cost</h2><CostForm target={{ ids: [animal.id] }} today={today} kinds={lists.cost} /></Card>
      {file.costs.length === 0 ? !file.partFailed && <EmptyState icon="wallet" title="No costs yet" body="Add feed, vet or hauling bills to see what this animal has cost." /> : (
        <>
          {kinds.length > 0 && (
            <section aria-labelledby="kinds-h" className="grid gap-2">
              <h2 id="kinds-h" className="text-[17px]">Spent by kind</h2>
              <Card><dl className="grid gap-1">{kinds.map(([k, n]) => <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd className="num font-semibold">{dollars(n)}</dd></div>)}</dl></Card>
            </section>
          )}
          <section aria-labelledby="lines-h" className="grid gap-2">
            <h2 id="lines-h" className="text-[17px]">Every line</h2>
            <RecordList lines={file.costs.map((c) => ({ id: c.id, day: c.on_date, text: costText(c), action: edit && c.money_in ? <RemoveLine row={c.id} table="sale" label={`Delete the sale from ${longDate(c.on_date)}`} /> : undefined }))} />
          </section>
        </>
      )}
      <p><Link href="/money" className="inline-flex min-h-11 items-center underline">See it in Money</Link></p>
    </div>
  );
}
