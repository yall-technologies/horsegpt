import { ErrorState } from "@core/ui/error-state";
import type { SharedPlan } from "../../data/plan-library";
import type { NamedExercise, NamedSession } from "../../domain/plan-items";
import { WeekPreview } from "./week-preview";
import { UsePlan } from "./shared-plan";

/** Plans other riders share, with a search. */
export function Library({ q, rows, failed, horses, lists }: { q: string; rows: SharedPlan[]; failed: boolean; horses: { id: string; name: string }[]; lists: { exercises: NamedExercise[]; sessions: NamedSession[] } }) {
  return (
    <section aria-labelledby="shared-h" className="mt-8 grid gap-3">
      <h2 id="shared-h">Plans other riders share</h2>
      <form method="get" action="/ride/plans" role="search" className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 basis-48 gap-1 font-semibold">Search shared plans
          <input type="search" name="q" defaultValue={q} maxLength={60} className="input min-h-12" />
        </label>
        <button type="submit" className="btn btn-secondary min-h-12">Search</button>
      </form>
      {failed ? <ErrorState title="Shared plans didn't load." body="Reload the page to try again." /> : !rows.length ? (
        <p className="rounded-[14px] border border-line bg-card p-4 text-muted" role="status">{q ? "No shared plan matches that. Try another word." : "Nobody else has shared a plan yet. Open one of yours and share it to start."}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Shared plans">
          {rows.map((p) => (
            <li key={p.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4">
              <p className="font-bold long-text">{p.title}</p>
              <p className="text-[15px] text-muted">{[p.subject === "rider" ? "For a rider" : "For a horse", `${p.weeks} ${p.weeks === 1 ? "week" : "weeks"}`, `${p.sessions} a week`, p.author_name && `by ${p.author_name}`].filter(Boolean).join(" · ")}</p>
              <details>
                <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Preview<span className="sr-only">: {p.title}</span></summary>
                <div className="grid gap-2">
                  <p className="whitespace-pre-wrap long-text">{p.about || "No note from the rider."}</p>
                  <WeekPreview items={p.items} {...lists} />
                  <p className="text-[15px] text-muted">{p.sessions} {p.sessions === 1 ? "session" : "sessions"} a week for {p.weeks} {p.weeks === 1 ? "week" : "weeks"}. Copied {p.copies} {p.copies === 1 ? "time" : "times"}.{p.i_copied ? " You have a copy." : ""}</p>
                </div>
              </details>
              <UsePlan planId={p.id} title={p.title} subject={p.subject} horses={horses} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
