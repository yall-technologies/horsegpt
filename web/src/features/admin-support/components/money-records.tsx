import { Section } from "./bits";
import { taxYears } from "../domain/tax-years";

/** Money records: a year of every payment, earning, payout and refund, for the accountant. */
export function MoneyRecords() {
  return (
    <Section id="money-records" title="Money records">
      <p className="text-muted">Every payment, earning, commission and refund for a year. Amounts can&rsquo;t be changed once money has moved, and records are kept at least 7 years (Settings, Money). People show as member numbers. Each download is saved in the audit log.</p>
      <ul>
        {taxYears(new Date()).map((year) => (
          <li key={year}><a href={`/admin/plans/money-records?year=${year}`} download className="inline-flex min-h-11 items-center text-[15px] font-semibold">Download {year} money records</a></li>
        ))}
      </ul>
    </Section>
  );
}
