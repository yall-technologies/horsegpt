import type { Metadata } from "next";
import Link from "next/link";
import { listPrograms } from "@/lib/data/stallions";
import { groupPrograms } from "@/lib/incentives";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Incentive programs" };

const big = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} million` : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));

// Stallion and foal incentive programs, grouped by discipline, with counts from each program's lists.
export default async function IncentivesPage() {
  const r = await listPrograms();
  const groups = groupPrograms(r.rows);
  const off = r.state === "missing" || (r.state === "ok" && !groups.length);
  const check = off ? null : <ButtonLink href="/incentives/check" variant="primary" icon="check" className="max-md:w-full">Check my horse</ButtonLink>;
  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <PageHeader title="Incentive programs" sub="Stallion and foal incentives for barrel racing and roping. See fees, deadlines and enrolled stallions, or check if your horse is eligible." action={check && <span className="max-md:hidden">{check}</span>} />
      {check && <div className="-mt-2 md:hidden">{check}</div>}
      {r.state === "error" ? <ErrorState title="Programs can't be read right now" body="Nothing is lost. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="ribbon" title="Incentive programs aren't switched on yet" body="They fill in from the programs' published stallion, foal and fee lists." action={{ label: "Back to Breeding", href: "/breeding" }} />
        : !groups.length ? <EmptyState icon="ribbon" title="No programs on file yet" body="Programs show up once their stallion lists are pulled in." action={{ label: "Back to Breeding", href: "/breeding" }} />
        : groups.map((g) => (
          <section key={g.discipline} aria-labelledby={`g-${g.discipline}`} className="grid gap-2">
            <h2 id={`g-${g.discipline}`} className="text-[19px]">{g.label} <span className="font-normal text-muted num">({g.programs.length} {g.programs.length === 1 ? "program" : "programs"})</span></h2>
            <ul className="grid gap-2">
              {g.programs.map((p) => (
                <li key={p.program_slug}>
                  <Link href={`/incentives/${encodeURIComponent(p.program_slug)}`} className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold long-text">{p.program}</span>
                      <span className="block text-[15px] text-muted num">
                        {[p.stallion_count != null ? `${p.stallion_count.toLocaleString("en-US")} stallions` : null,
                          p.foal_count != null ? `${p.foal_count.toLocaleString("en-US")} foals` : null,
                          p.payout_total ? `${big(p.payout_total)} paid out` : null,
                          p.first_year ? `${p.first_year}–${p.last_year ?? ""}` : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Icon name="chevronRight" className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {groups.length > 0 && <p className="text-[15px] text-muted">Counts come from each program&apos;s published stallion, foal and payout lists; each program page links its source. Always check the program&apos;s own rules.</p>}
    </div>
  );
}
