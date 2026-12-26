import { count, usd } from "@/components/results/format";
import { latestYear, moneyByMonth, moneyBySport, type Slice } from "../domain/money-by";
import type { RecordLine } from "../domain/lines";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Bars({ title, rows }: { title: string; rows: Slice[] }) {
  const most = Math.max(...rows.map((r) => r.money), 1);
  return (
    <div className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
      <h3 className="text-[17px]">{title}</h3>
      <ul className="grid gap-2.5">
        {rows.map((r) => (
          <li key={r.name} className="grid gap-1">
            <p className="flex flex-wrap justify-between gap-x-3 text-[15.5px]"><span className="font-semibold">{r.name}</span><span className="num">{usd(r.money)} <span className="text-muted">({count(r.results)})</span></span></p>
            <div aria-hidden className="h-2 rounded-full bg-soft"><div className="h-2 rounded-full bg-teal" style={{ width: `${(Math.max(r.money, 0) / most) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Money by sport, and by month of the newest year or the one picked. The number in brackets is class results. */
export function MoneySplit({ lines, year }: { lines: RecordLine[]; year: string | null }) {
  const sports = moneyBySport(lines);
  const shown = year ?? latestYear(lines);
  const months = shown ? moneyByMonth(lines, shown).map((m) => ({ ...m, name: MONTHS[Number(m.name) - 1] ?? m.name })) : [];
  if (sports.length <= 1 && months.length <= 1) return null;
  return (
    <section aria-labelledby="split-h" className="grid gap-2">
      <h2 id="split-h">Where the money came from</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {sports.length > 1 && <Bars title="By sport" rows={sports} />}
        {months.length > 1 && <Bars title={`By month in ${shown}`} rows={months} />}
      </div>
      <p className="text-[15px] text-muted">The number in brackets is how many class results.</p>
    </section>
  );
}
