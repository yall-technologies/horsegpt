import type { Metadata } from "next";
import Link from "next/link";
import { MileageForm } from "@/components/money/mileage-form";
import { DeleteExpense } from "@/components/money/delete-expense";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listExpenses } from "@/lib/data/money";
import { dollars } from "@/lib/expense-csv";
import { MILEAGE_RATE_CENTS_2026, SOURCES, isMileage, parseMileage } from "@/lib/schedule-f";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Mileage log" };

// Hauling miles at the IRS business rate. Each trip is saved as an expense (paid to "Mileage"), so it shows in Money and on Schedule F line 10.
export default async function MileagePage() {
  const today = todayIn(await getTz());
  const y = today.slice(0, 4);
  const [list, horses] = await Promise.all([listExpenses(`${y}-01-01`, today), listHorses()]);
  const trips = list.rows.filter(isMileage);
  const name = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const miles = trips.reduce((n, t) => n + (parseMileage(t.notes)?.miles ?? 0), 0);
  const src = SOURCES[2];
  return (
    <>
      <PageHeader title="Mileage log" sub="Log the miles you haul to shows, the vet and the clinic. Each trip becomes an expense at the IRS rate." />
      <p className="mb-4"><Link href="/money" className="inline-flex min-h-12 items-center font-semibold">Back to Money</Link></p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="mb-3 text-[19px]">Log a trip</h2><MileageForm horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} /></Card>
        <Card>
          <h2 className="mb-1 text-[19px]">{y} so far</h2>
          <p className="num text-[28px] font-semibold">{miles.toLocaleString("en-US", { maximumFractionDigits: 1 })} miles</p>
          <p className="text-muted">{dollars(trips.reduce((n, t) => n + t.cents, 0))} at the rate you entered on each trip.</p>
          <p className="mt-3 text-[14.5px] text-muted">The IRS business rate for {y === "2026" ? "2026" : "2026 (the newest we have)"} is {MILEAGE_RATE_CENTS_2026} cents a mile, from <a href={src.url} target="_blank" rel="noopener noreferrer">irs.gov</a>. Keep the date, miles and purpose of each trip. Whether the horses are a business is for you and your accountant.</p>
        </Card>
      </div>
      <section className="mt-8" aria-labelledby="trips"><h2 id="trips" className="mb-2">Trips</h2>
        {trips.length === 0 ? <p className="text-muted">No trips logged this year.</p> : (
          <ul className="grid gap-2">{trips.map((t) => {
            const m = parseMileage(t.notes);
            const who = t.splits.length ? t.splits.map((s) => name.get(s.animalId) ?? "Horse").join(" and ") : t.animalId ? name.get(t.animalId) ?? "A horse" : "No horse picked";
            const label = `mileage ${dollars(t.cents)} on ${longDate(t.date)}`;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                <span className="num min-w-0 flex-1 text-muted md:w-28 md:flex-none">{longDate(t.date)}</span>
                <span className="long-text min-w-0 basis-full md:basis-0 md:flex-1"><span className="block font-semibold">{m ? `${m.miles} miles at ${m.rateCents} cents` : "Trip"}</span><span className="block text-[14.5px] text-muted">{who}{t.notes?.includes(": ", 10) ? ` · ${t.notes.split(": ").slice(1).join(": ")}` : ""}</span></span>
                <span className="num text-[18px] font-semibold">{dollars(t.cents)}</span>
                <DeleteExpense id={t.id} label={label} />
              </li>);
          })}</ul>
        )}
      </section>
    </>
  );
}
