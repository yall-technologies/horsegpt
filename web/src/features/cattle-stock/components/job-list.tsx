import Link from "next/link";
import { Badge } from "@core/ui/badge";
import type { Job, JobAnimal } from "../domain/types";
import { headCounts, JOB_STATUS, jobDates } from "./job-words";

// One group of jobs on the board: now out, coming up or past.
export function JobList({ title, jobs, rows }: { title: string; jobs: Job[]; rows: JobAnimal[] }) {
  if (!jobs.length) return null;
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-[19px]">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {jobs.map((j) => {
          const n = headCounts(rows.filter((r) => r.job_id === j.id));
          return (
            <li key={j.id}>
              <Link href={`/stock/jobs/${j.id}`} className="grid h-full content-start gap-1.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="flex flex-wrap items-center gap-2"><span className="font-bold long-text">{j.name}</span><Badge>{JOB_STATUS[j.status]}</Badge></span>
                <span className="text-[15px] text-muted long-text">{[jobDates(j), j.place].filter(Boolean).join(" · ")}</span>
                <span className="num text-[15px]">{j.head_wanted ? `${j.head_wanted} head wanted, ${n.on} put on` : `${n.on} head put on`}</span>
                <span className="num text-[15px]">{`${n.loaded} loaded, ${n.back} back`}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
