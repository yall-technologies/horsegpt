import { Section, num, usd } from "./bits";
import { getTaxSummary } from "../services/get-tax-summary";
import { taxYears } from "../domain/tax-years";

async function TaxYear({ year }: { year: number }) {
  const s = await getTaxSummary(year);
  return (
    <li className="grid gap-1 border-t border-line py-4 first:border-t-0">
      <p className="font-semibold">{year}</p>
      {s === null ? <p role="alert" className="error-box">The {year} totals couldn&rsquo;t load. Refresh to try again.</p>
        : s.people === 0 ? <p className="text-muted">Nobody has been paid {usd(s.limit_cents)} or more in commissions.</p>
        : (
          <>
            <p className="text-[15px]">{num(s.people)} at or over {usd(s.limit_cents)}, {usd(s.paid_cents)} in all. {num(s.ready)} with a W-9, {num(s.waiting)} still need one, {num(s.foreign)} with a W-8.</p>
            <a href={`/admin/plans/tax-file?year=${year}`} download className="inline-flex min-h-11 items-center justify-self-start text-[15px] font-semibold">Download the {year} file</a>
          </>
        )}
    </li>
  );
}

/** Tax forms: who was paid enough commission for a 1099-NEC, and the file for the accountant. */
export function TaxFiles() {
  return (
    <Section id="tax-forms" title="Tax forms (1099-NEC)">
      <p className="text-muted">Commissions that were really paid out, less refunds. HorseGPT keeps only the last 4 digits of a tax ID, so the accountant adds the full number and address. Each download is saved in the audit log.</p>
      <ul>{taxYears(new Date()).map((year) => <TaxYear key={year} year={year} />)}</ul>
    </Section>
  );
}
