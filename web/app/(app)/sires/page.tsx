import type { Metadata } from "next";
import Link from "next/link";
import { searchSires } from "@/lib/data/community";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";
import { TrustLegendLink } from "@/components/records/trust-chip";

export const metadata: Metadata = { title: "Find a sire" };

const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// Find a sire: offspring results rolled up from published results and member uploads. Free for everyone.
export default async function SiresPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const r = await searchSires(q);
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <PageHeader title="Find a sire" sub={<>Offspring results from published results and member uploads, each figure with its source. Free to look up. <TrustLegendLink /></>} />
      <form method="get" role="search" className="flex flex-wrap items-end gap-2">
        <Field label="Sire name" htmlFor="sire-q" className="min-w-0 flex-1"><TextInput id="sire-q" name="q" defaultValue={q} autoComplete="off" placeholder="Registered name" /></Field>
        <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Find sire</button>
      </form>
      {r.state === "error" ? <ErrorState title="Sires can't be read right now" body="Nothing is lost. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="horse" title="Sire pages aren't switched on yet" body="They fill in as results are matched to sires. Your own horses' results are on the Results page." action={{ label: "See your results", href: "/results" }} />
        : !r.rows.length ? <EmptyState icon="search" title={q ? `No sire matches "${q}"` : "No sires yet"} body={q ? "Check the spelling of the registered name. Sires show up once at least one offspring's sire is backed by papers or a registry." : "Sires show up once at least one offspring's sire is backed by papers or a registry."} />
        : (
          <ul className="grid gap-2">
            {r.rows.map((s) => (
              <li key={s.sire_key}>
                <Link href={`/sires/${encodeURIComponent(s.sire_key)}`} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{s.sire_name}</span>
                    <span className="block text-[15px] text-muted num">{s.offspring_count} offspring with results · {s.earners} earners · {usd(s.total_money)} counted</span>
                  </span>
                  <Icon name="chevronRight" className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
