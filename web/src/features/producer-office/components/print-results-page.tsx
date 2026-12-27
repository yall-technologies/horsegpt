import type { Metadata } from "next";
import { classResults, eventClasses } from "@/lib/data/producer";
import { eventDates, fmtTime, money } from "@/lib/producer-core";
import { officeForPrint } from "../data/print-read";
import { PrintShell, PrintTable } from "./print-shell";

export const printResultsMetadata: Metadata = { title: "Results" };

export async function PrintResultsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event: e } = await officeForPrint((await params).eventId);
  const classes = await eventClasses(e.id);
  const results = await Promise.all(classes.rows.map((c) => classResults(c.id)));
  const failed = classes.state !== "ok" || results.some((r) => r.state !== "ok");
  const shown = classes.rows.map((c, i) => ({ c, rows: results[i]?.rows ?? [] })).filter((x) => x.rows.length);
  return (
    <PrintShell back={`/producer/events/${e.id}`}>
      <header>
        <h1>{e.name}: results</h1>
        <p>{eventDates(e.starts_on, e.ends_on)}</p>
      </header>
      {failed ? <p>Some results couldn&apos;t be read. Try again in a minute before you print.</p> : !shown.length && <p>No results yet.</p>}
      {shown.map(({ c, rows }) => (
        <section key={c.id} className="grid gap-2">
          <h2>{c.name}{rows.some((r) => r.status === "unofficial") ? " (unofficial)" : ""}</h2>
          <PrintTable caption={`Results for ${c.name}`} head={["Division", "Place", "Back", "Rider", "Horse", "Time or score", "Money"]}>
            {rows.map((r) => (
              <tr key={r.id} className="break-inside-avoid">
                <td>{r.division ?? ""}</td><td>{r.place ?? ""}</td><td>{r.back_number ?? ""}</td><td>{r.rider_name ?? ""}</td><td>{r.horse_name ?? ""}</td>
                <td>{r.no_time_code ?? (r.time_seconds == null ? r.score ?? r.time_text ?? "" : fmtTime(r.time_seconds))}</td>
                <td>{Number(r.money_cents) ? money(r.money_cents) : ""}</td>
              </tr>
            ))}
          </PrintTable>
        </section>
      ))}
    </PrintShell>
  );
}
