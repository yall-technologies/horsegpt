import type { Metadata } from "next";
import { eventStalls } from "@/lib/data/producer";
import { eventDates } from "@/lib/producer-core";
import { officeForPrint, stallNames } from "../data/print-read";
import { PrintShell } from "./print-shell";

export const printStallsMetadata: Metadata = { title: "Stall cards" };

export async function PrintStallsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event: e } = await officeForPrint((await params).eventId);
  const stalls = await eventStalls(e.id);
  const list = stalls.rows.filter((s) => s.status !== "cancelled")
    .sort((a, b) => (a.stall_label ?? "").localeCompare(b.stall_label ?? "", "en", { numeric: true }));
  const names = await stallNames(list);
  return (
    <PrintShell back={`/producer/events/${e.id}`}>
      <h1 className="print:hidden">{e.name}: stall cards</h1>
      {stalls.state !== "ok" ? <p>The stalls couldn&apos;t be read. Try again in a minute.</p>
        : !list.length ? <p>No stalls booked yet.</p>
        : (
          <ul className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
            {list.map((s) => (
              <li key={s.id} className="grid break-inside-avoid content-center justify-items-center gap-1 border-2 border-black p-4 text-center print:h-[3.1in]">
                <p className="text-[18px]">{e.name}</p>
                <p className="text-[44px] font-bold leading-tight">{s.stall_label ?? "No stall number yet"}</p>
                <p className="text-[24px] font-bold">{names.get(s.owner_id) ?? "Name not shown"}</p>
                <p>{s.kind === "rv" ? "RV spots" : "Stalls"}: {s.qty} · {eventDates(s.arrive_on, s.depart_on)}</p>
              </li>
            ))}
          </ul>
        )}
    </PrintShell>
  );
}
