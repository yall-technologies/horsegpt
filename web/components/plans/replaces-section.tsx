import { Icon } from "@/components/ui";
import type { CatalogPlan } from "@/lib/plans/catalog";
import {
  REPLACES, SOURCES_SHEET_URL, PRICES_CHECKED, coverage, monthlyDifferenceCents, totalMonthlyCents, totalYearlyCents, usd,
  type Coverage,
} from "@/lib/plans/replaces";

function Cover({ c }: { c: Coverage }) {
  if (c === "yes") return <span className="inline-flex items-center gap-1.5 font-semibold"><Icon name="check" size={18} className="text-teal" />Yes</span>;
  if (c === "limited") return <span className="font-semibold">Limited: 3 questions a day</span>;
  return <span className="text-muted">Not counted</span>;
}

// The apps HorseGPT replaces, their cheapest paid plan, and the simple sum. Data: lib/plans/replaces.ts.
export function ReplacesSection({ plans }: { plans: CatalogPlan[] }) {
  const total = totalMonthlyCents();
  const yearly = totalYearlyCents();
  const paid = plans.filter((p) => p.slug !== "free" && p.monthlyCents != null);
  return (
    <section aria-labelledby="replaces-h" className="grid gap-4">
      <div>
        <h2 id="replaces-h">What each plan replaces</h2>
        <p className="mt-1 text-muted">Many horse people pay for a separate app for each job. Here is the cheapest paid plan in each area, and which HorseGPT plans cover it.</p>
      </div>

      {/* Phone: one card per area */}
      <ul className="grid gap-2 md:hidden">
        {REPLACES.map((r) => (
          <li key={r.key} className="grid gap-1.5 rounded-[14px] border border-line bg-card p-3.5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-[16.5px]">{r.category}</h3>
              <span className="shrink-0 font-bold tabular-nums">{usd(r.monthlyCents, { cents: true })}<span className="font-normal text-muted"> a month</span></span>
            </div>
            <p className="long-text">{r.app}, {r.plan}</p>
            {r.note && <p className="text-[14.5px] text-muted long-text">{r.note}</p>}
            <dl className="grid grid-cols-2 gap-2 text-[15px]">
              <div><dt className="text-muted">On Free</dt><dd><Cover c={coverage("free", r.key)} /></dd></div>
              <div><dt className="text-muted">Starter and up</dt><dd><Cover c={coverage("starter", r.key)} /></dd></div>
            </dl>
            <p className="text-[13.5px] text-muted">Source: {r.sourceName}, {r.sourceChecked}</p>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 rounded-[14px] border-2 border-ink bg-card p-3.5 font-bold">
          <span>All seven together</span>
          <span className="text-right tabular-nums">{usd(total, { cents: true })} a month<span className="block text-[14.5px] font-normal text-muted">{usd(yearly, { cents: true })} a year</span></span>
        </li>
      </ul>

      {/* Laptop: a table */}
      <div className="hidden overflow-x-auto rounded-[14px] border border-line md:block">
        <table className="w-full border-collapse text-left text-[15.5px]">
          <caption className="sr-only">Apps HorseGPT replaces, their cheapest paid plan, and which HorseGPT plans cover each area</caption>
          <thead className="bg-side">
            <tr>
              <th scope="col" className="p-3">Area</th>
              <th scope="col" className="p-3">App and cheapest paid plan</th>
              <th scope="col" className="p-3 text-right">A month</th>
              <th scope="col" className="p-3">On Free</th>
              <th scope="col" className="p-3">Starter and up</th>
            </tr>
          </thead>
          <tbody>
            {REPLACES.map((r) => (
              <tr key={r.key} className="border-t border-line align-top">
                <th scope="row" className="p-3 font-semibold">{r.category}</th>
                <td className="p-3">
                  {r.app}, {r.plan}
                  {r.note && <span className="block text-[14.5px] text-muted">{r.note}</span>}
                  <span className="block text-[13.5px] text-muted">Source: {r.sourceName}, {r.sourceChecked}</span>
                </td>
                <td className="p-3 text-right font-semibold tabular-nums">{usd(r.monthlyCents, { cents: true })}</td>
                <td className="p-3"><Cover c={coverage("free", r.key)} /></td>
                <td className="p-3"><Cover c={coverage("starter", r.key)} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink font-bold">
              <th scope="row" className="p-3" colSpan={2}>All seven together</th>
              <td className="p-3 text-right tabular-nums">{usd(total, { cents: true })}<span className="block text-[14.5px] font-normal text-muted">{usd(yearly, { cents: true })} a year</span></td>
              <td className="p-3" colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-[15px] text-muted">
        Free keeps your own horses, records and files open, but we don&rsquo;t count it as replacing these apps. Prices are from the US App Store or each
        app&rsquo;s own pricing page, {PRICES_CHECKED}. <a href={SOURCES_SHEET_URL} target="_blank" rel="noopener noreferrer">See all sources</a>
      </p>

      <div className="grid gap-2">
        <h3>Monthly cost, side by side</h3>
        <ul className="grid gap-2">
          {plans.some((p) => p.slug === "free") && (
            <li className="grid gap-0.5 rounded-[14px] border border-line bg-card p-3.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
              <span className="font-semibold">Free: $0.00 a month</span>
              <span className="text-muted">AI chat only, 3 questions a day, so not counted against the apps</span>
            </li>
          )}
          {paid.map((p) => {
            const price = p.monthlyCents ?? 0;
            const diff = monthlyDifferenceCents(price);
            const a = usd(total, { cents: true });
            const b = usd(price, { cents: true });
            const d = usd(Math.abs(diff), { cents: true });
            return (
              <li key={p.slug} className="grid gap-0.5 rounded-[14px] border border-line bg-card p-3.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                <span className="font-semibold">{p.name}: {b} a month{p.perSeat ? " for each seat" : ""}</span>
                <span className="tabular-nums text-muted">
                  {diff >= 0 ? `${a} − ${b} = ${d} less than the seven apps` : `${b} − ${a} = ${d} more than the seven apps`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
