import Link from "next/link";
import { buttonClass } from "@core/ui/button";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { EventForm } from "@/components/events/event-form";
import { dateRange, ENTRY_STATUS, money, when } from "@/lib/events-core";
import { dropOutsideAction } from "../actions/drop-outside";
import { outsideLabel } from "../config/outside";
import type { OutsideEntry } from "../data/my-entries";
import type { CartHorse } from "../domain/entry-lines";
import { isOut, type Show } from "../domain/season";
import { OutsideForm } from "./outside-form";

const DAY = "2027-01-09".length;
/** A saved moment as the two boxes of the form: the day and the time, in the member's own time zone. */
function boxes(at: string | null, tz: string): { day?: string; time?: string } {
  if (!at) return {};
  const [day, time] = new Date(at).toLocaleString("sv-SE", { timeZone: tz }).split(" ");
  return { day, time: time?.slice(0, "07:30".length) };
}

export function MyShow({ s, tz, outside, horses, today }: { s: Show; tz: string; outside: Map<string, OutsideEntry>; horses: CartHorse[]; today: string }) {
  const zone = s.tz ?? tz;
  const here = s.runs.some((r) => r.from === "here" && !isOut(r));
  const ahead = (s.ends_on ?? s.starts_on) >= today;
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div>
        <h3 className="text-[18px] long-text">{s.slug ? <Link href={`/events/${s.slug}`} className="no-underline hover:underline">{s.event}</Link> : s.event}</h3>
        <p className="text-[15px] text-muted"><time dateTime={s.starts_on.slice(0, DAY)}>{dateRange(s.starts_on, s.ends_on)}</time>{s.place ? ` · ${s.place}` : ""}</p>
      </div>
      <ul className="grid gap-2">
        {s.runs.map((r) => {
          const row = r.from === "outside" ? outside.get(r.id) : undefined;
          return (
            <li key={r.id} className="grid gap-1 rounded-[12px] bg-side px-3 py-2.5">
              <div className="flex flex-wrap items-start gap-2">
                <p className="min-w-0 flex-1 font-semibold long-text">{r.class_name ?? "Class not set"}{r.horse ? ` · ${r.horse}` : ""}</p>
                <Badge tone={isOut(r) ? "danger" : r.status === "pending" || r.status === "planned" ? "warn" : "ok"}>{r.from === "here" ? ENTRY_STATUS[r.status] ?? r.status : outsideLabel(r.status)}</Badge>
              </div>
              <p className="text-[15px] text-muted num">{[r.rider, r.fee_cents != null && money(r.fee_cents), r.draw && `draw #${r.draw}`, r.back_number && `back #${r.back_number}`, r.run_at && when(r.run_at, r.from === "here" ? zone : tz), row?.confirmation && `confirmation ${row.confirmation}`].filter(Boolean).join(" · ")}</p>
              {row?.note && <p className="text-[15px]">{row.note}</p>}
              {row && <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Change<span className="sr-only"> {r.class_name ?? s.event}</span></summary>
                <div className="mt-2 grid gap-3"><OutsideForm row={row} horses={horses} {...boxes(row.run_at, tz)} /><EventForm action={dropOutsideAction} hidden={{ id: row.id }} inline size="sm" variant="danger" submit="Take off my list" /></div></details>}
            </li>
          );
        })}
      </ul>
      {here && ahead && s.slug && (
        <div className="flex flex-wrap gap-2">
          <Link href={`/events/${s.slug}/packet`} className={buttonClass("primary", "sm")}><Icon name="doc" />Show-day packet</Link>
          <Link href={`/events/${s.slug}/gate`} className={buttonClass("secondary", "sm")}><Icon name="qr" />Gate pass</Link>
          <Link href={`/events/${s.slug}#enter`} className={buttonClass("ghost", "sm")}>Add or change entries</Link>
        </div>
      )}
    </li>
  );
}
