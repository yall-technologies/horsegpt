import type { Metadata } from "next";
import { drawList } from "@/lib/data/producer";
import { eventDates } from "@/lib/producer-core";
import { classForPrint, classJudges } from "../data/print-read";
import { PrintShell, PrintTable } from "./print-shell";

export const printJudgesMetadata: Metadata = { title: "Judge cards" };

export async function PrintJudgesPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const { k, office } = await classForPrint(classId);
  const [list, judges] = await Promise.all([drawList(classId), classJudges(classId)]);
  const boxes = Array.from({ length: judges ?? 1 }, (_, i) => `Judge ${i + 1}`);
  return (
    <PrintShell back={`/producer/events/${office.event.id}`}>
      <header>
        <h1>{k.name}: judge card</h1>
        <p>{office.event.name} · {eventDates(office.event.starts_on, office.event.ends_on)}</p>
      </header>
      {list.state === "error" || judges === null ? <p>The card couldn&apos;t be read. Print again in a minute.</p>
        : !list.rows.length ? <p>This class hasn&apos;t been drawn yet.</p>
        : (
          <PrintTable caption={`Judge card for ${k.name}`} head={["Draw", "Back", "Rider", "Horse", ...boxes, "Total"]}>
            {list.rows.map((r) => (
              <tr key={r.draw_position} className="h-12 break-inside-avoid">
                <td>{r.draw_position}</td><td>{r.back_number ?? ""}</td><td>{r.rider_name}</td><td>{r.horse_name}</td>
                {boxes.map((b) => <td key={b} className="w-20" />)}<td className="w-20" />
              </tr>
            ))}
          </PrintTable>
        )}
      <p>Judge signature: ______________________________</p>
    </PrintShell>
  );
}
