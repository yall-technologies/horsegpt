import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { addDays, todayIn } from "@/lib/care-dates";
import { listStock, recentUse } from "@/lib/data/stock";
import { kindText, STOCK_SEXES, STOCK_STATUSES, STOCK_USES, ageText, labelOf, runsInLast, restWarnings } from "@/lib/stock-use";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Cattle and stock" };

// The member's cattle, goats and other stock (not horses): how much each was used, and rest warnings.
export default async function StockList({ searchParams }: { searchParams: Promise<{ deleted?: string; show?: string }> }) {
  const sp = await searchParams;
  const today = todayIn(await getTz());
  const [stock, use] = await Promise.all([listStock(), recentUse(addDays(today, -13))]);
  const showAll = sp.show === "all";
  const rows = stock.rows.filter((s) => showAll || s.status === "active" || s.status === "resting");
  const gone = stock.rows.length - rows.length;
  return (
    <>
      <PageHeader title="Cattle and stock" sub="Roping steers, cutting and penning cattle, goats and more: tags, use, rest and health."
        action={stock.state === "missing" ? undefined : <ButtonLink href="/stock/new" variant="primary" icon="plus">Add an animal</ButtonLink>} />
      {sp.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-ok-soft px-3 py-2">Deleted.</p>}
      {stock.state === "error" ? <ErrorState title="Your stock didn't load." body="It may be a weak signal. Reload the page to try again." />
        : stock.state === "missing" ? (
          <EmptyState icon="flag" title="Stock records aren't switched on yet" body="Nothing is lost. It opens here as soon as it's ready." action={{ label: "Back to Barn care", href: "/barn" }} />
        ) : stock.rows.length === 0 ? (
          <EmptyState icon="flag" title="No stock yet"
            body="Add your roping steers, cutting cattle or goats by tag. Log runs each day and get a warning when one needs a rest." action={{ label: "Add an animal", href: "/stock/new" }} />
        ) : (
          <>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map((s) => {
                const log = use.rows.filter((u) => u.stock_id === s.id).map((u) => ({ usedOn: u.used_on, runs: u.runs }));
                const warn = s.status === "active" ? restWarnings(log, s.max_runs_per_day, today) : [];
                return (
                  <li key={s.id}>
                    <Link href={`/stock/${s.id}`} className="grid h-full gap-1.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-bold long-text">Tag {s.tag}</span>
                        {s.status !== "active" && <Badge>{labelOf(STOCK_STATUSES, s.status)}</Badge>}
                        {s.for_sale && <Badge tone="gold">For sale</Badge>}
                      </span>
                      <span className="text-[15px] text-muted long-text">
                        {[labelOf(STOCK_SEXES, s.sex) ?? kindText(s.kind, s.kind_other), s.color, labelOf(STOCK_USES, s.use_for), ageText(s.born_on, today)].filter(Boolean).join(" · ")}
                      </span>
                      <span className="text-[15px]">{runsInLast(log, 1, today)} runs today · {runsInLast(log, 7, today)} this week</span>
                      {warn.map((w) => (
                        <span key={w.text} className={`flex items-start gap-1.5 text-[15px] font-semibold ${w.level === "near" ? "text-gold-ink" : "text-error"}`}>
                          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />{w.text}
                        </span>
                      ))}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {(gone > 0 || showAll) && (
              <p className="mt-4">
                <Link href={showAll ? "/stock" : "/stock?show=all"} className="underline">{showAll ? "Show only stock in use" : `Show sold and retired too (${gone})`}</Link>
              </p>
            )}
          </>
        )}
    </>
  );
}
