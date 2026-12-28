import { notFound } from "next/navigation";
import { isId } from "@core/desk/form";
import { myDeskPages } from "@core/desk/pages";
import { nameOf, choicesOf } from "@core/desk/choices";
import { liveText } from "@core/policy/live";
import { proDesk } from "../data/desk";
import { proHorses } from "../data/horses";
import { oneVisit } from "../data/visits";
import { PrintShell } from "./print-shell";
import { VisitSheet } from "./visit-sheet";

/** One visit sheet to hand over. What the owner said stays in the office. */
export async function VisitPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, visit = isId(id) ? await oneVisit(id) : null;
  const page = (await myDeskPages()).find((p) => p.id === visit?.page_id);
  if (!visit || !page) notFound();
  const [desk, horses, trades] = await Promise.all([proDesk(page.id), proHorses(page.id), liveText("pro_trades")]), set = desk.rows[0];
  const horse = horses.rows.find((h) => h.id === visit.pro_horse_id);
  return (
    <PrintShell back={`/pro/visit?page=${page.id}&visit=${visit.id}`} label="Back to the visit">
      <header className="grid gap-1">
        <h1 className="text-[26px] long-text">{page.name}</h1>
        <p>{[set && nameOf(choicesOf(trades), set.trade), set?.license_no && `License ${set.license_no}`, horse?.person && `For ${horse.person}`].filter(Boolean).join(". ")}</p>
      </header>
      <VisitSheet visit={visit} horse={horse?.name ?? "Horse"} office={false} />
    </PrintShell>
  );
}
