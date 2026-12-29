import { money } from "@/lib/producer-core";
import { rowProblems, type DivisionCheck, type SheetRow } from "../domain/sheet-words";
import { Facts } from "./section";

const HEAD = ["Line", "Class", "Division", "Place", "Back", "Rider", "Horse", "Time", "Money", "Problem"];

export function SheetRows({ rows, checks }: { rows: SheetRow[]; checks: Map<number, DivisionCheck> }) {
  return (
    <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
      <table className="w-full min-w-[760px] border-collapse text-left text-[15px]">
        <caption className="sr-only">Rows on this sheet</caption>
        <thead className="bg-side"><tr>{HEAD.map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => {
            const problems = rowProblems(r, checks.get(r.row_no));
            return (
              <tr key={r.row_no} className={problems.length ? "border-t border-line bg-error-soft align-top" : "border-t border-line align-top"}>
                <td className="px-3 py-2 num">{r.row_no}</td>
                <td className="px-3 py-2">{r.class_name ?? ""}</td>
                <td className="px-3 py-2">{r.division ?? ""}</td>
                <td className="px-3 py-2 num">{r.place ?? ""}</td>
                <td className="px-3 py-2 num">{r.back_number ?? ""}</td>
                <td className="px-3 py-2">{r.rider_name ?? ""}</td>
                <td className="px-3 py-2">{r.horse_name ?? ""}</td>
                <td className="px-3 py-2 num">{r.time_text ?? r.no_time_code ?? ""}</td>
                <td className="px-3 py-2 num">{r.money_cents == null ? "" : money(r.money_cents)}</td>
                <td className="px-3 py-2 font-semibold">{problems.map((p) => <span key={p} className="block">{p}</span>)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The money written on the sheet, added up for each class. */
export function SheetMoney({ rows }: { rows: SheetRow[] }) {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.class_name ?? "No class named", (by.get(r.class_name ?? "No class named") ?? 0) + Number(r.money_cents ?? 0));
  return <Facts label="Money on this sheet by class" items={[...by].map(([k, v]) => [k, money(v)])} />;
}
