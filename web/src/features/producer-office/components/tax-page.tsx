import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { money } from "@/lib/producer-core";
import { liveNumbers } from "@core/policy/live";
import { getMe } from "@core/supabase/server";
import { Button } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select } from "@/components/care/fields";
import { taxList } from "../data/tax-read";
import { pickYear, taxYears } from "../domain/tax-year";
import { Line, Section, linkClass } from "./section";

export const taxMetadata: Metadata = { title: "Tax paperwork list" };
const DOLLAR = 100;

export async function TaxPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  if (!(await getMe())) redirect("/sign-in");
  const now = new Date().getFullYear();
  const year = pickYear((await searchParams).year, now);
  const [list, limits] = await Promise.all([taxList(year), liveNumbers(["producer_tax_dollars"])]);
  const over = list.rows.filter((r) => r.over);
  const under = list.rows.length - over.length;
  return (
    <div className="mx-auto grid max-w-[900px] gap-5">
      <p><Link href="/producer" className="underline">Back to Producer</Link></p>
      <PageHeader title="Tax paperwork list" sub="Prize money you wrote down as handed over, across your events." />
      <form method="get" className="flex flex-wrap items-end gap-2">
        <Field label="Year" htmlFor="tax-year"><Select key={year} id="tax-year" name="year" defaultValue={String(year)}>{taxYears(now).map((y) => <option key={y} value={y}>{y}</option>)}</Select></Field>
        <Button type="submit">Show year</Button>
      </form>
      <Line>Ask these people for a W-9. Don&apos;t type tax numbers here.</Line>
      <Section id="over" title="People to ask" sub={<>Paid <span className="num">{money(limits.producer_tax_dollars * DOLLAR)}</span> or more in <span className="num">{year}</span>.</>}>
        {list.failed ? <ErrorState title="The list can't be made right now" body="Try again in a minute." />
          : !over.length ? <Line>Nobody has reached that amount.</Line> : (
            <div tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)" className="overflow-x-auto rounded-[12px] border border-line bg-card">
              <table className="w-full border-collapse text-left text-[15.5px]">
                <caption className="sr-only">People to ask for a W-9</caption>
                <thead className="bg-side text-[14px]"><tr>{["Name", "Paid", "Times paid", "Events"].map((h) => <th key={h} scope="col" className="px-3 py-2">{h}</th>)}</tr></thead>
                <tbody>
                  {over.map((r, i) => (
                    <tr key={`${r.payee_name}-${i}`} className="border-t border-line">
                      <th scope="row" className="px-3 py-2 font-semibold">{r.payee_name}</th><td className="px-3 py-2 num">{money(r.paid_cents)}</td><td className="px-3 py-2 num">{r.checks}</td><td className="px-3 py-2 num">{r.shows}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {under > 0 && <p className="text-[15.5px] text-muted">People under that amount are in the download too.</p>}
        {list.rows.length > 0 && <p><a className={`${linkClass} inline-flex min-h-11 items-center`} href={`/producer/taxes/csv?year=${year}`} download>Download as a spreadsheet</a></p>}
      </Section>
    </div>
  );
}
