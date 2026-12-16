import type { Metadata } from "next";
import Link from "next/link";
import { ASSOCIATIONS, NOT_LISTED, CHECKED, checkedLabel } from "@/lib/rules/associations";
import { RuleSearch } from "@/components/rules/rule-search";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Rules" };

// Rulebooks: pick an association for its official rulebook, or search the rulebooks loaded into HorseGPT.
export default async function RulesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  return (
    <div className="mx-auto grid max-w-[900px] gap-6">
      <PageHeader title="Rules" sub="Official rulebooks from the associations, medication rules and show patterns. Always check the current rule with your association before you show." />

      <RuleSearch q={q} action="/rules" label="Check a rule, drug or piece of tack" />

      <nav aria-label="More rules" className="grid gap-2 md:grid-cols-2">
        <Link href="/rules/medication" className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-side px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-card text-teal"><Icon name="shield" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">Medication rules</span><span className="sr-only">. </span><span className="block text-[15px] text-muted">What each association tests for, with links</span></span>
          <Icon name="chevronRight" className="text-muted" />
        </Link>
        <Link href="/rules/patterns" className="flex min-h-16 items-center gap-3 rounded-[14px] border border-line bg-side px-4 py-3 text-ink no-underline hover:bg-soft">
          <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-card text-teal"><Icon name="flag" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">Show patterns</span><span className="sr-only">. </span><span className="block text-[15px] text-muted">Barrels, poles, keyhole, stake, goat tying</span></span>
          <Icon name="chevronRight" className="text-muted" />
        </Link>
      </nav>

      <section aria-labelledby="assoc-h" className="grid gap-3">
        <h2 id="assoc-h" className="text-[19px]">Pick an association</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {ASSOCIATIONS.map((a) => (
            <li key={a.key}>
              <Link href={`/rules/${a.key}`} className="flex min-h-16 h-full items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                <span className="grid h-11 min-w-14 place-items-center rounded-[10px] bg-teal-soft px-2 text-[14px] font-bold text-teal-dark">{a.short}</span><span className="sr-only">: </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold long-text">{a.name}</span><span className="sr-only">. </span>
                  <span className="block text-[15px] text-muted">{a.sports} · {a.rulebook.edition.split(" (")[0]}</span>
                </span>
                <Icon name="chevronRight" className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
        {NOT_LISTED.map((n) => (
          <p key={n.short} className="text-[15px] text-muted"><strong className="text-ink">{n.short} ({n.name}):</strong> {n.why}</p>
        ))}
        <p className="text-[14px] text-muted">Every link was opened and checked on {checkedLabel(CHECKED)}. Associations publish new editions every year.</p>
      </section>
    </div>
  );
}
