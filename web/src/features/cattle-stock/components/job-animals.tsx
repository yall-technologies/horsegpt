import Link from "next/link";
import { Card } from "@core/ui/card";
import { tickJobAction } from "../actions/tick-job";
import type { Animal, JobAnimal } from "../domain/types";
import { StockForm } from "./stock-form";

export type OnJob = { row: JobAnimal; animal: Animal | undefined; tag: string; line: string };
const TICKS = [["loaded", "Loaded", "loaded_at"], ["back", "Back", "back_at"]] as const;

// Every animal on the job, with a tick for loaded and a tick for back home.
export function JobAnimals({ jobId, list }: { jobId: string; list: OnJob[] }) {
  const all = [["loaded", "Load everyone", list.some((x) => !x.row.loaded_at)], ["back", "Everyone is back", list.some((x) => !x.row.back_at)]] as const;
  const first = all.find(([, , open]) => open)?.[0];
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-start gap-2">
        {all.map(([what, label, open]) => open && <StockForm key={what} inline action={tickJobAction} submit={label} icon="check" variant={what === first ? "primary" : "secondary"} hidden={{ job: jobId, what, on: "yes" }} />)}
      </div>
      <ul className="grid gap-2">
        {list.map(({ row, tag, line }) => (
          <li key={row.stock_id} className="grid gap-2 rounded-[12px] border border-line p-3">
            <p className="long-text">
              <Link href={`/stock/${row.stock_id}`} className="inline-flex min-h-11 items-center font-bold underline">{`Tag ${tag}`}</Link>
              {line && <span className="block text-[14.5px] text-muted">{line}</span>}
              <span className="block text-[15px] font-semibold">{`${row.loaded_at ? "Loaded" : "Not loaded"}, ${row.back_at ? "back home" : "not back"}`}</span>
            </p>
            <div className="flex flex-wrap items-start gap-2">
              {TICKS.map(([what, label, key]) => (
                <StockForm key={what} inline action={tickJobAction} icon={row[key] ? "check" : undefined} variant={row[key] ? "gold" : "secondary"} hidden={{ job: jobId, what, on: row[key] ? "no" : "yes", ids: row.stock_id }}
                  submit={<>{label}<span className="sr-only">{`: tag ${tag}. ${row[key] ? "Press to untick" : "Press to tick"}`}</span></>} />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
