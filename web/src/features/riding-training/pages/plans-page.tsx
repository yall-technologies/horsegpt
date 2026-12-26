import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { Library } from "../components/plans/library";
import { sharedPlans } from "../data/plan-library";
import { loadPlanLists } from "../data/plan-lists";
import { listPlans } from "../data/plans";
import { SEARCH_CHARS } from "../config/limits";

export const plansMetadata: Metadata = { title: "Training plans" };

export async function PlansPage({ searchParams }: { searchParams?: Promise<{ q?: string }> }) {
  const q = String((await searchParams)?.q ?? "").trim().slice(0, SEARCH_CHARS);
  const [plans, horses, shared, lists] = await Promise.all([listPlans(), listHorses(), sharedPlans(q), loadPlanLists(true)]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  return (
    <>
      <PageHeader title="Training plans" sub="A week of work for a horse or for you, repeated for as many weeks as you like."
        action={<ButtonLink href="/ride/plans/new" variant="primary" icon="plus">New plan</ButtonLink>} />
      {plans.failed && !plans.rows.length ? (
        <ErrorState title="Your plans didn't load." body="Reload the page to try again." />
      ) : !plans.rows.length ? (
        <EmptyState icon="calendar" title="No plans yet" body="Pick exercises for each day of the week, then put them on your calendar and mark them done as you go." action={{ label: "Build a plan", href: "/ride/plans/new" }} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Plans">
          {plans.rows.map((p) => (
            <li key={p.id}>
              <Link href={`/ride/plans/${p.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="flex flex-wrap items-center gap-2"><span className="font-bold long-text">{p.title}</span>{!p.active && <Badge>Paused</Badge>}{p.is_public && <Badge tone="teal">Shared</Badge>}</span>
                <span className="text-[15px] text-muted">{[p.subject === "rider" ? "For you" : p.animal_id ? names.get(p.animal_id) : null, `${p.items.length} a week`, `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"} from ${longDate(p.starts_on)}`].filter(Boolean).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4"><Link href="/ride/exercises" className="inline-flex min-h-12 items-center font-semibold">See all exercises and add your own</Link></p>
      <Library q={q} rows={shared.rows.filter((p) => !p.mine)} failed={shared.failed} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} lists={lists} />
    </>
  );
}
