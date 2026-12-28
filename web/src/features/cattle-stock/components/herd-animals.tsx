import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import { putInHerdAction } from "../actions/put-in-herd";
import type { Ready } from "../domain/ready";
import type { Animal } from "../domain/types";
import { animalName, statusOf } from "../domain/words";
import { StockForm } from "./stock-form";

function TakeOut({ herd, animal }: { herd: string; animal: Animal }) {
  return <StockForm action={putInHerdAction} submit={<>Take out<span className="sr-only"> tag {animal.tag}</span></>} variant="ghost" size="sm" inline hidden={{ herd, ids: animal.id, way: "out" }} />;
}

/** The animals in a herd: a link to each, its runs today and anything to watch. */
export function HerdAnimals({ herd, rows, gone, edit }: { herd: string; rows: { animal: Animal; ready: Ready }[]; gone: Animal[]; edit: boolean }) {
  return (
    <section aria-labelledby="animals-h" className="grid gap-2">
      <h2 id="animals-h" className="text-[17px]">Animals</h2>
      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ animal, ready }) => (
          <li key={animal.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
            <div className="min-w-0 flex-1 basis-40">
              <Link href={`/stock/${animal.id}`} className="inline-flex min-h-11 items-center font-semibold underline long-text">{animalName(animal)}</Link>
              <p className="num text-[14.5px] text-muted">{ready.today} {ready.today === 1 ? "run" : "runs"} today</p>
              {animal.status !== "active" && <Badge>{statusOf(animal)}</Badge>}
              {ready.holdUntil && <p className="flex items-start gap-1.5 text-[14.5px] font-semibold text-error"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />Medicine hold through {longDate(ready.holdUntil)}</p>}
              {ready.warnings.map((w) => (
                <p key={w.text} className={`flex items-start gap-1.5 text-[14.5px] font-semibold ${w.level === "near" ? "text-gold-ink" : "text-error"}`}><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{w.text}</p>
              ))}
            </div>
            {edit && <TakeOut herd={herd} animal={animal} />}
          </li>
        ))}
      </ul>
      {gone.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center">No longer here ({gone.length})</summary>
          <ul className="grid gap-2">
            {gone.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
                <Link href={`/stock/${a.id}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center underline long-text">{animalName(a)}</Link>
                <Badge>{statusOf(a)}</Badge>
                {edit && <TakeOut herd={herd} animal={a} />}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
