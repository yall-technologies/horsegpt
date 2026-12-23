import type { loadOffice } from "../data/load-office";

const CENTS_PER_DOLLAR = 100;
type Office = Awaited<ReturnType<typeof loadOffice>>;

// Where the show stands: draw, winner, payouts and tax form, one line each.
export function ShowNumbers({ data }: { data: Office }) {
  const paid = (data.payoutCents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });
  const rows = [
    ["Draw", data.drawSlots === 0 ? "Not drawn yet" : `${data.drawSlots} runs${data.drawOk ? "" : `, some under ${data.drawGapRuns} apart`}`],
    ["Winner", data.winnerId ? "Official time is in" : "None yet"],
    [`${data.divisionFour}D payouts`, data.payoutCount === 0 ? "None yet" : `${data.payoutCount} for ${paid}`],
    ["1099 form", data.nec.replaceAll("_", " ")],
  ] as const;
  return (
    <dl className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 px-4 py-3">
          <dt className="text-muted">{label}</dt><dd className="text-right font-semibold first-letter:uppercase">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
