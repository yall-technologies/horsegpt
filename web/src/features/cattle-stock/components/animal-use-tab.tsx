// Use and rest: the run counts, rest warnings, the log form and the log.
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { readLiveFlag } from "@core/policy/live-flag";
import { longDate } from "@/lib/care-dates";
import { runsByDay, runsInLast } from "@/lib/stock-use";
import { READ } from "../config/limits";
import { nearEvents } from "../data/jobs";
import { stockNumbers } from "../data/rules";
import type { AnimalFile } from "../data/stock";
import { readyFor } from "../domain/ready";
import type { Animal } from "../domain/types";
import { isHere, statusOf } from "../domain/words";
import { runsText, usedText } from "./animal-lines";
import { RecordList } from "./record-list";
import { RemoveLine } from "./remove-line";
import { UseForm } from "./use-form";

export async function AnimalUseTab({ animal, file, today, edit }: { animal: Animal; file: AnimalFile; today: string; edit: boolean }) {
  const numbers = await stockNumbers();
  const [events, offline] = await Promise.all([nearEvents(today, numbers.stock_event_days), readLiveFlag("stock_offline")]);
  const ready = readyFor(animal, file.use, file.care, today, numbers.rest);
  const log = file.use.map((u) => ({ usedOn: u.used_on, runs: u.runs }));
  const over = new Set(runsByDay(log).filter((d) => d.runs > animal.max_runs_per_day).map((d) => d.day));
  const counts: [string, number, string?][] = [["Runs today", ready.today, `of ${animal.max_runs_per_day}`], ["Last 7 days", ready.week], ["Last 30 days", runsInLast(log, READ.month, today)]];
  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-3 gap-2 md:gap-3">
        {counts.map(([label, n, of]) => (
          <Card key={label} className="!p-3 md:!p-4"><p className="text-[14px] text-muted">{label}</p><p className="num text-2xl font-bold">{n}{of && <span className="text-base font-normal text-muted"> {of}</span>}</p></Card>
        ))}
      </div>
      {ready.warnings.length > 0 && (
        <div role="status"><ul className="grid gap-2">
          {ready.warnings.map((w) => (
            <li key={w.text} className={`flex items-start gap-2 rounded-[12px] border px-3 py-2 font-semibold ${w.level === "near" ? "border-gold-line bg-gold-soft text-gold-ink" : "border-error-line bg-error-soft text-error"}`}>
              <Icon name="alert" className="mt-0.5 shrink-0" />{w.text}
            </li>
          ))}
        </ul></div>
      )}
      {events.failed && <ErrorState title="Events can't be read right now" body="You can still log use. Try again in a minute to pick an event." />}
      {isHere(animal) ? <Card><h2 className="mb-3 text-[17px]">Log use</h2><UseForm target={{ ids: [animal.id] }} today={today} events={events.rows} offline={offline} /></Card>
        : <p className="text-muted">This animal is {statusOf(animal).toLowerCase()}. Change its status under Details to log use again.</p>}
      <section aria-labelledby="log-h" className="grid gap-2">
        <h2 id="log-h" className="text-[17px]">Use log</h2>
        {file.use.length === 0 ? !file.partFailed && <p className="text-muted">Nothing logged yet.</p> : (
          <RecordList lines={file.use.map((u) => ({
            id: u.id, day: u.used_on, text: usedText(u), extra: over.has(u.used_on) ? <Badge tone="danger">Over limit that day</Badge> : undefined,
            action: edit ? <RemoveLine row={u.id} table="use" label={`Delete ${runsText(u.runs)} on ${longDate(u.used_on)}`} /> : undefined,
          }))} />
        )}
      </section>
    </div>
  );
}
