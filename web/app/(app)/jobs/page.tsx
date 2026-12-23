import Link from "next/link";
import type { Metadata } from "next";
import { JOBS_PAGE, listJobs } from "@/lib/data/jobs";
import { US_STATES, isState } from "@core/config/states";
import { ButtonLink, EmptyState, FilterFold, PageHeader, SearchRow, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { JobCard } from "@/components/jobs/job-card";
import { JOB_KINDS, isJobKind } from "@/components/jobs/kinds";

export const metadata: Metadata = { title: "Horse jobs" };

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ show?: string; q?: string; kind?: string; state?: string; before?: string }> }) {
  const sp = await searchParams;
  const mine = sp.show === "mine";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const kind = isJobKind(sp.kind) ? sp.kind : "";
  const state = sp.state && isState(sp.state.toUpperCase()) ? sp.state.toUpperCase() : "";
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const jobs = await listJobs({ q, kind, state, mine, before });
  const filtered = Boolean(q || kind || state);
  const base = new URLSearchParams(Object.entries({ show: mine ? "mine" : "", q, kind, state }).filter(([, v]) => v) as [string, string][]);
  const self = `/jobs${base.size ? `?${base}` : ""}`;
  const last = jobs.rows.at(-1);

  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Horse jobs" sub="Answer by message. Phone numbers stay hidden."
        action={<ButtonLink href="/jobs/new" variant="primary" size="sm" icon="plus">Post a job</ButtonLink>} />
      <Tabs label="Which jobs" current={mine ? "mine" : "all"} items={[
        { key: "all", label: "Open jobs", href: "/jobs" },
        { key: "mine", label: "My posts", href: "/jobs?show=mine" },
      ]} />
      {!mine && (
        <form role="search" action="/jobs" className="mb-4 grid gap-3">
          <SearchRow id="jq" label="Search jobs" placeholder="Groom, reining, Texas" defaultValue={q} />
          <FilterFold on={[kind, state].filter(Boolean).length}>
          <div className="field"><label htmlFor="jk">Kind</label>
            <select id="jk" name="kind" defaultValue={kind} className="input"><option value="">Any kind</option>
              {JOB_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="js">State</label>
            <select id="js" name="state" defaultValue={state} className="input"><option value="">Any state</option>
              {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
          </FilterFold>
        </form>
      )}

      {jobs.state === "missing" ? (
        <EmptyState icon="search" title="The jobs board isn't switched on yet" body="Soon you can find and post barn, groom, trainer and working-student jobs here." />
      ) : jobs.state === "error" ? (
        <LoadFailed what="the jobs" href={self} />
      ) : jobs.rows.length === 0 ? (
        mine ? (
          <EmptyState icon="pencil" title="You haven't posted a job" body="Need barn help, a groom or a working student? Post it here and people answer by message." action={{ label: "Post a job", href: "/jobs/new" }} />
        ) : before ? (
          <EmptyState icon="search" title="No older jobs" body="You've seen every open post." action={{ label: "Back to the newest", href: self }} />
        ) : (
          <EmptyState icon="search" title={filtered ? "No jobs match" : "No open jobs yet"}
            body={filtered ? "Try any state, any kind, or fewer words." : "Be the first: post a barn job or working-student spot."}
            action={filtered ? { label: "Show all jobs", href: "/jobs" } : { label: "Post a job", href: "/jobs/new" }} />
        )
      ) : (
        <>
          {before && <Link href={self} className="mb-2 inline-flex min-h-12 items-center font-semibold">Back to the newest jobs</Link>}
          <ul className="grid gap-3" aria-label={mine ? "My job posts" : "Open jobs"}>
            {jobs.rows.map((j) => <li key={j.id}><JobCard job={j} /></li>)}
          </ul>
          {jobs.rows.length >= JOBS_PAGE && last && (
            <Link href={`${self}${self.includes("?") ? "&" : "?"}before=${encodeURIComponent(last.created_at)}`}
              className="mt-4 inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft">
              Show older jobs
            </Link>
          )}
        </>
      )}
    </div>
  );
}
