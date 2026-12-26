import { fmtDay } from "@/lib/care-dates";
import type { HorseFullRecord } from "../services/load-record";

/** Everything on one horse, to read or print. */
export function RecordSheet({ record }: { record: HorseFullRecord }) {
  return (
    <div data-print className="grid gap-6" data-testid="full-record">
      <h2 className="long-text">{record.horse.name}</h2>
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {record.facts.filter(([, v]) => v).map(([label, value]) => <div key={`${label}${value}`} className="flex justify-between gap-4 border-b border-line py-2"><dt className="text-muted first-letter:uppercase">{label}</dt><dd className="text-right font-semibold long-text">{value}</dd></div>)}
      </dl>
      <table className="w-full text-left">
        <caption className="pb-2 text-left font-semibold">Everything with a date, newest first</caption>
        <thead><tr className="border-b border-line"><th scope="col" className="py-2 pr-3">Date</th><th scope="col" className="py-2">What</th></tr></thead>
        <tbody>{record.items.map((i) => (
          <tr key={`${i.kind}${i.id}`} className="border-b border-line align-top"><td className="whitespace-nowrap py-2 pr-3 tabular-nums">{fmtDay(i.day)}</td>
            <td className="py-2 long-text"><span className="text-muted">{i.label}: </span>{i.title}{i.note && <span className="block">{i.note}</span>}</td></tr>))}</tbody>
      </table>
    </div>
  );
}
