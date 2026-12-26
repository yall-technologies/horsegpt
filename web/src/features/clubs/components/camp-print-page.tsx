import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { isId } from "@core/desk/form";
import { longDate } from "@/lib/care-dates";
import { camp, campList } from "../data/camps";
import { careFor } from "../data/care";
import { clubFor } from "../data/club";
import { clubSwitches } from "../data/switches";
import { CampSheetRider } from "./camp-sheet-rider";

/** The leader's sheet for camp: who is there, what to watch for, and who may take them home. Leaders only. */
export async function CampPrintPage({ params }: { params: Promise<{ campId: string }> }) {
  const { campId } = await params, c = isId(campId) ? await camp(campId) : null;
  const club = c ? await clubFor(c.group_id) : null;
  if (!c || !club?.leads) notFound();
  if (!(await clubSwitches()).camps) return <main id="main" className="p-4"><p className="notice">This part is switched off right now. What you saved is kept.</p></main>;
  const list = await campList(c.id), riders = list.rows.filter((r) => r.status === "in");
  const { health, pickups } = await careFor(riders.map((r) => r.rider_id));
  const failed = [list, health, pickups].some((x) => x.state === "error");
  return (
    <main id="main" className="mx-auto grid max-w-[900px] gap-4 p-4 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-4 print:hidden"><Link href={`/clubs/${club.id}/camps/${c.id}`} className="inline-flex min-h-12 items-center underline">Back to the camp</Link>{!failed && <PrintButton />}</div>
      <h1>Camp sheet</h1>
      <p className="border-2 border-ink p-2 font-bold">Keep this sheet private. Destroy it when camp is over.</p>
      <p className="long-text">{c.title}, {longDate(c.from_on)} to {longDate(c.to_on)}</p>
      {failed ? <p role="alert" className="error-box">Part of the sheet didn&rsquo;t load. Reload before you print.</p>
        : riders.length === 0 ? <p className="text-muted">No riders have a place yet.</p>
        : riders.map((r) => <CampSheetRider key={r.rider_id} r={r} health={health.rows.find((h) => h.rider_id === r.rider_id)} pickups={pickups.rows.filter((p) => p.rider_id === r.rider_id)} />)}
    </main>
  );
}
