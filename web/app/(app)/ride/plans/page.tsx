import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listPlans } from "@/lib/data/ride";
import { EXERCISES, GROUP_LABEL, type ExerciseGroup } from "@/lib/ride-exercises";

export const metadata: Metadata = { title: "Training plans" };

export default async function PlansPage() {
  const [plans, horses] = await Promise.all([listPlans(), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  return (
    <>
      <PageHeader title="Training plans" sub="A week of exercises for a horse, repeated for as many weeks as you like."
        action={<ButtonLink href="/ride/plans/new" variant="primary" icon="plus">New plan</ButtonLink>} />
      {plans.failed && !plans.rows.length ? (
        <ErrorState title="Your plans didn't load." body="Reload the page to try again." />
      ) : !plans.rows.length ? (
        <EmptyState icon="calendar" title="No plans yet" body="Pick exercises for each day of the week, then put them on your calendar and log them as you go." action={{ label: "Build a plan", href: "/ride/plans/new" }} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Plans">
          {plans.rows.map((p) => (
            <li key={p.id}>
              <Link href={`/ride/plans/${p.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="flex flex-wrap items-center gap-2"><span className="font-bold long-text">{p.title}</span>{!p.active && <Badge>Paused</Badge>}</span>
                <span className="text-[15px] text-muted">{[p.animal_id ? names.get(p.animal_id) : null, `${p.items.length} exercises a week`, `${p.weeks} weeks from ${longDate(p.starts_on)}`].filter(Boolean).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="lib-h" className="mt-8 grid gap-3">
        <h2 id="lib-h">Exercise library</h2>
        <p className="text-muted">{EXERCISES.length} standard exercises. Shorten them for young, unfit or older horses, and ask your trainer or vet when bringing a horse back from time off.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {(Object.keys(GROUP_LABEL) as ExerciseGroup[]).map((g) => (
            <details key={g} className="rounded-[14px] border border-line bg-card p-3">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{GROUP_LABEL[g]} ({EXERCISES.filter((e) => e.group === g).length})</summary>
              <ul className="mt-2 grid gap-2">
                {EXERCISES.filter((e) => e.group === g).map((e) => (
                  <li key={e.key}><p className="font-semibold">{e.title}{e.minutes ? <span className="font-normal text-muted"> · {e.minutes} min</span> : null}</p><p className="text-[15px] text-muted">{e.how}</p></li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
