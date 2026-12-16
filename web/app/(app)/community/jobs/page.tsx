import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { SaveJobButton } from "@/components/community/job-forms";
import { FilterBar, LoadFailed, NotOnYet, Saved } from "@/components/community/view";
import { DISCIPLINES, JOB_KINDS, isState, jobKindLabel, place } from "@/lib/community";
import { US_STATES } from "@/lib/states";
import { listJobs, savedJobIds, type JobFilters } from "@/lib/data/community-board";

export const metadata: Metadata = { title: "Jobs board" };

type SP = { tab?: string; kind?: string; discipline?: string; state?: string; housing?: string; q?: string; deleted?: string };

// Horse jobs and working-student spots: filter, save, open one to reply.
export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = sp.tab === "saved" || sp.tab === "mine" ? sp.tab : "all";
  const f: JobFilters = {
    tab, kind: JOB_KINDS.some(([k]) => k === sp.kind) ? sp.kind : undefined,
    discipline: (DISCIPLINES as readonly string[]).includes(sp.discipline ?? "") ? sp.discipline : undefined,
    state: isState(sp.state ?? "") ? sp.state : undefined, housing: sp.housing === "yes", q: sp.q?.trim().slice(0, 60) || undefined,
  };
  const saved = await savedJobIds();
  const jobs = await listJobs(f, saved);
  const filtered = Boolean(f.kind || f.discipline || f.state || f.housing || f.q);
  const sel = "input";
  return (
    <>
      <PageHeader title="Jobs board" sub="Horse jobs and working-student spots posted by members."
        action={<ButtonLink href="/community/jobs/new" variant="primary" icon="plus">Post a job</ButtonLink>} />
      <Saved show={sp.deleted === "1"}>Post deleted.</Saved>
      <Tabs label="Jobs" current={tab} items={[
        { key: "all", label: "All jobs", href: "/community/jobs" },
        { key: "saved", label: `Saved${saved.size ? ` (${saved.size})` : ""}`, href: "/community/jobs?tab=saved" },
        { key: "mine", label: "Your posts", href: "/community/jobs?tab=mine" },
      ]} />
      {tab === "all" && (
        <FilterBar action="/community/jobs" label="Filter jobs">
          <div className="field"><label htmlFor="jf-q">Role</label><input id="jf-q" name="q" defaultValue={f.q ?? ""} className={sel} placeholder="Groom, trainer…" /></div>
          <div className="field"><label htmlFor="jf-kind">Kind</label>
            <select id="jf-kind" name="kind" defaultValue={f.kind ?? ""} className={sel}><option value="">Jobs and working students</option>{JOB_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="jf-disc">Discipline</label>
            <select id="jf-disc" name="discipline" defaultValue={f.discipline ?? ""} className={sel}><option value="">Any</option>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}</select></div>
          <div className="field"><label htmlFor="jf-state">State</label>
            <select id="jf-state" name="state" defaultValue={f.state ?? ""} className={sel}><option value="">Anywhere</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
          <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="housing" value="yes" defaultChecked={f.housing} className="h-5 w-5 accent-[var(--color-teal)]" />Housing included</label>
        </FilterBar>
      )}
      {jobs.state === "missing" ? <NotOnYet what="Jobs" icon="ribbon" /> : jobs.state === "error" ? <LoadFailed what="Jobs" href="/community/jobs" /> : jobs.rows.length === 0 ? (
        tab === "saved" ? <EmptyState icon="heart" title="No saved jobs" body="Tap Save on a job to keep it here." action={{ label: "See all jobs", href: "/community/jobs" }} />
          : tab === "mine" ? <EmptyState icon="ribbon" title="You haven't posted anything" body="Looking for help at the barn? Post a job or a working-student spot." action={{ label: "Post a job", href: "/community/jobs/new" }} />
          : <EmptyState icon="ribbon" title={filtered ? "No jobs match" : "No jobs posted yet"} body={filtered ? "Try fewer filters." : "When members post jobs, they show here."} action={filtered ? { label: "Clear filters", href: "/community/jobs" } : undefined} />
      ) : (
        <ul className="grid gap-3" aria-label="Jobs">
          {jobs.rows.map((j) => (
            <li key={j.id} className="flex flex-wrap items-start gap-3 rounded-[16px] border border-line bg-card p-4">
              <div className="grid min-w-0 flex-1 basis-64 gap-1">
                <h2 className="text-[17.5px]"><Link href={`/community/jobs/${j.id}`} className="text-ink no-underline hover:underline">{j.role}</Link></h2>
                <p className="text-[15px] text-muted">{[j.profile?.name, place(j.city, j.state), j.discipline].filter(Boolean).join(" · ") || "Details inside"}</p>
                <p className="flex flex-wrap gap-1.5 pt-1">
                  <Badge tone={j.kind === "working_student" ? "teal" : "neutral"}>{jobKindLabel(j.kind)}</Badge>
                  {j.housing && <Badge tone="ok">Housing</Badge>}
                  {j.pay_text && <Badge>{j.pay_text}</Badge>}
                  {j.status === "filled" && <Badge tone="warn">Filled</Badge>}
                </p>
              </div>
              {tab !== "mine" && <SaveJobButton id={j.id} saved={saved.has(j.id)} compact />}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
