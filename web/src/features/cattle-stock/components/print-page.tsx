import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { addDays, dayTitle, longDate, todayIn } from "@/lib/care-dates";
import { ageText, runsInLast } from "@/lib/stock-use";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { ErrorState } from "@core/ui/error-state";
import { READ } from "../config/limits";
import { stockBarns } from "../data/barns";
import { jobFile } from "../data/jobs";
import { allAnimals, herdMembers, onHold, oneHerd, useSince as runsSince } from "../data/stock";
import { holdUntil } from "../domain/ready";
import { byTag, isHere, kindOf, sexOf, statusOf } from "../domain/words";
import { withRight } from "./log-rights";

export const printStockMetadata: Metadata = { title: "Stock list" };
const HEADS = ["Name", "Official ID", "Kind and sex", "Color", "Age", "Weight (lb)", "Status", "Runs this week", "Hold through", "Seen"];

// A paper list for the trailer or the pen, with an empty box to tick. No app frame.
export async function PrintStockPage({ searchParams }: { searchParams: Promise<{ herd?: string; job?: string; show?: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const sp = await searchParams;
  const today = todayIn(await getTz());
  const [animals, members, herd, job, care, use, barns] = await Promise.all([
    allAnimals(), herdMembers(), sp.herd ? oneHerd(sp.herd) : null, sp.job ? jobFile(sp.job) : null, onHold(today), runsSince(addDays(today, -(READ.week - 1))), stockBarns(),
  ]);
  if ((herd && !herd.herd && !herd.failed) || (job && !job.job && !job.failed)) notFound();
  const failed = animals.failed || members.failed || care.failed || use.failed || herd?.failed || job?.failed;
  const inList = job ? new Set(job.animals.map((a) => a.stock_id)) : herd ? new Set(members.rows.filter((m) => m.herd_id === sp.herd).map((m) => m.stock_id)) : null;
  const rows = animals.rows.filter((a) => (!inList || inList.has(a.id)) && (job || sp.show === "all" || isHere(a))).sort(byTag);
  const shared = new Set((await withRight(rows, barns, "health")).map((a) => a.id));
  // Names and official IDs only take room on the paper when somebody has one.
  const drop = new Set([!rows.some((a) => a.name) && 0, !rows.some((a) => a.official_id) && 1]);
  const kept = <T,>(list: T[]) => list.filter((_, i) => !drop.has(i));
  const name = job?.job?.name ?? herd?.herd?.name ?? "All stock";
  return (
    <main id="main" className="mx-auto grid max-w-[1100px] grid-cols-1 content-start gap-4 bg-white p-6 text-ink print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={job ? `/stock/jobs/${sp.job}` : herd ? `/stock/herds/${sp.herd}` : "/stock"} className="inline-flex min-h-11 items-center underline">Back</Link>
        <PrintButton />
      </div>
      {failed ? <ErrorState title="Your stock can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <>
          <header><h1 className="text-[26px] long-text">{name}</h1><p className="text-muted">{`${dayTitle(today)} · ${rows.length} head`}</p></header>
          {rows.length === 0 ? <p>There are no animals on this list.</p> : (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-left text-[14px]" aria-label={name}>
                <thead><tr>{["Tag", ...kept(HEADS)].map((h) => <th key={h} scope="col" className="border border-ink p-1.5">{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map((a) => {
                    const hold = holdUntil(care.rows.filter((c) => c.stock_id === a.id), today);
                    const runs = runsInLast(use.rows.filter((u) => u.stock_id === a.id).map((u) => ({ usedOn: u.used_on, runs: u.runs })), READ.week, today);
                    const cells = kept([a.name, a.official_id, [kindOf(a), sexOf(a)].filter(Boolean).join(", "), a.color, ageText(a.born_on, today), a.weight_lb, statusOf(a), runs, shared.has(a.id) ? hold && longDate(hold) : "Not shared"]);
                    return (
                      <tr key={a.id} className="break-inside-avoid">
                        <th scope="row" className="border border-ink p-1.5">{a.tag}</th>
                        {cells.map((c, i) => <td key={kept(HEADS)[i]} className="border border-ink p-1.5">{c}</td>)}
                        <td className="w-12 border border-ink p-1.5" />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}
