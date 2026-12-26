import { getStallion } from "@/lib/data/stallions";
import type { countedProgeny } from "@/lib/data/progeny";
import { usd } from "@/lib/incentives";
import { PrintButton } from "@/components/producer/print-button";
import { PrintStyles } from "@/components/tools/print-styles";
import { progenyValue, programYears, soldYears } from "../domain/sire-value";
import { ValueProgeny } from "./value-progeny";
import { ValueSales } from "./value-sales";

/** The results lookup returns no more rows than this. */
const PROGENY_ROWS = 300;
const EARNERS_SHOWN = 10;
const none = "rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]";

export async function ValueReport({ sire, progeny }: { sire: string; progeny: Awaited<ReturnType<typeof countedProgeny>> }) {
  const s = await getStallion(sire);
  const value = progeny.ok ? progenyValue(progeny.data) : null;
  const earners = value?.foals.filter((f) => f.money > 0).slice(0, EARNERS_SHOWN) ?? [];
  const sales = soldYears(s.stats);
  const programs = programYears(s.programs);
  const listed = [...new Set(s.members.flatMap((m) => m.incentives ?? []))];
  return (
    <section aria-labelledby="val-h" data-print className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <PrintStyles />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="val-h" className="long-text">Report: {sire}</h2>
        <span data-noprint><PrintButton /></span>
      </div>

      <h3>Foals&apos; results by discipline</h3>
      {!value ? <p className={none}>Published results can&apos;t be read right now. Try again in a minute before you print.</p>
        : !value.total.foals ? <p className={none}>No foals with published results under this sire name in what we hold.</p>
        : <ValueProgeny value={value} />}
      <p className="text-[14px] text-muted">Source: published results HorseGPT holds. Not every foal and not lifetime earnings. Average per earner is the money counted divided by the foals that earned.
        {progeny.ok && progeny.data.length >= PROGENY_ROWS ? " Only his highest earning results are listed by the source, so foal counts are a floor." : ""}</p>

      {earners.length > 0 && (
        <>
          <h3>Highest earners</h3>
          <ol className="divide-y divide-line">
            {earners.map((f) => (
              <li key={f.name} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                <span className="min-w-0 long-text">{f.name}{f.dam ? <span className="text-muted">, out of {f.dam}</span> : null}</span>
                <span className="font-semibold num">{usd(f.money)}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <h3>Foals&apos; sale prices by year</h3>
      {s.statsState === "error" ? <p className={none}>Sale results can&apos;t be read right now. Try again in a minute.</p>
        : !sales.length ? <p className={none}>No public sale results for his foals in what we hold.</p>
        : <><ValueSales rows={sales} /><p className="text-[14px] text-muted">Source: public sale results HorseGPT holds.</p></>}

      <h3>Incentive programs</h3>
      {s.programsState === "error" ? <p className={none}>Program lists can&apos;t be read right now. Try again in a minute.</p>
        : !programs.length ? <p className={none}>Not on the program stallion lists we hold.</p>
        : (
          <>
            <ul className="grid gap-1">{programs.map((p) => <li key={p.program} className="long-text"><span className="font-semibold">{p.program}</span>{p.years.length ? `: ${p.years.join(", ")}` : ""}</li>)}</ul>
            <p className="text-[14px] text-muted">Source: the programs&apos; published stallion lists.</p>
          </>
        )}
      {listed.length > 0 && <p className="text-[15px] long-text">Listed by the member standing him: {listed.join(", ")}.</p>}
    </section>
  );
}
