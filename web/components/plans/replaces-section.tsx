import { Icon } from "@/components/ui";
import {
  REPLACES, SOURCES_SHEET_URL, PRICES_CHECKED, coverage, totalMonthlyCents, totalYearlyCents, usd,
  type Coverage,
} from "@/lib/plans/replaces";

function Cover({ c }: { c: Coverage }) {
  if (c === "limited") return <span className="font-semibold">Free, 3 AI questions a day</span>;
  return <span className="inline-flex items-center gap-1.5 font-semibold"><Icon name="check" size={18} className="text-teal" />Free</span>;
}

// "Free instead of the $X you pay for these apps now": the cheapest paid plan in each area, and the simple sum.
// Every HorseGPT app feature is free on every plan (Kinnon, Dec 16, 2026). Data: lib/plans/replaces.ts.
export function ReplacesSection() {
  const total = totalMonthlyCents();
  const yearly = totalYearlyCents();
  const a = usd(total, { cents: true });
  return (
    <section aria-labelledby="replaces-h" className="grid gap-4">
      <div>
        <h2 id="replaces-h">Free instead of the {a} a month you pay for these apps now</h2>
        <p className="mt-1 text-muted">Many horse people pay for a separate app for each job. Here is the cheapest paid plan in each area. In HorseGPT every one of these is free.</p>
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
            <p className="text-[15px]"><span className="text-muted">In HorseGPT: </span><Cover c={coverage("free", r.key)} /></p>
            <p className="text-[13.5px] text-muted">Source: <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{r.sourceName} price page</a>, {r.sourceChecked}</p>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 rounded-[14px] border-2 border-ink bg-card p-3.5 font-bold">
          <span>All seven together</span>
          <span className="text-right tabular-nums">{a} a month<span className="block text-[14.5px] font-normal text-muted">{usd(yearly, { cents: true })} a year</span></span>
        </li>
      </ul>

      {/* Laptop: a table */}
      <div className="hidden overflow-x-auto rounded-[14px] border border-line md:block">
        <table className="w-full border-collapse text-left text-[15.5px]">
          <caption className="sr-only">Apps HorseGPT replaces, their cheapest paid plan, and what each costs in HorseGPT</caption>
          <thead className="bg-side">
            <tr>
              <th scope="col" className="p-3">Area</th>
              <th scope="col" className="p-3">App and cheapest paid plan</th>
              <th scope="col" className="p-3 text-right">A month</th>
              <th scope="col" className="p-3">In HorseGPT</th>
            </tr>
          </thead>
          <tbody>
            {REPLACES.map((r) => (
              <tr key={r.key} className="border-t border-line align-top">
                <th scope="row" className="p-3 font-semibold">{r.category}</th>
                <td className="p-3">
                  {r.app}, {r.plan}
                  {r.note && <span className="block text-[14.5px] text-muted">{r.note}</span>}
                  <span className="block text-[13.5px] text-muted">Source: <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{r.sourceName} price page</a>, {r.sourceChecked}</span>
                </td>
                <td className="p-3 text-right font-semibold tabular-nums">{usd(r.monthlyCents, { cents: true })}</td>
                <td className="p-3"><Cover c={coverage("free", r.key)} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink font-bold">
              <th scope="row" className="p-3" colSpan={2}>All seven together</th>
              <td className="p-3 text-right tabular-nums">{a}<span className="block text-[14.5px] font-normal text-muted">{usd(yearly, { cents: true })} a year</span></td>
              <td className="p-3">$0.00</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-[15px] text-muted">
        Paid HorseGPT plans only add more AI on top; these areas stay free on every plan. Prices are from the US App Store or each
        app&rsquo;s own pricing page, {PRICES_CHECKED}, and may change. <a href={SOURCES_SHEET_URL} target="_blank" rel="noopener noreferrer">See all sources</a>
      </p>
    </section>
  );
}
